<?php
declare(strict_types=1);

/**
 * Fills a fresh database with demo data: two users, 24 products, and 60 days of sales.
 * Stock history is consistent: each product starts with an opening balance and every sale
 * is recorded as a stock movement, ending at the product's current quantity.
 */
function seed_demo_data(PDO $pdo): void
{
    mt_srand(20261203);
    $today = new DateTimeImmutable('today');
    $now = new DateTimeImmutable();
    $fmt = 'Y-m-d H:i:s';
    $opening = $today->modify('-60 days')->setTime(7, 30)->format($fmt);

    $pdo->exec('BEGIN');

    // Users
    $insertUser = $pdo->prepare('INSERT INTO users (name, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)');
    $insertUser->execute(['Store Admin', 'admin', password_hash('admin123', PASSWORD_DEFAULT), 'admin', $opening]);
    $adminId = (int) $pdo->lastInsertId();
    $insertUser->execute(['Sales Staff', 'staff', password_hash('staff123', PASSWORD_DEFAULT), 'staff', $opening]);
    $staffId = (int) $pdo->lastInsertId();

    // Categories
    $categories = [];
    $insertCategory = $pdo->prepare('INSERT INTO categories (name) VALUES (?)');
    foreach (['Beverages', 'Snacks', 'Canned Goods', 'Pantry', 'Personal Care', 'Household'] as $name) {
        $insertCategory->execute([$name]);
        $categories[$name] = (int) $pdo->lastInsertId();
    }

    // [sku, name, category, unit, cost, price, reorder level, current qty, popularity, max qty per sale]
    $catalog = [
        ['BEV-001', 'Bottled Water 500ml', 'Beverages', 'pcs', 8, 12, 24, 140, 9, 6],
        ['BEV-002', 'Soft Drink 1.5L', 'Beverages', 'bottle', 45, 65, 12, 36, 6, 3],
        ['BEV-003', 'Orange Juice 1L', 'Beverages', 'pack', 55, 79, 10, 6, 3, 2],
        ['BEV-004', 'Coffee 3-in-1 (10s)', 'Beverages', 'pack', 52, 72, 15, 48, 7, 3],
        ['BEV-005', 'Green Tea 500ml', 'Beverages', 'bottle', 20, 30, 12, 0, 4, 3],
        ['SNK-001', 'Potato Chips 60g', 'Snacks', 'pcs', 22, 35, 20, 64, 6, 4],
        ['SNK-002', 'Chocolate Bar 40g', 'Snacks', 'pcs', 18, 28, 20, 15, 5, 4],
        ['SNK-003', 'Butter Cookies 200g', 'Snacks', 'pack', 38, 55, 10, 22, 3, 2],
        ['SNK-004', 'Roasted Peanuts 100g', 'Snacks', 'pack', 15, 25, 15, 40, 4, 3],
        ['CAN-001', 'Canned Tuna 155g', 'Canned Goods', 'can', 28, 39, 24, 72, 6, 4],
        ['CAN-002', 'Corned Beef 150g', 'Canned Goods', 'can', 32, 45, 20, 9, 5, 3],
        ['CAN-003', 'Sardines 155g', 'Canned Goods', 'can', 18, 25, 24, 96, 7, 5],
        ['CAN-004', 'Pork and Beans 230g', 'Canned Goods', 'can', 24, 34, 12, 30, 3, 3],
        ['PAN-001', 'Rice 5kg', 'Pantry', 'sack', 230, 285, 8, 14, 4, 1],
        ['PAN-002', 'Cooking Oil 1L', 'Pantry', 'bottle', 85, 110, 10, 3, 4, 2],
        ['PAN-003', 'White Sugar 1kg', 'Pantry', 'pack', 60, 78, 10, 25, 4, 2],
        ['PAN-004', 'Soy Sauce 1L', 'Pantry', 'bottle', 40, 56, 8, 18, 3, 2],
        ['PAN-005', 'Instant Noodles (Chicken)', 'Pantry', 'pack', 9, 14, 50, 0, 9, 6],
        ['PCR-001', 'Shampoo Sachets (12s)', 'Personal Care', 'pack', 60, 84, 10, 20, 3, 2],
        ['PCR-002', 'Toothpaste 150g', 'Personal Care', 'tube', 55, 79, 10, 7, 3, 2],
        ['PCR-003', 'Bath Soap 135g', 'Personal Care', 'bar', 28, 42, 20, 50, 4, 3],
        ['HSE-001', 'Laundry Detergent 1kg', 'Household', 'pack', 95, 129, 8, 12, 3, 2],
        ['HSE-002', 'Dishwashing Liquid 500ml', 'Household', 'bottle', 45, 65, 10, 19, 3, 2],
        ['HSE-003', 'Tissue Roll (4s)', 'Household', 'pack', 48, 68, 10, 4, 3, 2],
    ];

    // Weighted pool so popular items sell more often
    $pool = [];
    foreach ($catalog as $i => $p) {
        $pool = array_merge($pool, array_fill(0, $p[8], $i));
    }

    // Generate sales: busier on weekends, with a gentle upward trend
    $sales = [];
    for ($d = 59; $d >= 0; $d--) {
        $day = $today->modify("-$d days");
        $weekend = (int) $day->format('N') >= 6;
        $count = mt_rand(5, 9) + ($weekend ? mt_rand(2, 5) : 0) + intdiv(60 - $d, 15);
        $times = [];
        for ($i = 0; $i < $count; $i++) {
            $times[] = $day->setTime(mt_rand(8, 20), mt_rand(0, 59), mt_rand(0, 59));
        }
        sort($times);
        foreach ($times as $at) {
            if ($at > $now) {
                continue;
            }
            $lines = [];
            $n = mt_rand(1, 4);
            for ($k = 0; $k < $n; $k++) {
                $idx = $pool[mt_rand(0, count($pool) - 1)];
                $lines[$idx] = ($lines[$idx] ?? 0) + mt_rand(1, $catalog[$idx][9]);
            }
            $r = mt_rand(1, 100);
            $sales[] = [
                'at' => $at->format($fmt),
                'user' => mt_rand(1, 10) <= 7 ? $staffId : $adminId,
                'payment' => $r <= 70 ? 'cash' : ($r <= 90 ? 'e-wallet' : 'card'),
                'lines' => $lines,
            ];
        }
    }

    // Opening stock = current quantity + everything sold, so the history adds up
    $sold = array_fill(0, count($catalog), 0);
    foreach ($sales as $sale) {
        foreach ($sale['lines'] as $idx => $qty) {
            $sold[$idx] += $qty;
        }
    }

    $insertProduct = $pdo->prepare(
        'INSERT INTO products (sku, name, category_id, unit, cost_price, selling_price, quantity, reorder_level, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $insertMovement = $pdo->prepare(
        'INSERT INTO stock_movements (product_id, type, change, balance, note, user_id, sale_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $productIds = [];
    $balance = [];
    foreach ($catalog as $idx => [$sku, $name, $cat, $unit, $cost, $price, $reorder, $qty]) {
        $insertProduct->execute([$sku, $name, $categories[$cat], $unit, $cost, $price, $qty, $reorder, $opening, $opening]);
        $productIds[$idx] = (int) $pdo->lastInsertId();
        $balance[$idx] = $qty + $sold[$idx];
        $insertMovement->execute([$productIds[$idx], 'initial', $balance[$idx], $balance[$idx], 'Opening stock', $adminId, null, $opening]);
    }

    $insertSale = $pdo->prepare(
        'INSERT INTO sales (total, cost_total, items_count, payment_method, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    $setReceipt = $pdo->prepare('UPDATE sales SET receipt_no = ? WHERE id = ?');
    $insertItem = $pdo->prepare(
        'INSERT INTO sale_items (sale_id, product_id, product_name, sku, category, quantity, unit_price, unit_cost, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($sales as $sale) {
        $total = 0.0;
        $cost = 0.0;
        $units = 0;
        foreach ($sale['lines'] as $idx => $qty) {
            $total += $qty * $catalog[$idx][5];
            $cost += $qty * $catalog[$idx][4];
            $units += $qty;
        }
        $insertSale->execute([round($total, 2), round($cost, 2), $units, $sale['payment'], $sale['user'], $sale['at']]);
        $saleId = (int) $pdo->lastInsertId();
        $setReceipt->execute([sprintf('SW-%06d', $saleId), $saleId]);
        foreach ($sale['lines'] as $idx => $qty) {
            [$sku, $name, $cat, , $unitCost, $unitPrice] = $catalog[$idx];
            $insertItem->execute([$saleId, $productIds[$idx], $name, $sku, $cat, $qty, $unitPrice, $unitCost, round($qty * $unitPrice, 2)]);
            $balance[$idx] -= $qty;
            $insertMovement->execute([$productIds[$idx], 'sale', -$qty, $balance[$idx], null, $sale['user'], $saleId, $sale['at']]);
        }
    }

    $pdo->exec('COMMIT');
}
