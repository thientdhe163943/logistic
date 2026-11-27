# Phase 4 checkpoint

The first Phase 4 change connects location picking with the existing shipment and receipt data. It keeps the prototype solver and the development PostgreSQL volume. This is a technical checkpoint and customer acceptance remains pending.

| Core gate | Status and evidence |
| --- | --- |
| Authentication, authorization, tenant isolation, audit and revisions | IMPLEMENTED_AND_TESTED for development sessions and scoped API operations. Production role policy and security review remain pending |
| Master CRUD | PARTIALLY_IMPLEMENTED. Generic tenant-scoped editor and audit work. Typed constraints and account administration remain incomplete |
| CSV/Excel import, owner mapping, address, units, deduplication and destination resolution | PARTIALLY_IMPLEMENTED. Synthetic CSV, TSV and XLSX cases pass. XLS and customer-file parity are pending |
| Assignment rules, solver, manual dispatch, drag-and-drop | PARTIALLY_IMPLEMENTED. Development solver and draft edits persist. Rules for trunk, vendor, long-distance and physical grouping remain open |
| Route ordering and maps | Route sequences exist in solver output. Manual ordering and maps are NOT_IMPLEMENTED |
| Inventory, allocation, inbound, daily totals, Otsuka PDF | PARTIALLY_IMPLEMENTED. Manual receipt ledger and read-only picking preview. Daily totals include receipts only. Otsuka PDF coverage is BLOCKED_BY_CUSTOMER_DECISION and real samples remain pending |
| Loading and picking lists | PARTIALLY_IMPLEMENTED. Bilingual receipt-derived picking preview on the loading tab and provisional browser print |
| Confirm, undo, actuals, freight, storage fees and billing | NOT_IMPLEMENTED as connected workflows. C09 and approved tariff rules affect implementation |
| PDF documents | PARTIALLY_IMPLEMENTED. Browser print exists and business template parity is BLOCKED_BY_REAL_DATA |
| Learning, advanced dispatch, booking, ABC and production validation | NOT_IMPLEMENTED. Learning has no eligible confirmed outcome dataset yet |

## Code and API

- `backend/app/dispatch.py` exposes product and lot fields internally and shares effective assignment resolution.
- `backend/app/warehouse.py` adds `GET /api/warehouse/picking-preview/{day}?revision=…`. It uses existing tables and the allocation rules in `backend/app/domain/allocation.py`.
- `frontend/src/dispatch-page.tsx` displays location, lot, quantity, pick mode and shortage warnings. `frontend/src/localization.ts` provides Vietnamese and Japanese labels.
- `backend/tests/test_logistics.py` verifies tenant isolation, revision handling, competition for one receipt and unchanged quantities. `frontend/tests/workflow.ts` verifies that the picking column appears.
- No dependency or migration was added for this checkpoint. Existing PostgreSQL schema head is `0005_stock_receipts`.

Pending next is an append-only outbound and reversal ledger, integrated with transactionally consistent confirmation and undo under C09. Confirmed records are a prerequisite for measuring Learning, ABC and freight/billing workflows.

See [startup and test commands](../development.md), [test results](../../TEST_REPORT.md), [customer decisions](../analysis/document_conflicts.md) and [UAT cases](../testing/UAT_TEST_CASES.md).
