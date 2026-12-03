-- StockWise database schema (SQLite)

CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
    created_at    TEXT NOT NULL
);

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE categories (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE products (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    sku           TEXT NOT NULL UNIQUE COLLATE NOCASE,   -- the value encoded in the product's QR code
    name          TEXT NOT NULL,
    category_id   INTEGER REFERENCES categories (id) ON DELETE SET NULL,
    unit          TEXT NOT NULL DEFAULT 'pcs',
    cost_price    REAL NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
    selling_price REAL NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
    quantity      INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    reorder_level INTEGER NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);

CREATE TABLE sales (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no     TEXT UNIQUE,
    total          REAL NOT NULL,
    cost_total     REAL NOT NULL,
    items_count    INTEGER NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card', 'e-wallet')),
    user_id        INTEGER REFERENCES users (id) ON DELETE SET NULL,
    created_at     TEXT NOT NULL
);

-- Product name, SKU and prices are copied onto each line so receipts and reports stay correct
-- even if the product is later edited or deleted.
CREATE TABLE sale_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id      INTEGER NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
    product_id   INTEGER REFERENCES products (id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    sku          TEXT NOT NULL,
    category     TEXT,
    quantity     INTEGER NOT NULL CHECK (quantity > 0),
    unit_price   REAL NOT NULL,
    unit_cost    REAL NOT NULL,
    subtotal     REAL NOT NULL
);

-- Every change to a product's quantity, with the balance after the change.
CREATE TABLE stock_movements (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    type       TEXT NOT NULL CHECK (type IN ('initial', 'in', 'out', 'adjust', 'sale')),
    change     INTEGER NOT NULL,
    balance    INTEGER NOT NULL,
    note       TEXT,
    user_id    INTEGER REFERENCES users (id) ON DELETE SET NULL,
    sale_id    INTEGER REFERENCES sales (id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX idx_products_category ON products (category_id);
CREATE INDEX idx_sales_created ON sales (created_at);
CREATE INDEX idx_sale_items_sale ON sale_items (sale_id);
CREATE INDEX idx_sale_items_product ON sale_items (product_id);
CREATE INDEX idx_movements_product ON stock_movements (product_id, created_at);
CREATE INDEX idx_sessions_user ON sessions (user_id);
