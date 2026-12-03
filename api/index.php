<?php
declare(strict_types=1);

/*
 * StockWise REST API — single entry point.
 * Dev:  php -S 127.0.0.1:8000 index.php   (run inside this folder)
 * Apache: requests are rewritten here by .htaccess
 */

$config = require __DIR__ . '/config.php';
date_default_timezone_set($config['timezone']);

require __DIR__ . '/src/Http.php';
require __DIR__ . '/src/Db.php';
require __DIR__ . '/src/Router.php';
require __DIR__ . '/src/Auth.php';
foreach (glob(__DIR__ . '/src/Controllers/*.php') as $file) {
    require $file;
}

// CORS (only needed when the frontend is served from another origin)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && in_array($origin, $config['cors_origins'], true)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Accept /api/products as well as /products (whatever comes after the last "/api" segment)
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if (preg_match('#/api(/.*)?$#', $path, $m)) {
    $path = $m[1] ?? '/';
}
$path = '/' . trim($path, '/');

$router = new Router();

$router->get('/', fn () => ['name' => 'StockWise API', 'status' => 'ok']);

// Auth
$router->post('/auth/login', function () {
    $body = request_body();
    return Auth::login(v_string($body, 'username', 'Username', true, 40), (string) ($body['password'] ?? ''));
});
$router->post('/auth/logout', fn () => Auth::logout());
$router->get('/auth/me', fn () => ['user' => Auth::user()]);

// Dashboard & alerts
$router->get('/dashboard', fn () => Dashboard::index());
$router->get('/alerts', fn () => Alerts::index());

// Catalog
$router->get('/categories', fn () => Categories::index());
$router->post('/categories', fn () => Categories::store());
$router->delete('/categories/{id}', fn ($p) => Categories::destroy($p));

$router->get('/products', fn () => Products::index());
$router->post('/products', fn () => Products::store());
$router->get('/products/sku/{sku}', fn ($p) => Products::bySku($p));
$router->get('/products/{id}', fn ($p) => Products::show($p));
$router->put('/products/{id}', fn ($p) => Products::update($p));
$router->delete('/products/{id}', fn ($p) => Products::destroy($p));
$router->post('/products/{id}/stock', fn ($p) => Products::adjustStock($p));

// Sales & reports
$router->get('/sales', fn () => Sales::index());
$router->post('/sales', fn () => Sales::store());
$router->get('/sales/{id}', fn ($p) => Sales::show($p));
$router->get('/reports/summary', fn () => Reports::summary());
$router->get('/reports/export', fn () => Reports::export());

// Users
$router->get('/users', fn () => Users::index());
$router->post('/users', fn () => Users::store());
$router->delete('/users/{id}', fn ($p) => Users::destroy($p));

try {
    $router->dispatch($_SERVER['REQUEST_METHOD'] ?? 'GET', $path);
} catch (HttpError $e) {
    json_response(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log((string) $e);
    json_response(['error' => $config['debug'] ? $e->getMessage() : 'Something went wrong on the server. Please try again.'], 500);
}
