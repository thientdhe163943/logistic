# API operation contract review

This proposal groups operations before HTTP contract review, as required by the brief. Published paths, payload schemas and error codes follow approval.

| Area | Operations | Review items |
| --- | --- | --- |
| Identity | Sign-in, sign-out, session lookup, tenant switch, account and permission management | Identity method, session expiry and capability matrix |
| Master | Search, read, validate and update tenant or shared records | Authorized shared resources, code scope, revision and audit |
| Intake | Validate file, preview rows and warnings, resolve disposition, commit batch, list history | Approved format, upload limits, source retention and duplicate identity |
| Dispatch | Read plan, solve, move/pin/unassign, reorder, apply and clear time override | Deterministic solver inputs, stale plans and past-day locks |
| Warehouse | Read stock, post inbound, allocate, import inventory report and read movements | Lot checks, PDF coverage and stock transaction scope |
| Actuals | Confirm, undo, list/export and review slip corrections | Idempotency scope, revision and reversal policy |
| Freight and billing | Preview freight, derive monthly totals, record adjustment and export | Rate references, rounding and closing |
| Reports | Preview and generate authorized PDFs | Approved forms, grouping, fonts and snapshot scope |
| Extensions | Review recommendations, booking, damage, ABC and slip changes | Approval and permissions for each workflow |

Resolve acting identity and membership on the server. Validate identifiers in context before accessing records. Return structured details for validation, stale revision and business warnings. Review which writes share a transaction and which commands need retry keys. Log the actor and relevant audit metadata without logging credentials or raw customer documents.

## Development contract

The running FastAPI application exposes its current OpenAPI schema at `/openapi.json` on the API service.

| Path | Methods | Notes |
| --- | --- | --- |
| `/api/health` | GET | Database connectivity |
| `/api/session` | POST, DELETE | Set or revoke the session cookie |
| `/api/me` | GET | Account and available tenant memberships |
| `/api/masters/{kind}` | GET, POST | Scoped catalog, support for q, active and offset |
| `/api/masters/{kind}/{id}` | PUT | Full replacement with revision from read/create |
| `/api/audit` | GET | Latest 50 events for current tenant, admin-only |
| `/api/imports/preview`, `/api/imports` | POST | Multipart file, owner, selected_date, append. Development Food only |
| `/api/imports` | GET | Recently committed batches in current tenant |
| `/api/dispatch/{day}` | GET, PUT | Read drafts, edit a vehicle reference with revision in Development Food |
| `/api/dispatch/{day}/solve` | POST | Development Food baseline preview or save with `?save=true` and current revision. Includes external assignments, depot and available solver points. Saved external assignments are also returned by the draft read |
| `/api/warehouse` | GET | Scoped paginated receipt ledger with owner and text filters |
| `/api/warehouse/receipts` | POST | Development Food manual receipt with a unique reference and tenant-owned master links |
| `/api/warehouse/daily/{day}` | GET | Receipt-only totals by product and owner |
| `/api/warehouse/picking-preview/{day}` | GET | Development Food admin preview scoped to current draft revision, with per-line picks and shortages |
| `/api/shipments/{day}/confirm`, `/api/shipments/{day}/undo` | POST | Development Food admin transactional lifecycle, draft revision required |
| `/api/shipments/actuals/{day}` | GET | Tenant-scoped confirmation snapshots, including reversed history |
| `/api/shipments/billing-preview/{month}` | GET | Owner freight and missing-price counts from active confirmation snapshots, plus draft storage, handling, fixed fees, subtotal, tax and total when required inputs are present |
| `/api/documents` | GET | Authenticated, role-filtered Japanese document catalog |
| `/api/learning` | GET | Development Food administrator evidence, active driver suggestions and recent manual dispatch entries |
| `/api/learning/recommendations/{id}/review` | POST | Development Food administrator decision and optional reason. Expired evidence returns 404 and an already reviewed proposal returns 409 |
| `/api/documents/{day}/{template}` | GET | Tenant-scoped preview. Optional `owner`, `vehicle_id`, `confirmation_id` and `pdf=true` for download. Otsuka stock uses its as-of date |
# Development dispatch shadow

`POST /api/dispatch/{day}/shadow` accepts `{ "revision": 1 }` for the current saved, unconfirmed draft. Access requires a Food admin in development. The response contains `revision`, `input_hash`, `solver_hash`, `preference_hash`, comparison metrics, `route_changes`, and `trace` with evidence in `preferences`. An absent draft, stale revision or confirmed shipment returns 409. The operation leaves the draft and shipment records unchanged.

The optional `strategies` array accepts `REGULAR_FIRST`, `HOME_BOUND`, `REGIONAL_OPTIMIZATION`, and `COMBINED_ADVANCED`. The response includes `advanced`, `fleet`, and `strategy_timing_ms`. Fleet configuration uses vehicle master attributes `fleet_category`, `available` and `unavailable_dates`. Region optimization uses the store master attribute `region`.

## Driver schedules, bookings and receipt history

`GET /api/operations/{kind}?start=YYYY-MM-DD&end=YYYY-MM-DD` lists `schedules` or `bookings` for the active tenant. Development admins may create with POST and edit with PUT to `/{entry_id}`, supplying the current revision. The scoped `/{entry_id}/history` endpoint lists audited revisions. Schedule and reservation time fields use minutes since midnight.

`GET /api/warehouse/receipts/{receipt_id}/movements?offset=0` returns the receipt and a page of signed stock movements, including reversal references.

## Warehouse hierarchy and analytics

- `GET /api/warehouse/hierarchy` returns the tenant's tree. `GET /api/warehouse?node_id=` scopes stock by node.
- `GET /api/warehouse/movements` accepts `start`, `end`, and optional owner, location, product, lot, reference, actor, kind and pagination filters. `export=true` retrieves a CSV with the same filters, capped at 10,000 rows.
- `GET /api/warehouse/abc` accepts the period, owner, optional warehouse and thresholds.
- `GET /api/warehouse/storage-recommendations` accepts the period, owner and warehouse. The development preview requires an active `storage-recommendations` business config with policy `development-unit-capacity-v1`.

