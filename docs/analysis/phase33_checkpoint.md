# Phase 3.3 checkpoint

The lifecycle runs under `DEVELOPMENT_BASELINE — PENDING_BUSINESS_APPROVAL` for development Food administrators.

| Area | Implementation |
| --- | --- |
| Confirmation | Locks the tenant, verifies draft revision, snapshots the shipment actual and picks, posts negative inventory movements, updates the draft and audits in one transaction |
| Reversal | Posts unique positive movements against the original movements, preserves actual history and reopens the draft. Reversal uses the original shipment business day for daily stock and retains its own event timestamp |
| Duplicate handling | Retrying the same operation and source revision returns the original event. A different operation must use the current revision |
| Confirmed protection | Import, saved or previewed solver runs and manual moves reject a confirmed date. Loading reads the saved allocation snapshot |
| Inventory | Availability derives from receipts plus net movements. The daily view displays opening, receipts, outbound, reversals and closing for inventory-tracked products |
| Pricing | Configured Sanko regional case rates and Sanyo kanzan rates produce decimal estimates at confirmation, with tariff ID and revision. Untariffed and unsupported lines retain null amounts. The monthly preview excludes reversed confirmations and counts unpriced lines |

Development policy blocks unassigned lines, invalid stock, insufficient stock and infeasible saved routes. A replacement lot requires explicit acknowledgment. Manually assigned plans are supported in development. No invoice issuing or finalized fee rules are enabled. The general ledger excludes Sanyo location inventory. Inventory balances and pricing have not been validated against customer files.

Migration `0006_shipment_events` preserves the existing receipt schema and adds an append-only event/movement ledger and draft confirmation status. Files include `app/shipments.py`, `app/domain/freight.py`, `app/db.py`, `app/warehouse.py`, dispatch/import guards, and the bilingual actuals, dispatch, billing and warehouse screens. See [the API contract](../api/operation-contract-review.md) and [local startup and tests](../development.md).

Remaining acceptance work includes allocation version/reservation policy, production C09 approval, financial policies C03/C16 and storage fees, Ace/Otsuka and vendor pricing, formal PDF outputs, remaining inbound import, real-data verification and full end-to-end dispatch benchmarks.
