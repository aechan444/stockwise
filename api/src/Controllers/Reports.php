<?php
declare(strict_types=1);

final class Reports
{
    /** GET /reports/summary?from=&to= */
    public static function summary(): array
    {
        Auth::user();
        [$from, $to, $start, $end] = date_range(30);
        $range = [$start, $end];

        $totals = Db::one(
            'SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(total - cost_total), 0) AS profit
             FROM sales WHERE created_at >= ? AND created_at < ?',
            $range
        );
        $units = (int) Db::value(
            'SELECT COALESCE(SUM(si.quantity), 0) FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.created_at >= ? AND s.created_at < ?',
            $range
        );

        $daily = Db::all(
            'SELECT date(created_at) AS day, SUM(total) AS revenue, SUM(total - cost_total) AS profit, COUNT(*) AS transactions
             FROM sales WHERE created_at >= ? AND created_at < ? GROUP BY day ORDER BY day',
            $range
        );

        $topProducts = Db::all(
            'SELECT si.sku, si.product_name AS name, SUM(si.quantity) AS units, SUM(si.subtotal) AS revenue,
                    SUM(si.subtotal - si.quantity * si.unit_cost) AS profit
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.created_at >= ? AND s.created_at < ?
             GROUP BY si.sku, si.product_name ORDER BY revenue DESC LIMIT 10',
            $range
        );

        $byCategory = Db::all(
            "SELECT COALESCE(si.category, 'Uncategorized') AS category, SUM(si.quantity) AS units, SUM(si.subtotal) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.created_at >= ? AND s.created_at < ?
             GROUP BY 1 ORDER BY revenue DESC",
            $range
        );

        $byPayment = Db::all(
            'SELECT payment_method AS method, COUNT(*) AS transactions, SUM(total) AS revenue
             FROM sales WHERE created_at >= ? AND created_at < ? GROUP BY payment_method ORDER BY revenue DESC',
            $range
        );

        $revenue = (float) $totals['revenue'];
        $transactions = (int) $totals['transactions'];

        return ['data' => [
            'from' => $from,
            'to' => $to,
            'totals' => [
                'revenue' => round($revenue, 2),
                'profit' => round((float) $totals['profit'], 2),
                'transactions' => $transactions,
                'units' => $units,
                'average_sale' => $transactions > 0 ? round($revenue / $transactions, 2) : 0.0,
            ],
            'daily' => self::fillDays($from, $to, $daily),
            'top_products' => array_map(fn ($r) => [
                'sku' => $r['sku'],
                'name' => $r['name'],
                'units' => (int) $r['units'],
                'revenue' => round((float) $r['revenue'], 2),
                'profit' => round((float) $r['profit'], 2),
            ], $topProducts),
            'by_category' => array_map(fn ($r) => [
                'category' => $r['category'],
                'units' => (int) $r['units'],
                'revenue' => round((float) $r['revenue'], 2),
            ], $byCategory),
            'by_payment' => array_map(fn ($r) => [
                'method' => $r['method'],
                'transactions' => (int) $r['transactions'],
                'revenue' => round((float) $r['revenue'], 2),
            ], $byPayment),
            'inventory' => self::inventoryValue(),
        ]];
    }

    /** GET /reports/export?from=&to= — every sold line in the range as CSV */
    public static function export(): never
    {
        Auth::user();
        [$from, $to, $start, $end] = date_range(30);
        $rows = Db::all(
            'SELECT s.created_at, s.receipt_no, si.sku, si.product_name, si.category, si.quantity, si.unit_price, si.subtotal,
                    s.payment_method, u.name AS cashier
             FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN users u ON u.id = s.user_id
             WHERE s.created_at >= ? AND s.created_at < ? ORDER BY s.created_at, si.id',
            [$start, $end]
        );

        header('Content-Type: text/csv; charset=utf-8');
        header("Content-Disposition: attachment; filename=\"stockwise-sales-$from-to-$to.csv\"");
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF"); // BOM so Excel opens UTF-8 correctly
        fputcsv($out, ['Date', 'Receipt', 'SKU', 'Product', 'Category', 'Quantity', 'Unit price', 'Subtotal', 'Payment', 'Cashier'], ',', '"', '');
        foreach ($rows as $r) {
            fputcsv($out, array_map(self::csvSafe(...), array_values($r)), ',', '"', '');
        }
        fclose($out);
        exit;
    }

    /** Fills in days with no sales so charts show a continuous timeline. */
    public static function fillDays(string $from, string $to, array $rows): array
    {
        $byDay = [];
        foreach ($rows as $r) {
            $byDay[$r['day']] = $r;
        }
        $series = [];
        $day = new DateTimeImmutable($from);
        $last = new DateTimeImmutable($to);
        while ($day <= $last) {
            $key = $day->format('Y-m-d');
            $series[] = [
                'date' => $key,
                'revenue' => round((float) ($byDay[$key]['revenue'] ?? 0), 2),
                'profit' => round((float) ($byDay[$key]['profit'] ?? 0), 2),
                'transactions' => (int) ($byDay[$key]['transactions'] ?? 0),
            ];
            $day = $day->modify('+1 day');
        }
        return $series;
    }

    public static function inventoryValue(): array
    {
        $r = Db::one(
            'SELECT COUNT(*) AS products, COALESCE(SUM(quantity), 0) AS units,
                    COALESCE(SUM(quantity * cost_price), 0) AS cost_value, COALESCE(SUM(quantity * selling_price), 0) AS retail_value,
                    COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END), 0) AS out_count,
                    COALESCE(SUM(CASE WHEN quantity > 0 AND quantity <= reorder_level THEN 1 ELSE 0 END), 0) AS low_count
             FROM products'
        );
        return [
            'products' => (int) $r['products'],
            'units' => (int) $r['units'],
            'cost_value' => round((float) $r['cost_value'], 2),
            'retail_value' => round((float) $r['retail_value'], 2),
            'low_count' => (int) $r['low_count'],
            'out_count' => (int) $r['out_count'],
        ];
    }

    /** Stops spreadsheet apps from treating a cell that starts with = + - @ as a formula. */
    private static function csvSafe(mixed $value): mixed
    {
        return is_string($value) && preg_match('/^[=+\-@\t\r]/', $value) ? "'" . $value : $value;
    }
}
