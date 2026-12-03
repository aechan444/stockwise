<?php
// StockWise API configuration. Every value can be overridden with an environment variable.
return [
    // SQLite database file. It is created and filled with demo data on first run.
    'db_path' => getenv('STOCKWISE_DB') ?: __DIR__ . '/data/stockwise.sqlite',

    // Used for timestamps and for grouping sales by day in reports.
    'timezone' => getenv('STOCKWISE_TZ') ?: 'Asia/Manila',

    // Browser origins allowed to call the API directly (the Vite dev server proxies /api, so this is only
    // needed when the frontend is hosted on a different origin).
    'cors_origins' => array_filter(explode(',', getenv('STOCKWISE_CORS_ORIGINS') ?: 'http://localhost:5173')),

    // How long a sign-in lasts.
    'session_days' => 7,

    // Show real error messages in API responses. Keep off in production.
    'debug' => filter_var(getenv('STOCKWISE_DEBUG') ?: false, FILTER_VALIDATE_BOOLEAN),
];
