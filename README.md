# StockWise — Smart Inventory System

Inventory monitoring, low-stock alerts, sales reports and QR scanning for a small store.

**Stack:** React 19 + Vite (Node.js) frontend · PHP REST API · SQLite

## Features

- **Dashboard.** Shows today's revenue, profit and sales against yesterday, a 7-day revenue chart, best sellers, recent sales, and products that need restocking.
- **Inventory.** Search and filter products by category or stock status, and add, edit or delete products. Every stock change is recorded in a per-product history.
- **QR codes.** Each product gets a QR label that encodes its SKU. You can print a sheet of labels, then scan them with a phone or laptop camera to look up, sell or restock a product. A typed code or a USB barcode scanner works too.
- **Point of sale.** Tap or scan items, take cash, e-wallet or card payments, and see the change due. Each sale prints a receipt. Stock is deducted in a single transaction, so a sale can never sell more than is on the shelf.
- **Low-stock alerts.** The navigation shows a live badge. The alerts page suggests reorder quantities and costs, exports a reorder list as CSV, and restocks a product in one step.
- **Reports.** Pick any date range up to a year to see:
  - revenue and gross profit by day
  - top products
  - sales by category
  - payment methods
  - inventory value

  Every chart can also be shown as a table, and the report exports to CSV.
- **Users and roles.** Admins manage products, categories and users. Staff can sell, scan and restock.

## Run it locally

You need **Node.js 20.19+** and **PHP 8.2+** with the `pdo_sqlite` extension enabled (check with `php -m`).

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173 and sign in:

| Role  | Username | Password   |
|-------|----------|------------|
| Admin | `admin`  | `admin123` |
| Staff | `staff`  | `staff123` |

`npm run dev` starts both the React app and the PHP API (`php -S 127.0.0.1:8000`), and the app reaches the API through Vite's `/api` proxy.

- **Running the API yourself:** start it with `cd api && php -S 127.0.0.1:8000 index.php` and set `STOCKWISE_NO_PHP=1` before running `npm run dev`.
- **First run:** the database (`api/data/stockwise.sqlite`) is created automatically with demo data: 24 products in 6 categories and about 60 days of sales. A few products start out low or out of stock, so the alerts have something to show.
- **Starting over:** `cd api && php reset-db.php` resets the demo data. Stop the API first.

### Scanning with a phone

Browsers only allow camera access on `https://` pages or on `localhost`. On the same computer, `npm run dev` is all you need. To scan from a phone, serve the app over HTTPS, for example on a host with a certificate or through a tunnel such as `ngrok http 5173`. Typing a code or using a USB barcode scanner works anywhere.

## Project layout

```
api/                     PHP REST API (no framework)
  index.php              Entry point: CORS, routes
  config.php             Settings (each one can be overridden with an environment variable)
  schema.sql, seed.php   Database tables and demo data
  reset-db.php           Recreates the demo database (command line only)
  src/
    Http.php             JSON responses, input validation, date ranges
    Db.php               PDO/SQLite connection, transactions
    Router.php, Auth.php Routing; bearer-token sessions and roles
    Controllers/         Products, Categories, Sales, Reports, Dashboard, Alerts, Users
web/                     React app (Vite + Tailwind CSS)
  src/
    pages/               One file per screen
    components/          UI kit, charts, modals, QR scanner and labels, layout
    context/             Signed-in user, stock alerts, cart
    lib/                 API client, formatting, CSV, data fetching
```

## API overview

All endpoints are under `/api`, return JSON, and need `Authorization: Bearer <token>` (except `POST /auth/login`).

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login`, `/auth/logout` · GET `/auth/me` | Sign-ins last 7 days |
| GET | `/dashboard`, `/alerts` | |
| GET/POST | `/products` | Filters: `search`, `category` (id), `status` (`ok`, `low` or `out`) |
| GET/PUT/DELETE | `/products/{id}` | Changes are admin only |
| GET | `/products/sku/{sku}` | Used by the scanner |
| POST | `/products/{id}/stock` | Body: `type` (`in`, `out` or `set`), `quantity`, `note` |
| GET/POST | `/categories` · DELETE `/categories/{id}` | |
| GET/POST | `/sales` · GET `/sales/{id}` | Filters: `from`, `to`, `search`, `page`. A sale and its stock changes are saved in one transaction |
| GET | `/reports/summary`, `/reports/export` | `from`, `to` (YYYY-MM-DD, at most one year) |
| GET/POST | `/users` · DELETE `/users/{id}` | Admin only |

Errors come back as `{"error": "message"}` with a fitting status: 401, 403, 404, 409 when there's not enough stock, or 422 for invalid input.

## Deploying

1. Build the frontend with `cd web && npm run build`.
2. Upload the contents of `web/dist/` to the web root, and upload the `api/` folder as `/api` inside it:

   ```
   public_html/
     index.html, assets/, .htaccess   ← from web/dist
     api/                             ← the api folder
   ```

3. The included `.htaccess` files take care of the rest on Apache (XAMPP, most shared hosting). They send app routes to `index.html`, send API requests to `api/index.php`, and block direct access to config, source and database files. The `api/data/` folder must be writable by PHP.

Notes:
- **API on a different domain:** set `VITE_API_URL=https://api.example.com/api` before building, and list the frontend's address in `STOCKWISE_CORS_ORIGINS` on the API server.
- **Before going live:** change the demo passwords, or delete the demo users after creating your own admin.
