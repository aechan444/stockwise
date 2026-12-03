<?php
declare(strict_types=1);

final class Sales
{
    private const PER_PAGE = 20;

    /** GET /sales?from=&to=&search=&page= */
    public static function index(): array
    {
        Auth::user();
        $where = [];
        $params = [];
        if (query('from') !== '' || query('to') !== '') {
            [, , $start, $end] = date_range();
            $where[] = 's.created_at >= ? AND s.created_at < ?';
            array_push($params, $start, $end);
        }
        if (($search = query('search')) !== '') {
            $where[] = 's.receipt_no LIKE ?';
            $params[] = "%$search%";
        }
        $w = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $summary = Db::one("SELECT COUNT(*) AS count, COALESCE(SUM(s.total), 0) AS revenue FROM sales s $w", $params);
        $total = (int) $summary['count'];
        $pages = max(1, (int) ceil($total / self::PER_PAGE));
        $page = min($pages, max(1, (int) query('page', '1')));
        $offset = ($page - 1) * self::PER_PAGE;

        $rows = Db::all(
            "SELECT s.id, s.receipt_no, s.total, s.items_count, s.payment_method, s.created_at, u.name AS cashier
             FROM sales s LEFT JOIN users u ON u.id = s.user_id $w
             ORDER BY s.created_at DESC, s.id DESC LIMIT " . self::PER_PAGE . " OFFSET $offset",
            $params
        );
        return [
            'data' => array_map(self::cast(...), $rows),
            'meta' => ['page' => $page, 'pages' => $pages, 'total' => $total, 'revenue' => round((float) $summary['revenue'], 2)],
        ];
    }

    /** GET /sales/{id} */
    public static function show(array $params): array
    {
        Auth::user();
        return ['data' => self::find((int) $params['id'])];
    }

    /** POST /sales {items: [{product_id, quantity}], payment_method} */
    public static function store(): never
    {
        $user = Auth::user();
        $body = request_body();
        $items = $body['items'] ?? null;
        if (!is_array($items) || $items === []) {
            throw new HttpError(422, 'Add at least one item to the sale.');
        }
        $lines = [];
        foreach ($items as $item) {
            if (!is_array($item)) {
                throw new HttpError(422, 'Each item needs a product and a quantity.');
            }
            $productId = v_int($item, 'product_id', 'Product', 1);
            $lines[$productId] = ($lines[$productId] ?? 0) + v_int($item, 'quantity', 'Quantity', 1, 100_000);
        }
        $payment = $body['payment_method'] ?? 'cash';
        if (!in_array($payment, ['cash', 'card', 'e-wallet'], true)) {
            throw new HttpError(422, 'Payment method must be cash, card or e-wallet.');
        }

        [$saleId, $alerts] = Db::transaction(function () use ($lines, $payment, $user) {
            $now = now();
            $rows = [];
            $total = 0.0;
            $cost = 0.0;
            $units = 0;
            foreach ($lines as $productId => $qty) {
                $p = Db::one(
                    'SELECT p.*, c.name AS category FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?',
                    [$productId]
                );
                if ($p === null) {
                    throw new HttpError(422, 'One of the products in this sale no longer exists. Remove it and try again.');
                }
                if ((int) $p['quantity'] < $qty) {
                    throw new HttpError(409, "Not enough stock for {$p['name']}: only {$p['quantity']} left.");
                }
                $rows[] = [$p, $qty];
                $total += $qty * (float) $p['selling_price'];
                $cost += $qty * (float) $p['cost_price'];
                $units += $qty;
            }

            $saleId = Db::insert(
                'INSERT INTO sales (total, cost_total, items_count, payment_method, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [round($total, 2), round($cost, 2), $units, $payment, $user['id'], $now]
            );
            Db::run('UPDATE sales SET receipt_no = ? WHERE id = ?', [sprintf('SW-%06d', $saleId), $saleId]);

            $alerts = [];
            foreach ($rows as [$p, $qty]) {
                $balance = (int) $p['quantity'] - $qty;
                Db::run('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?', [$balance, $now, $p['id']]);
                Db::run(
                    'INSERT INTO sale_items (sale_id, product_id, product_name, sku, category, quantity, unit_price, unit_cost, subtotal)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [$saleId, $p['id'], $p['name'], $p['sku'], $p['category'], $qty, $p['selling_price'], $p['cost_price'],
                     round($qty * (float) $p['selling_price'], 2)]
                );
                Db::run(
                    'INSERT INTO stock_movements (product_id, type, change, balance, user_id, sale_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [$p['id'], 'sale', -$qty, $balance, $user['id'], $saleId, $now]
                );
                if ($balance <= (int) $p['reorder_level']) {
                    $alerts[] = ['id' => (int) $p['id'], 'name' => $p['name'], 'quantity' => $balance, 'status' => $balance === 0 ? 'out' : 'low'];
                }
            }
            return [$saleId, $alerts];
        });

        json_response(['data' => self::find($saleId), 'alerts' => $alerts], 201);
    }

    public static function find(int $id): array
    {
        $sale = Db::one(
            'SELECT s.id, s.receipt_no, s.total, s.cost_total, s.items_count, s.payment_method, s.created_at, u.name AS cashier
             FROM sales s LEFT JOIN users u ON u.id = s.user_id WHERE s.id = ?',
            [$id]
        );
        if ($sale === null) {
            throw new HttpError(404, 'Sale not found.');
        }
        $items = Db::all(
            'SELECT product_id, product_name, sku, quantity, unit_price, subtotal FROM sale_items WHERE sale_id = ? ORDER BY id',
            [$id]
        );
        $sale = self::cast($sale);
        $sale['cost_total'] = (float) $sale['cost_total'];
        $sale['items'] = array_map(fn ($i) => [
            'product_id' => $i['product_id'] === null ? null : (int) $i['product_id'],
            'product_name' => $i['product_name'],
            'sku' => $i['sku'],
            'quantity' => (int) $i['quantity'],
            'unit_price' => (float) $i['unit_price'],
            'subtotal' => (float) $i['subtotal'],
        ], $items);
        return $sale;
    }

    private static function cast(array $row): array
    {
        $row['id'] = (int) $row['id'];
        $row['total'] = (float) $row['total'];
        $row['items_count'] = (int) $row['items_count'];
        return $row;
    }
}
