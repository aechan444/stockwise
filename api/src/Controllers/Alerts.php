<?php
declare(strict_types=1);

final class Alerts
{
    /** GET /alerts — products at or below their reorder level, most urgent first */
    public static function index(): array
    {
        Auth::user();
        $rows = Db::all(
            "SELECT p.id, p.sku, p.name, p.unit, p.quantity, p.reorder_level, p.cost_price, p.updated_at, c.name AS category,
                    CASE WHEN p.quantity = 0 THEN 'out' ELSE 'low' END AS status,
                    (SELECT MAX(s.created_at) FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE si.product_id = p.id) AS last_sold_at
             FROM products p LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.quantity <= p.reorder_level
             ORDER BY p.quantity = 0 DESC, CAST(p.quantity AS REAL) / MAX(p.reorder_level, 1), p.name"
        );
        $data = array_map(function ($r) {
            $quantity = (int) $r['quantity'];
            $reorder = (int) $r['reorder_level'];
            // Suggest enough to bring stock back to twice the reorder level.
            $suggested = max($reorder * 2 - $quantity, 1);
            return [
                'id' => (int) $r['id'],
                'sku' => $r['sku'],
                'name' => $r['name'],
                'unit' => $r['unit'],
                'category' => $r['category'],
                'quantity' => $quantity,
                'reorder_level' => $reorder,
                'status' => $r['status'],
                'suggested_order' => $suggested,
                'estimated_cost' => round($suggested * (float) $r['cost_price'], 2),
                'last_sold_at' => $r['last_sold_at'],
            ];
        }, $rows);

        $out = count(array_filter($data, fn ($a) => $a['status'] === 'out'));
        return ['data' => $data, 'counts' => ['total' => count($data), 'out' => $out, 'low' => count($data) - $out]];
    }
}
