# Phase 4 driver learning checkpoint

The current Phase 3.3 state includes confirmation, reversal, actuals, stock movements, freight previews and provisional logistics documents. Earlier Phase 4 notes describe an older state. The remaining Phase 3 work, including file-based receiving, Otsuka PDF reconciliation, final customer document parity, and integrated benchmarking, stays open.

In Development Food, administrators can open **Học điều xe / AI配車学習** on dispatch. The panel shows recent manual audit entries and evidence for preferred-driver suggestions. It records accept/reject, reviewer and reason. It does not alter master data or solver behavior.

## Evidence and persistence

The development model uses the latest 100 non-reversed confirmations ordered by shipment business day. It groups by owner, store code and recorded driver label, counting each confirmation once for that driver at that store. Missing driver, vehicle ID or store data is excluded. A suggestion needs at least two confirmations and a unique leading driver. These thresholds are development decisions. Evidence changes create a new suggestion identity. Reversed confirmations no longer contribute to active suggestions. Prior decisions remain in the audit ledger.

New saved solver runs record the full result and revision in audit, and manual moves record before/after vehicle IDs and the resulting revision. Older audit entries remain readable and lack fields that were never captured.

## Technical changes

- `backend/app/learning.py` adds `GET /api/learning` and `POST /api/learning/recommendations/{id}/review`.
- `backend/app/dispatch.py` enriches new audit entries. `backend/app/main.py` registers the routes.
- `frontend/src/learning-panel.tsx` adds the bilingual review panel through dispatch.
- No dependency or migration was added. The API uses existing PostgreSQL shipment events and audit rows at migration `0006_shipment_events`.

The next learning task is route and destination-pair statistics using preserved solver outputs and confirmed snapshots. Historical driver identities, regional and sequence data coverage, customer review thresholds and production usage policy still need validation. Advanced optimization, scheduling, booking, warehouse recommendations, extensions and full validation remain outside this checkpoint. See [startup and test commands](../development.md) and [test evidence](../../TEST_REPORT.md).
