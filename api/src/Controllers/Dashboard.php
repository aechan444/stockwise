<?php
declare(strict_types=1);

final class Dashboard
{
    /** GET /dashboard */
    public static function index(): array
    {
        Auth::user();
        $today = new DateTimeImmutable('today');
        $fmt = 'Y-m-d 00:00:00';
        $period = fn (DateTimeImmutable $from, DateTimeImmutable $to) => Db::one(
            'SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(total - cost_total), 0) AS profit
             FROM sales WHERE created_at >= ? AND created_at < ?',
            [$from->format($fmt), $to->format($fmt)]
        );
        $todayStats = $period($today, $today->modify('+1 day'));
        $yesterdayStats = $period($today->modify('-1 day'), $today);

        $weekStart = $today->modify('-6 days');
        $daily = Db::all(
            'SELECT date(created_at) AS day, SUM(total) AS revenue, SUM(total - cost_total) AS profit, COUNT(*) AS transactions
             FROM sales WHERE created_at >= ? GROUP BY day',
            [$weekStart->format($fmt)]
        );

        $lowStock = Db::all(
            "SELECT p.id, p.sku, p.name, p.unit, p.quantity, p.reorder_level, c.name AS category,
                    CASE WHEN p.quantity = 0 THEN 'out' ELSE 'low' END AS status
             FROM products p LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.quantity <= p.reorder_level
             ORDER BY p.quantity = 0 DESC, CAST(p.quantity AS REAL) / MAX(p.reorder_level, 1), p.name LIMIT 6"
        );

        $recentSales = Db::all(
            'SELECT s.id, s.receipt_no, s.total, s.items_count, s.payment_method, s.created_at, u.name AS cashier
             FROM sales s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC, s.id DESC LIMIT 6'
        );

        $topProducts = Db::all(
            'SELECT si.product_name AS name, si.sku, SUM(si.quantity) AS units, SUM(si.subtotal) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.created_at >= ?
             GROUP BY si.sku, si.product_name ORDER BY units DESC LIMIT 5',
            [$weekStart->format($fmt)]
        );

        return ['data' => [
            'today' => [
                'revenue' => round((float) $todayStats['revenue'], 2),
                'profit' => round((float) $todayStats['profit'], 2),
                'transactions' => (int) $todayStats['transactions'],
                'yesterday_revenue' => round((float) $yesterdayStats['revenue'], 2),
            ],
            'inventory' => Reports::inventoryValue(),
            'last_7_days' => Reports::fillDays($weekStart->format('Y-m-d'), $today->format('Y-m-d'), $daily),
            'low_stock' => array_map(fn ($r) => [
                'id' => (int) $r['id'], 'sku' => $r['sku'], 'name' => $r['name'], 'unit' => $r['unit'],
                'quantity' => (int) $r['quantity'], 'reorder_level' => (int) $r['reorder_level'],
                'category' => $r['category'], 'status' => $r['status'],
            ], $lowStock),
            'recent_sales' => array_map(fn ($r) => [
                'id' => (int) $r['id'], 'receipt_no' => $r['receipt_no'], 'total' => (float) $r['total'],
                'items_count' => (int) $r['items_count'], 'payment_method' => $r['payment_method'],
                'created_at' => $r['created_at'], 'cashier' => $r['cashier'],
            ], $recentSales),
            'top_products' => array_map(fn ($r) => [
                'name' => $r['name'], 'sku' => $r['sku'], 'units' => (int) $r['units'], 'revenue' => round((float) $r['revenue'], 2),
            ], $topProducts),
        ]];
    }
}
