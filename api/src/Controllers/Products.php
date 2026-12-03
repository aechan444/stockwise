<?php
declare(strict_types=1);

final class Products
{
    private const STATUS = "CASE WHEN p.quantity = 0 THEN 'out' WHEN p.quantity <= p.reorder_level THEN 'low' ELSE 'ok' END";

    private const SELECT = 'SELECT p.id, p.sku, p.name, p.category_id, c.name AS category, p.unit, p.cost_price, p.selling_price,
        p.quantity, p.reorder_level, p.created_at, p.updated_at, ' . self::STATUS . ' AS status
        FROM products p LEFT JOIN categories c ON c.id = p.category_id';

    /** GET /products?search=&category=&status=ok|low|out */
    public static function index(): array
    {
        Auth::user();
        $where = [];
        $params = [];
        if (($search = query('search')) !== '') {
            $where[] = '(p.name LIKE ? OR p.sku LIKE ?)';
            array_push($params, "%$search%", "%$search%");
        }
        if (ctype_digit($category = query('category'))) {
            $where[] = 'p.category_id = ?';
            $params[] = (int) $category;
        }
        $where[] = match (query('status')) {
            'out' => 'p.quantity = 0',
            'low' => 'p.quantity > 0 AND p.quantity <= p.reorder_level',
            'ok' => 'p.quantity > p.reorder_level',
            default => '1 = 1',
        };
        $rows = Db::all(self::SELECT . ' WHERE ' . implode(' AND ', $where) . ' ORDER BY p.name COLLATE NOCASE', $params);
        return ['data' => array_map(self::cast(...), $rows)];
    }

    /** GET /products/{id} — product with recent stock history and 30-day sales */
    public static function show(array $params): array
    {
        Auth::user();
        $product = self::find((int) $params['id']);
        $movements = Db::all(
            'SELECT m.id, m.type, m.change, m.balance, m.note, m.created_at, m.sale_id, s.receipt_no, u.name AS user
             FROM stock_movements m
             LEFT JOIN users u ON u.id = m.user_id
             LEFT JOIN sales s ON s.id = m.sale_id
             WHERE m.product_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT 50',
            [$product['id']]
        );
        $since = (new DateTimeImmutable('today'))->modify('-29 days')->format('Y-m-d 00:00:00');
        $stats = Db::one(
            'SELECT COALESCE(SUM(si.quantity), 0) AS units, COALESCE(SUM(si.subtotal), 0) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE si.product_id = ? AND s.created_at >= ?',
            [$product['id'], $since]
        );
        return [
            'data' => $product + [
                'movements' => $movements,
                'sold_30d' => (int) $stats['units'],
                'revenue_30d' => round((float) $stats['revenue'], 2),
            ],
        ];
    }

    /** GET /products/sku/{sku} — used by the QR scanner */
    public static function bySku(array $params): array
    {
        Auth::user();
        $row = Db::one(self::SELECT . ' WHERE p.sku = ?', [trim($params['sku'])]);
        if ($row === null) {
            throw new HttpError(404, 'No product found with code "' . $params['sku'] . '".');
        }
        return ['data' => self::cast($row)];
    }

    /** POST /products */
    public static function store(): never
    {
        $user = Auth::admin();
        $body = request_body();
        $data = self::validate($body);
        $quantity = v_int($body, 'quantity', 'Opening stock', 0, 1_000_000, 0);

        $id = Db::transaction(function () use ($data, $quantity, $user) {
            $data['sku'] ??= self::generateSku();
            self::assertSkuFree($data['sku']);
            $now = now();
            $id = Db::insert(
                'INSERT INTO products (sku, name, category_id, unit, cost_price, selling_price, quantity, reorder_level, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$data['sku'], $data['name'], $data['category_id'], $data['unit'], $data['cost_price'], $data['selling_price'],
                 $quantity, $data['reorder_level'], $now, $now]
            );
            if ($quantity > 0) {
                Db::run(
                    'INSERT INTO stock_movements (product_id, type, change, balance, note, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [$id, 'initial', $quantity, $quantity, 'Opening stock', $user['id'], $now]
                );
            }
            return $id;
        });
        json_response(['data' => self::find($id)], 201);
    }

    /** PUT /products/{id} — quantity is changed only through /stock so every change is logged */
    public static function update(array $params): array
    {
        Auth::admin();
        $product = self::find((int) $params['id']);
        $data = self::validate(request_body());
        $data['sku'] ??= $product['sku'];
        if (strcasecmp($data['sku'], $product['sku']) !== 0) {
            self::assertSkuFree($data['sku']);
        }
        Db::run(
            'UPDATE products SET sku = ?, name = ?, category_id = ?, unit = ?, cost_price = ?, selling_price = ?, reorder_level = ?, updated_at = ?
             WHERE id = ?',
            [$data['sku'], $data['name'], $data['category_id'], $data['unit'], $data['cost_price'], $data['selling_price'],
             $data['reorder_level'], now(), $product['id']]
        );
        return ['data' => self::find($product['id'])];
    }

    /** DELETE /products/{id} — past sales keep their own copy of the product name and SKU */
    public static function destroy(array $params): array
    {
        Auth::admin();
        $product = self::find((int) $params['id']);
        Db::run('DELETE FROM products WHERE id = ?', [$product['id']]);
        return ['ok' => true];
    }

    /** POST /products/{id}/stock  {type: in|out|set, quantity, note} */
    public static function adjustStock(array $params): array
    {
        $user = Auth::user();
        $body = request_body();
        $type = $body['type'] ?? '';
        if (!in_array($type, ['in', 'out', 'set'], true)) {
            throw new HttpError(422, 'Choose whether to add stock, remove stock or set the count.');
        }
        $quantity = v_int($body, 'quantity', 'Quantity', $type === 'set' ? 0 : 1, 1_000_000);
        $note = v_string($body, 'note', 'Note', false, 200);

        Db::transaction(function () use ($params, $type, $quantity, $note, $user) {
            $product = Db::one('SELECT id, quantity, unit FROM products WHERE id = ?', [(int) $params['id']]);
            if ($product === null) {
                throw new HttpError(404, 'Product not found.');
            }
            $current = (int) $product['quantity'];
            [$change, $movementType] = match ($type) {
                'in' => [$quantity, 'in'],
                'out' => [-$quantity, 'out'],
                'set' => [$quantity - $current, 'adjust'],
            };
            if ($type === 'out' && $quantity > $current) {
                throw new HttpError(409, "Only $current {$product['unit']} in stock.");
            }
            if ($change === 0) {
                throw new HttpError(422, "Stock is already $current.");
            }
            $balance = $current + $change;
            $now = now();
            Db::run('UPDATE products SET quantity = ?, updated_at = ? WHERE id = ?', [$balance, $now, $product['id']]);
            Db::run(
                'INSERT INTO stock_movements (product_id, type, change, balance, note, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$product['id'], $movementType, $change, $balance, $note, $user['id'], $now]
            );
        });
        return ['data' => self::find((int) $params['id'])];
    }

    // ---------- helpers ----------

    public static function find(int $id): array
    {
        $row = Db::one(self::SELECT . ' WHERE p.id = ?', [$id]);
        if ($row === null) {
            throw new HttpError(404, 'Product not found.');
        }
        return self::cast($row);
    }

    public static function cast(array $row): array
    {
        foreach (['id', 'quantity', 'reorder_level'] as $key) {
            $row[$key] = (int) $row[$key];
        }
        $row['category_id'] = $row['category_id'] === null ? null : (int) $row['category_id'];
        $row['cost_price'] = (float) $row['cost_price'];
        $row['selling_price'] = (float) $row['selling_price'];
        return $row;
    }

    private static function validate(array $body): array
    {
        $sku = v_string($body, 'sku', 'SKU', false, 40);
        if ($sku !== null) {
            if (!preg_match('/^[A-Za-z0-9._-]+$/', $sku)) {
                throw new HttpError(422, 'SKU can only contain letters, numbers, dots, dashes and underscores.');
            }
            $sku = strtoupper($sku);
        }
        $categoryId = $body['category_id'] ?? null;
        if ($categoryId !== null && $categoryId !== '') {
            $categoryId = v_int($body, 'category_id', 'Category', 1);
            if (Db::value('SELECT 1 FROM categories WHERE id = ?', [$categoryId]) === null) {
                throw new HttpError(422, 'That category no longer exists.');
            }
        } else {
            $categoryId = null;
        }
        return [
            'sku' => $sku,
            'name' => v_string($body, 'name', 'Product name'),
            'category_id' => $categoryId,
            'unit' => v_string($body, 'unit', 'Unit', false, 20) ?? 'pcs',
            'cost_price' => v_money($body, 'cost_price', 'Cost price'),
            'selling_price' => v_money($body, 'selling_price', 'Selling price'),
            'reorder_level' => v_int($body, 'reorder_level', 'Reorder level', 0, 1_000_000, 10),
        ];
    }

    private static function assertSkuFree(string $sku): void
    {
        if (Db::value('SELECT 1 FROM products WHERE sku = ?', [$sku]) !== null) {
            throw new HttpError(409, "A product with SKU $sku already exists.");
        }
    }

    private static function generateSku(): string
    {
        do {
            $sku = 'SW-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        } while (Db::value('SELECT 1 FROM products WHERE sku = ?', [$sku]) !== null);
        return $sku;
    }
}
