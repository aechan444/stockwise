<?php
declare(strict_types=1);

// Deletes the database and recreates it with fresh demo data.
// Usage: php reset-db.php

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$config = require __DIR__ . '/config.php';
date_default_timezone_set($config['timezone']);
require __DIR__ . '/src/Http.php';
require __DIR__ . '/src/Db.php';

foreach (['', '-wal', '-shm'] as $suffix) {
    if (file_exists($config['db_path'] . $suffix)) {
        unlink($config['db_path'] . $suffix);
    }
}

$pdo = Db::pdo();
$products = $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
$sales = $pdo->query('SELECT COUNT(*) FROM sales')->fetchColumn();
echo "Database reset: $products products, $sales sales.\n";
echo "Sign in with admin / admin123 or staff / staff123.\n";
