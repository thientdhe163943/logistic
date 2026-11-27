# Logistics implementation status

| Requirement | Status | Current scope |
| --- | --- | --- |
| SEC-01 | IN_PROGRESS | Password sign-in, server-side session expiry/revocation, membership and provisional admin/viewer checks. Account lifecycle, rate limiting and final role policy outstanding |
| TEN-01 | IN_PROGRESS | Tenant switch and server-side scoped reads/writes. Tenant administration and sharing outstanding |
| MAS-01 | IN_PROGRESS | Tenant-scoped catalog CRUD with deactivate, search, filter, paging, revision and audit. Product, store, vendor and tariff codes are scoped by owner. The catalog uses JSON attributes and typed schemas remain outstanding |
| IMP-01 | IN_PROGRESS | Development Food preview, commit, exact duplicate detection, explicit append and history for four owner mappings. Full customer-file parity and correction rules outstanding |
| IMP-02 | IN_PROGRESS | Saisu, kanzan and weight calculations for supported rows. C08 collisions return a pending warning |
| DST-01 | TESTED | Development import resolves owner-tagged store/product records and computes address key when municipality is available |
| DSP-01 | IN_PROGRESS | Development preview and saved drafts use manual/fixed priority, trunk/name/city/prefecture matching, owner-scoped vendor lookup, and estimated long-distance rules. External assignments stay out of the internal solver. Physical stop consolidation and operational acceptance remain pending |
| DSP-02 | IN_PROGRESS | Drag-and-drop/manual assignment and manual unassignment persist and take precedence over automatic proposals. Reordering and live recalculation remain incomplete |
| UI-01 | IN_PROGRESS | Eight bilingual, API-connected tabs. Billing is a freight estimate and formal documents remain pending |
| OPS-01 | IN_PROGRESS | Health, logging, migrations, Docker configuration and tests. No dispatch performance measurement |
| DST-02, PDF-01, FLT-01, ABC-01 | PENDING_CUSTOMER_CONFIRMATION | See conflict register |
| ACT-01 | IN_PROGRESS | Development confirm, undo, actual history and stock movements wired to the UI; production awaits C09 approval |
| FRT-01, BIL-01 | IN_PROGRESS | Configured owner freight estimates, draft storage/handling/tax totals and provisional billing print. Customer tariff verification, C03/C16, historical storage inputs and formal invoices remain open |
| WHS-01, REP-01 | IN_PROGRESS | Loading includes receipt-derived picks and a server-generated provisional Japanese PDF catalog. Customer layout and inventory PDF reconciliation remain outstanding |
| WHS-02 | IN_PROGRESS | Development receipts, actual allocations, outbound and reversal movements feed lot availability and daily balances. Bulk receiving and independent allocation reservation remain outstanding |
| MAP-01 | IN_PROGRESS | Straight-line diagram uses saved or previewed solver coordinates and sequence, with depot, vehicle filter and destination detail. KML, district fallbacks, regional filtering and road routing are pending |
| AI-01 | IN_PROGRESS | Development driver, co-route and adjacent-sequence suggestions with evidence and audited review. Driver/region and final-stop observations are visible. Solver integration remains pending |
| WIN-01, DMG-01 | NOT_STARTED | No operational implementation for these modules |

See [verification](TEST_REPORT.md), [blockers](BLOCKERS.md) and [startup](docs/development.md).
# Phase 4.2A checkpoint

Development Food administrators can compare baseline and Learning-assisted dispatch for a saved draft revision. The comparison reports input, solver and preference fingerprints, route order changes, estimated distance and evidence. The assisted solver preserves vehicle assignment and revalidates route feasibility after an adjacent swap. Database schema remains at `0006_shipment_events`. Regular-first, spot, and home-bound strategies remain pending.

## Phase 4.2C and 4.2D checkpoint

Shadow supports regular-first consolidation, home-bound, regional and combined strategies. Vehicle classification uses existing master attributes, and unclassified vehicles remain visible as a distinct group. Candidates use the prototype route evaluator. Comparison reports assignments, route order, utilization inputs, distances and per-strategy solver timing. Learning now evaluates within-route relocation and shows a decision breakdown. The production baseline and PostgreSQL schema are unchanged. Phase 4.2 technical acceptance remains open.

## Phase 4.3 and initial Phase 4.4

Driver schedules and manual delivery bookings use revisioned PostgreSQL records and tenant-scoped audit history. The UI offers date-range tables in Vietnamese and Japanese. Receipt-level history exposes existing shipment and reversal ledger entries without adjusting stock. Migration `0007_operations_entries` is additive.

## Phase 4.4 warehouse continuation

Warehouse groups and parent links reuse the revisioned master catalog. Warehouse tree selection scopes on-hand receipts. The movement report combines receipt, outbound and reversal records and supports filtered CSV. Development ABC ranks distinct outbound shipment lines by owner and optional warehouse, excluding reversed confirmations. Configured storage recommendations provide a read-only lot-level preview. No database migration was needed.

