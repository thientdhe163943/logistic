# Verification report

## Phase 4.1 route learning continuation

36 Pytest cases, 11 JavaScript regressions, Ruff, ESLint, Vite build and the PostgreSQL Chrome smoke passed. Route fixtures cover co-route deduplication, observed reverse direction, missing sequence, region, last stop and proposal creation. The browser smoke verifies the Learning panel, not the paired review or comparative solver workflow. No integrated benchmark ran.

## Phase 4 learning checkpoint

34 Pytest cases and 11 JavaScript regressions passed. Ruff, ESLint, TypeScript and Vite build passed. The learning API integration verifies distinct confirmation counts, accepted review persistence, duplicate review rejection, tenant/role denial and expiry after reversal. The first browser run surfaced an Ant Design row-key warning. The UI now uses the persisted audit ID, and the Chrome smoke passed on PostgreSQL with the learning panel open and the prior shipment/document workflow preserved. Browser review submission, customer-history validation and the integrated dispatch benchmark were not run. PostgreSQL remains on `0006_shipment_events`.

## Phase 3.3C documents checkpoint

33 Pytest cases, 11 JavaScript regressions, Ruff, ESLint, TypeScript and Vite build passed. Chrome smoke on the existing PostgreSQL volume downloaded a dispatch PDF from a confirmed shipment and exercised reversal. The API test verifies loading-lot data, PDF signature, cross-tenant rejection and reversed-history labeling. A synthetic Japanese 100-line loading PDF produced four landscape pages with repeated column headings. PDFium extracted Japanese text from all pages and the rendered first page was visually reviewed. Customer-form parity and embedded font verification remain open.

## Phase 3.3 financial continuation

33 Pytest cases and 11 JavaScript regressions passed. The financial additions cover Ace rank boundaries, Otsuka split policies at 12/13/24 tonnes, missing rate and mixed vendor flags, storage rounding and reversal-aware aggregation. Ruff, ESLint, TypeScript and Vite build passed. Chrome smoke on PostgreSQL generated a provisional billing PDF. The first print had extra portrait pages, corrected by applying the landscape page rule to the document body. PDFium confirmed one landscape page with the provisional label, and the rendered Vietnamese table was visually reviewed. Full acceptance E2E, Japanese PDF fidelity and integrated dispatch benchmark remain open.

## Phase 3.3 checkpoint

20 Pytest and 11 JavaScript regression cases passed. Ruff, ESLint, TypeScript and Vite build passed. The PostgreSQL development stack upgraded its existing volume to `0006_shipment_events`. The backend integration suite exercised insufficient stock, injected failure and rollback, same-revision retries, confirmed-day protection, tenant isolation, confirmation, undo, reconfirmation and excluding reversed actuals from monthly freight. Chrome smoke on PostgreSQL exercised development confirmation and undo through the UI, confirmed actual history and observed stock moving from 10 to 2 and back to 10. It wrote synthetic E2E records to the Food development tenant. The full requirements E2E, integrated dispatch benchmark and customer UAT remain pending.

## Phase 3 continuation

18 Pytest cases, 11 JavaScript regressions, Ruff, ESLint, TypeScript and Vite build passed. The first pass of the new distance test omitted a required name on its synthetic master fixture. The fixture was corrected and the full Pytest suite passed. Playwright smoke passed on the existing PostgreSQL volume at `0005_stock_receipts`. A separate Chrome check verified the map preview against the saved development dataset and wrote `frontend/test-results/browser-smoke/phase3-dispatch-map.png`. Full lifecycle E2E, customer-data validation and the integrated dispatch benchmark remain pending.

## Phase 4 checkpoint

Ruff, ESLint, TypeScript and Vite build passed. All 15 Pytest and 11 JavaScript regressions passed, including the picking preview assertions for shared remaining quantity, revision checks, tenant denial and unchanged receipts. Chrome smoke against the local PostgreSQL stack passed with the new picking column and refreshed screenshots for the eight tabs. The stack remains running at `http://127.0.0.1:5173`. No integrated benchmark, customer-data UAT, backup/restore exercise or full shipment lifecycle E2E ran in this checkpoint.

## Phase 3

15 Pytest cases and 11 JavaScript regressions passed. The PostgreSQL development stack reached `0005_stock_receipts (head)` on its existing volume. A live API smoke check used synthetic records to verify solver save/reload, a decimal receipt, and daily receipt totals. Chrome smoke passed and wrote eight Japanese tab screenshots at 1440 × 900 to `frontend/test-results/browser-smoke/`. The smoke still covers manual dispatch in the browser. The solver and receipt checks ran through the API. TypeScript, ESLint, Ruff and Vite build passed. Vite retains its bundle-size warning.

The requested full business E2E and integrated 1,000-line benchmark have not run. The previous 926 ms measurement remains an isolated prototype measurement. Synthetic records tagged `QA-` and browser smoke records were written to the development Food tenant.

| Check | Result |
| --- | --- |
| Pytest | 13 passed on a migrated SQLite database. Tests cover session expiry, tenant isolation, permissions, owner-scoped master codes, revisions, audit, four owner mappings, UTF-8 BOM, CP932, XLSX zero padding, unit rules, import-to-draft persistence and allocation previews |
| Node regression | 11 passed, covering address keys and an isolated prototype solver fixture |
| Ruff, ESLint and TypeScript | Passed |
| Alembic | Upgrade and metadata drift check passed on SQLite. PostgreSQL SQL generation passed |
| Vite build | Passed. The main minified bundle exceeded Vite's default 500 kB warning threshold |
| Static Japanese UI audit | No errors or warnings |
| Docker Compose | PostgreSQL and API reached healthy state, and the web-proxied health endpoint returned `ok`. The owner-scope migration applied to the existing QA database |
| Playwright on PostgreSQL | Passed using the direct browser smoke runner with installed Chrome. Flow covers sign-in, vehicle creation, CSV preview and commit, drag-and-drop dispatch, provisional loading sheet, reload, tenant switch and sign-out. No unexpected console errors or document overflow at 1440, 820 and 390 px |
| Frontend dependency audit | The final container install reported zero npm audit vulnerabilities |
| Isolated prototype benchmark | 926 ms for distance-matrix construction and solve on one synthetic fixture with 1,000 lines, 150 stops and 20 vehicles. The baseline assigned all 150 stops and its own evaluator found no infeasible vehicle routes for this fixture |

Customer-file parity, final PDF comparison, production security review, full TC-001–007 and an integrated dispatch benchmark remain open. The XLS parser is implemented, with no checked-in XLS fixture.
# Phase 4.2A verification

- 36 Pytest cases passed. Coverage includes revision conflict, tenant scope, the same baseline and assisted metrics without preferences, accepted sequence evidence and expiration after reversal, and an unchanged dispatch response after shadow evaluation. Ruff passed.
- JavaScript regressions cover an applied swap, manual stop protection, delivery-window rejection and duplicate destinations. 15 passed.
- Docker frontend production build, ESLint and Playwright logistics smoke passed. The build reported a bundle above 500 kB. The smoke verifies that the shadow comparison button is enabled for a saved draft. Full browser E2E still needs accepted history and a visible route change.
- Synthetic solver benchmark with 1,000 lines, 150 stops and 20 available vehicles used 17 vehicles and assigned all 150 stops. Baseline took 845 ms and the shadow sequence pass added 5 ms. Both estimated 305.41 km. All 133 synthetic preferences were declined and all routes passed evaluation. Acceptance-fixture benchmarking through the full API is pending.

## Phase 4.2C and 4.2D

- Ruff, 36 Pytest cases, 25 JavaScript regressions, TypeScript, Docker ESLint, Vite build, and the logistics Playwright smoke passed. Browser smoke verifies the existing workflow and the comparison entry point. The approved-history Learning browser journey remains pending.
- Controlled fixtures confirm spot consolidation, fallback for insufficient weight or unavailable regular vehicles, manual and fixed protections, a shorter return leg, delivery window rejection, regional crossing reduction, and a changed Learning route serialized by the real solver bridge.
- Isolated benchmark reproduced 133 declined reversed-adjacency proposals. Every candidate increased estimated distance under the development policy. The separate controlled Learning fixtures applied both an adjacent swap and a nonadjacent relocation.
- HTTP benchmark through Uvicorn and an isolated PostgreSQL schema took 7,007 ms for 150 lines and 150 destinations. Baseline execution accounted for 6,892 ms. Learning, regular-first, home-bound, regional and combined added approximately 0.24, 0.27, 7.32, 2.34 and 2.29 ms respectively as incremental solver passes. All strategies reported three vehicles, 134.15 km, zero unassigned and zero infeasible routes. This fixture had no approved historical preferences.
- The 1,000-line HTTP run returned 503 in 8,079 ms. No quality metrics were available at that scale. Dispatch reads before and after both requests matched. Benchmark data was loaded directly into a disposable schema, with HTTP used for login, dispatch reads and comparison. Frontend timings are pending.

## Phase 4.3 and warehouse movement history

- Ruff and 37 Pytest cases passed, including driver and vehicle conflicts, invalid breaks, stale revisions, booking duplicates and cancellation, viewer write denial, tenant isolation, and the stock movement reversal ledger. All 25 existing JavaScript regression cases passed.
- Docker migrated the existing PostgreSQL volume to `0007_operations_entries`. ESLint, TypeScript and the frontend build passed. Vite reported a bundle size warning.
- Playwright verified Vietnamese creation of a driver schedule and a manual booking, plus both headings in Japanese. The added warehouse assertions verify outbound and reversal rows after the confirmed shipment is undone.

## Phase 4.4 warehouse continuation

- Ruff, 37 Pytest cases and 25 JavaScript regression cases passed. The warehouse integration fixture covers a scoped hierarchy, rejection of an invalid parent, scoped stock, signed inventory movements, filtered CSV, reversal exclusion from ABC, and a configured storage recommendation.
- The PostgreSQL browser workflow checks a filtered warehouse movement report, CSV download and the ABC result of a reversed shipment. See the warehouse checkpoint for the screenshot path. The frontend build reports an existing bundle size warning.

