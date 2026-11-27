# Local logistics development

1. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` to a strong URL-safe value and set `DEV_ADMIN_PASSWORD` to a unique value of at least 12 characters.
2. Run `docker compose up --build -d`. The API applies Alembic migrations at boot.
3. Run `docker compose exec api python -m app.seed`. This creates the development-only `dev-admin` account and two tenants. Re-running the seed preserves the existing password.
4. Open `http://127.0.0.1:5173`. Sign in as `dev-admin` and select 開発用 食品 for import and draft dispatch. Open `http://127.0.0.1:5173/api/health` for dependency status. FastAPI OpenAPI is available on the internal API service at `/openapi.json`.

Keep Compose local. It enables development routes and binds the web service to loopback. Do not load customer data into this development environment.

## Phase 3 development workflows

Open **Chứng từ tiếng Nhật** on the loading screen to select, preview and download a provisional Japanese PDF. Browser print for monthly estimates remains on the billing screen. See [document data and known limits](analysis/phase33_documents_checkpoint.md).

See [financial tariff setup and known limits](analysis/phase33_financial_checkpoint.md) for Ace, Otsuka, and monthly storage handling.

After assigning all development shipment lines and checking picking, use **Xác nhận xuất hàng** on the dispatch tab. Open **Thực tế xuất hàng** and **Tồn kho** on the same delivery date to verify the event and stock balance. Return to dispatch and use **Hủy xác nhận xuất hàng** to post the reversal. For synthetic Sanko freight create an owner-scoped `freight` tariff with `region_prices` indexed by the store's `area`. For Sanyo use `kanzan_price`. Estimates capture the tariff revision at confirmation and exclude reversed actuals. The billing tab does not issue invoices.

Trunk rules are evaluated in creation order. Set JSON fields `name` (optional destination search terms), `area`, `city`, `owner` (optional owner code) and `trunk` (target name or `自社便`). The solver uses destination-name, municipality, then prefecture priority. A later matching rule wins within the same priority. Vendor masters use their owner scope and code, plus JSON `assign` and `charge` (`○` enables the flag). Owner JSON `trunkByVendor` limits geographical trunk and long-distance rules as in the prototype. In development, `rangeKm` defaults to 100 and `farTrunk` defaults to `路線便`. Setting `rangeKm` to zero disables distance routing. The map plots master coordinates and straight lines between solver stops.

To preview picking at a position, set its `stock_kind` to `pallet` or `loose` and set a nonnegative integer `picking_sequence`. Optionally set `cases_per_pallet` on the product. Create a receipt, import and assign shipments, then open Chi tiết chất hàng for the same date. The preview shares received quantities across assigned lines in import order. It leaves receipts unchanged and excludes later receipts, unassigned lines and Sanyo.

- Automatic dispatch uses the original JavaScript solver under Node inside the Python API container. Create a business-config master with code `dispatch` and JSON fields `depotLat`, `depotLng`, `start`, `end`, `speed`, `road`, `svcBase`, and `svcPer`. Vehicles require `cap_saisu`, `cap_kg` and `tons`, directly or via `vehicle_type` by code. Stores require owner-scoped codes and `lat` and `lng`. Optional constraints include `ws` and `we` in minutes after midnight, `minT`, `maxT` and `fixed_driver` matching a vehicle's `driver` value. Import after creating product masters so shipment lines have saisu and weight. Use the preview button before saving a development draft.
- To record manual receiving, create a warehouse and a warehouse-location master whose JSON field `warehouse_id` is the warehouse record's numeric ID. Create products for Sanko, Ace, or Otsuka. On the location-inventory tab enter the receipt reference, product, location, lot and quantity. The global date is the receipt date. The daily tab shows receipt totals for the selected date and earlier receipts.
- Migration `0004_solver_result` adds nullable dispatch results. `0005_stock_receipts` adds the receipt ledger. Apply them with `docker compose --env-file .env up --build -d --wait`. Verify the installed revision with `docker compose --env-file .env exec -T api alembic current`.
- Run Python integration tests with Node on PATH, or set `LOGISTICS_NODE` to its executable path.

## Run tests

```sh
pip install -r backend/requirements-dev.txt
PYTHONPATH=backend python -m pytest backend/tests
PYTHONPATH=backend python -m ruff check backend
node --test backend/tests/address-key.test.mjs backend/tests/solver-baseline.test.mjs
cd frontend
npm ci
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser test expects a running development stack and `DEV_ADMIN_PASSWORD` in the process environment. It uses synthetic records and a fixed delivery date. Set `TEST_BASE_URL` to override the local address or `CHROMIUM_EXECUTABLE` to use an installed Chromium.

On Windows PowerShell, set `$env:PYTHONPATH = 'backend'` before running Python checks. With Node 22.18 or later, `npm run test:browser` runs the same Playwright scenario directly, without the test-runner wrapper.

Run `node scripts/benchmark-solver.mjs` from the repository root to measure the isolated prototype on a synthetic 1,000-line/150-stop workload.
