# ShopIntel

An e-commerce and customer intelligence application with independent customer and administrator portals. React, Tailwind CSS, Recharts and Lucide provide the interface. FastAPI, SQLAlchemy and SQLite provide persistent shopping and administration APIs. Python's standard library calculates statistics and aggregates from stored records.

This is an academic demonstration. Prices, inventory, customers, orders, reviews and payments are sample data. All payments are simulated; the application never requests card numbers, CVVs, UPI PINs or banking credentials.

## Run on Windows

Install **Python 3.11 or newer** and **Node.js 20.19 or newer**, then extract this ZIP. Run **SETUP_WINDOWS.cmd** once, followed by **START_WINDOWS.cmd**. Open **http://127.0.0.1:8002** after the server reports that startup is complete. Keep the terminal window open while using the app; press `Ctrl+C` to stop.

The scripts perform the same steps as these PowerShell commands, run from the extracted `shopintel` directory:

```powershell
py -3 -m venv .venv
$env:DISABLE_SQLALCHEMY_CEXT = "1"
.\.venv\Scripts\python.exe -m pip install --force-reinstall --no-deps --no-binary=SQLAlchemy "SQLAlchemy>=2.0,<3"
Remove-Item Env:\DISABLE_SQLALCHEMY_CEXT
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item .env.example .env
Set-Location frontend
npm ci
npm run build
Set-Location ..\backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002
```

Dependency installation requires internet access. Bundled product photographs and demonstration extraction work locally afterward. The Python server serves the built frontend, so normal use needs only one server process. First startup creates and seeds SQLite; subsequent startups preserve changes.

On later visits, run `START_WINDOWS.cmd`. Or, from the project root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002
```

Windows commands and launch scripts are provided for installation; automated verification of this delivery runs on Linux. On Linux/macOS, use `python3 -m venv .venv` and `.venv/bin/python` instead of the Windows interpreter paths.

## Demo accounts

| Portal | Route | Username/email | Password |
| --- | --- | --- | --- |
| Admin | `/admin/login` | `admin` | `admin` |
| Customer | `/user/login` | `demo@shopintel.test` | `DemoShop123!` |

Customers can register at `/user/register`. Each customer has an independent cart, wishlist, addresses, profile and order history. Customer accounts cannot access admin APIs. The admin and customer login pages and layouts are separate; their authentication principals share a role-controlled database table, with administrator metadata in `admins`.

The default credentials are only for local demonstrations. Change the admin password in Settings before production-mode startup.

## Features

- Customer shopping: product search, categories, brand/price/rating filters, sorting, pagination, product photographs and galleries, zoom, specifications, reviews, comparisons and related products.
- Checkout: persistent carts, quantities, save for later, coupons, category tax, delivery charges, saved addresses, simulated COD/UPI/card/wallet payment, receipts and order history.
- Administration: product CRUD and archival, image uploads, CSV import/export, categories and taxes, customer activation, order lifecycle and FIFO processing, payments/refunds, inventory/restocking, audit history, coupons and settings.
- Intelligence: database-derived sales and customer charts, price statistics, spending segments, inventory statistics, review keyword frequencies and approved price extraction.
- Reports: date-filtered CSV/JSON downloads for daily/monthly sales, products, categories, customers, inventory, low stock, payments, comparisons and review keywords.
- Integrity: secure password hashing, JWT expiry, role checks, validation, rate limiting, transactions, atomic stock deduction, idempotent checkout and preserved historical order snapshots.

## Prices and calculations

All listed prices are **sample INR values excluding tax**. A tax rate of `18` means 18%, not 0.18%. Rates can be configured by category and product.

```text
Subtotal = sum(selling price × quantity)
Taxable merchandise = subtotal − applicable coupon discount
Tax = sum(discount-adjusted line amount × category/product tax rate)
Final bill = taxable merchandise + tax + delivery charge
```

Discounts are allocated proportionally across lines before tax, and money is rounded to two decimals. Checkout recalculates the bill and validates stock on the server. A unique checkout request key prevents duplicate successful orders when a request is retried.

Order revenue includes tax and delivery, excludes cancelled orders and refunded payments, and is not the same as cash collected. Category/product revenue is discounted merchandise value excluding tax and delivery. Inventory turnover is a labelled estimate. Review complaint/preference signals are simple keyword analysis, not a trained sentiment model.

## Sample data and photographs

On a fresh database, the seed creates 60 products across 12 categories, 20 fictional customers, 100 simulated orders, 100 simulated payments and 150 sample reviews linked to eligible purchases. Seeding is repeatable and does not reset existing data.

Product photographs are bundled in `frontend/public/products`. Their sources, attribution and usage qualifications are recorded in `IMAGE_SOURCES.md`. Catalog API assets are for learning/prototyping; the API project's license does not independently establish commercial advertising rights for every third-party image or trademark. Replace sample assets with authorized commercial product assets before a real store launch.

## Approved extraction

The offline demonstration parses a synthetic product catalog with BeautifulSoup and saves clearly labelled INR comparison records. It needs no external access.

Optional live extraction is restricted to direct HTTPS product pages under `books.toscrape.com/catalogue/.../index.html`, a scraping practice site. It checks robots.txt, rate limits and response size, rejects redirects/unapproved hosts, and handles extraction errors. Select a catalog product with the exact extracted book title. Fictional GBP prices retain their currency and are never silently compared to INR. Authentication, CAPTCHA and access restrictions are not bypassed.

## Development

Start FastAPI on port 8002 as above, adding `--reload` when editing the backend. In a second PowerShell window, from the project root:

```powershell
Set-Location frontend
npm run dev
```

Open `http://localhost:3000`. Vite proxies `/api` and `/uploads` to FastAPI. Rebuild with `npm run build` before returning to single-server mode.

Interactive REST API documentation is available at **http://127.0.0.1:8002/docs**. Protected calls use `Authorization: Bearer <token>`. Obtain a token from `/api/auth/login`; use Swagger's Authorize control for authenticated requests.

```text
shopintel/
  backend/
    app/
      main.py             App startup, APIs and frontend serving
      database.py         SQLAlchemy sessions and SQLite settings
      models.py           Relational tables, keys and constraints
      security.py         Passwords, JWT, roles and validation
      core.py             Shopping and administration workflows
      seed.py             Idempotent demo initialization
      intelligence.py     Analytics, reviews, scraping and reports
      catalog.json        Sample catalog
    tests/                Isolated unit/integration tests
    requirements.txt
  frontend/
    src/                  React portal source and API helpers
    public/products/      Local product photos
    dist/                 Built app, when included
    package-lock.json
  .env.example
  DATA_STRUCTURES.md
  IMAGE_SOURCES.md
```

## Tests

From the project root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Set-Location ..\frontend
npm run build
```

Tests use a temporary SQLite database, separate from your application data. They cover account isolation, roles, validation, bill calculations, coupons, concurrent inventory purchases, duplicate requests, transaction rollback, cancellation/refunds, order snapshots, FIFO, verified reviews, database-driven analytics and exports. The frontend build verifies compilation; browser interaction checks provide additional evidence.

## Configuration and stored files

Copy `.env.example` to `.env` in the project root. The application loads this file; existing terminal environment variables take precedence.

- `APP_ENV`: `development` for the local demo. Production requires a strong secret and a changed admin password.
- `JWT_SECRET`: signing secret. Changing it invalidates existing tokens.
- `DATABASE_URL`: optional SQLite URL; defaults to `backend/shopintel.db`.
- `SEED_DEMO`: defaults to `true`; creates the demonstration only when no initialized admin exists.
- `EXPORT_DIR`: optional export destination; defaults to `backend/exports`.
- `CORS_ORIGINS`: comma-separated development origins.

Uploads are stored in `backend/uploads`; report copies are retained in dated folders under `backend/exports`. Do not commit databases, exports, uploads, `.env` or dependency folders. Protect customer report files with operating-system access controls. Back up the database and uploaded images while the server is stopped.

To create a fresh demonstration without deleting existing data, stop the app and set a different `DATABASE_URL`, for example `sqlite:///./another-demo.db` when starting from `backend`. Startup initializes that new database. Point back to the original URL to recover the previous workspace. Never remove a database unless you intend to discard its records.

## Limits and troubleshooting

This is an academic application, not a production payment service. Use a single local process. A public store needs production hosting/HTTPS, reviewed taxes and asset rights, database migrations/backups, monitoring and a compliant payment provider. Rate limiting is process-local and browser tokens need appropriate session/XSS controls for public deployment.

- If `py` or `npm` is missing, install Python/Node and reopen the terminal.
- Smart App Control can block unsigned native extensions. The setup script installs SQLAlchemy from source without its optional C extensions; leave Windows security protections enabled.
- The separately packaged desktop executable is unsigned and may be blocked by Smart App Control. Use the source `START_WINDOWS.cmd` launcher instead of weakening Windows protections.
- If port 8002 is in use, stop the previous ShopIntel process. Update the Vite proxy if you change the API port during development.
- If the frontend is not built, run `npm ci` and `npm run build` in `frontend`.
- If a session expires, sign in again.
- If live extraction is unavailable, use the offline source.
- If a report is empty, check its date range and whether orders were cancelled or refunded.

## Desktop release 1.1.0

For the prebuilt Windows application, extract the entire Windows ZIP and open `ShopIntel.exe`. Python and the backend dependencies are bundled. Microsoft Edge WebView2 Runtime is required. Keep the `app` and `runtime` folders beside the executable. Close the old version before opening an updated copy. Saved data lives in `%LOCALAPPDATA%\ShopIntel`; changing the application folder does not reset it.

See `CHANGELOG.md` for interface and workflow changes and `VERIFICATION.md` for the exact checks performed. Customer receipts now download as readable HTML, with print styling for saving a PDF through your browser.

## Frontend verification

From `frontend`, run `npm ci`, then `npm test` for the receipt escaping test. For browser checks, run `npx playwright install chromium` once. Start a **disposable local demo server**, build the frontend, then run `npm run test:ui` and `npm run test:a11y`. The UI tests create a test product and place/cancel simulated orders, so do not point them at a store with real records.

The default test server is `http://127.0.0.1:8002`. Set `SHOPINTEL_TEST_URL` to use another local server, `SHOPINTEL_BROWSER` to use an existing Chromium executable, or `SHOPINTEL_TEST_OUTPUT` to choose the report/screenshot folder. On Windows PowerShell, set an environment variable with `$env:SHOPINTEL_TEST_URL = "http://127.0.0.1:8002"`. Run `python desktop/test_startup.py` with the backend environment to check desktop-server startup, shutdown and data persistence.
