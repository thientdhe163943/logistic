# Phase 3 continuation report

The development dispatch workflow now classifies trunk, vendor and long-distance assignments before submitting eligible internal stops to the prototype solver. Manual and fixed assignments retain priority. The draft displays external routes separately and the solver result carries their source. The local route diagram uses available store master coordinates and solver order.

| Change | Evidence |
| --- | --- |
| Rule priority and owner scope | `backend/app/domain/routing.py` evaluates name, city and prefecture, with later-created matching rules winning at equal priority. Vendor matching uses exact normalized codes or unique owner-scoped numeric suffixes |
| External assignments | `backend/app/automatic_dispatch.py` classifies rows and keeps external targets outside the internal solver. `backend/app/dispatch.py` returns persisted assignments from the existing draft JSON, with manual overrides taking precedence |
| Dispatch screen | `frontend/src/dispatch-page.tsx`, `dispatch-map.tsx`, `localization.ts` and `styles.css` show external targets and a straight-line development route diagram |
| Tests | `backend/tests/test_routing.py` and `test_logistics.py` exercise priority, vendor scope, distance, fixed/manual assignments and persistence. The live map preview ran against PostgreSQL |

No migrations or dependencies were added. Docker Compose re-used the existing PostgreSQL volume at `0005_stock_receipts`. The app is available on [local port 5173](http://127.0.0.1:5173). FastAPI serves Swagger at `http://api:8000/docs` inside the Compose network.

The development bridge assumes a matched trunk, vendor or long-distance target is dispatched outside the internal solver even if its label resembles a vehicle or driver name. Real master data and owner-specific dispatch validation are pending. The diagram has no road-network, KML or district geodata. Physical stop consolidation and time-window policy remain open under C05. The next core work is stock movement and transactional shipment confirmation/reversal under C09. Actuals, freight, billing, formal PDF templates, learning history, full E2E and the integrated benchmark remain incomplete.

See [startup and test commands](../development.md), [test report](../../TEST_REPORT.md), and [conflict register](document_conflicts.md).
