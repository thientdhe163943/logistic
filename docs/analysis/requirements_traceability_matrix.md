# Requirements traceability matrix

Sources use LLD section numbers unless indicated. Test IDs beginning with AT are proposed acceptance cases. This is a module-level matrix and still requires decomposition to field- and operation-level coverage.

The operations implemented in the development stack are indexed below. See [current delivery status](../../IMPLEMENTATION_STATUS.md) for the latest statuses.

| Requirement | Operation | Fields and constraints | Verification |
| --- | --- | --- | --- |
| SEC-01 | Session create/read/delete | Bounded username and password, server-side token hash and expiry, HttpOnly cookie | `test_session_and_tenant` |
| TEN-01 | Tenant context | `X-Tenant` must match live membership of the authenticated account | `test_session_and_tenant` |
| MAS-01 | Master list, create and replace | Kind allowlist, tenant, code, name, JSON attributes, active state and revision | `test_master_revision_and_isolation` |
| IMP-01 | Preview and commit | File, optional owner, selected Tokyo day and explicit append approval. Fingerprint and normalized source-row checks reject repeated values | `test_owner_column_mapping`, `test_import_preview_commit_repeat_and_address` |
| IMP-02 | Derive load and weight | Imported dimensions, product dimensions and units, configured conversion and C08 warning | `test_unit_calculation_and_unapproved_precedence` |
| DST-01 | Resolve master references | Owner-tagged product/store codes, raw address and municipality-derived lookup key | `test_import_preview_commit_repeat_and_address` |
| DSP-02 | Update draft | Tenant, day, shipment key, active vehicle ID or null, revision and audit before/after | `test_import_preview_commit_repeat_and_address` |
| WHS-01/02 | Loading picking preview | Tenant, day and draft revision scope assigned items, receipt lots and configured positions. Assigned lines share remaining preview quantities | `GET /api/warehouse/picking-preview/{day}`, StockReceipt, BR-07, UAT-ALLOC-01–03 |
| ACT-01/WHS-02 | Confirm and undo shipment | Lock tenant, check revision, snapshot actuals and picks, post signed receipt movements and revert via append-only events | ShipmentEvent, StockMovement, BR-09/11 and C09. Backend lifecycle integration and Chrome lifecycle smoke |
| FRT-01/BIL-01 | Development freight and monthly preview | Owner-scoped tariff ID/revision and decimal line estimate with missing tariff status. Monthly aggregation excludes reversed actuals | Active ShipmentEvent snapshots, BR-10, `test_freight.py` and lifecycle integration |
| AI-01 | Development preferred driver and human review | Owner, store code, driver and confirmation IDs form evidence. Decision and reviewer are persisted for that exact evidence set | ShipmentEvent, Audit, BR-12, LLD §10.3 and `test_learning_review_is_scoped_and_reversed_evidence_expires` |
| AI-01 | Route-pair and directed-sequence evidence | Active confirmation and vehicle with contiguous positions. Grouping keys preserve owner/store identity. Reversed evidence is excluded | `GET /api/learning`, ShipmentEvent, BR-12 and `test_route_learning.py` |
| DSP-01/MAP-01 | Solve and display external assignments and estimated routes | Owner-scoped vendor code, trunk master priority, store coordinates and depot/radius configuration | `POST /api/dispatch/{day}/solve`, DispatchDraft.solver_result, LLD §9.2, `test_routing.py` and solver API integration |

| ID | Source | Business rule | Input → output and validation | Dependencies or open issues | Delivery status | Acceptance and test |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-01 | §9.1.2, §10.4.1, C14 | Enforce server permissions | Credentials/session → scoped actor, reject expired and unauthorized requests | Role matrix and identity strategy | Pending | AT-01 denied access, expiry and logout |
| TEN-01 | §9.1.5, §10.1.2 | Scope owner data by membership and check compatibility before sharing fleet | Actor + tenant → authorized scope, reject unowned resources | Membership and load rules | Pending | AT-02 tenant isolation and shared resource |
| MAS-01 | §9.7.2–3, §10.4.2 | Validate references and preserve codes | Master edits → versioned master, reject invalid links or conflicting edits | C15, actual tariff, JIS and fleet files | Pending | AT-03 audit and tenant-scoped uniqueness |
| IMP-01 | §9.6.1, §10.2.1 | Apply 1-based mapping, filters and date locks | File + owner → validated preview then committed batch, surface duplicates | Approved fixture set and correction rules | Pending | AT-04 each owner, format, encoding and locked day |
| IMP-02 | §9.2.1, §10.2.1 | Preserve volume and weight precedence | Raw row + owner/product → saisu, kanzan, kg with source | C08 | Pending | AT-05 explicit, derived and fallback |
| DST-01 | §9.3.1–3, prototype engine | Keep originals and normalize lookup separately | Original address + municipality → lookup key or empty key | Caller supplies municipality | Domain component only | AT-06 NFKC and baseline parity |
| DST-02 | §9.3.3–6 | Preserve owner detail across any permitted pooling | Delivery lines → stops and separate print details, reject incompatible loads | C05, floor and owner compatibility | Pending | TC-005 and AT-07 different names at same address |
| DSP-01 | §9.2.2–8, §10.2.2 | Keep pinned moves, evaluate vehicle fit and windows | Stops + fleet → assigned routes and reasons for unassigned stops | C01/C02/C06/C07 | Pending | TC-004, AT-08 exact detour boundary and pin |
| DSP-02 | §9.2.8–13, §10.4.3 | Guard locked day and retain manual changes | Edit + plan revision → updated assignment, reject stale revision | C06/C14 | Pending | AT-09 drag, warning, lock and concurrent edit |
| MAP-01 | §9.3.1–2, HLD §5.2 | Surface missing coordinates | Stops + pins → map and unresolved locations | Map and geocoder contract | Pending | AT-10 ambiguous and missing pins |
| WIN-01 | §9.2.5/13, minutes §2(1) | Re-evaluate after approved override | Master window + override or booking → route warnings and order | Booking format and driver hours | Partial, manual booking warnings and revision history | AT-11 solver integration deferred |
| WHS-01 | §9.4.3, §9.6.2 | Preserve owner split and picking data | Assigned loads + allocations → picking lists | C05/C11 | Pending | AT-12 lot and original names appear on paper |
| WHS-02 | §9.4.1–5, §10.2.4 | Designated lot and FEFO/FIFO, separate daily and location stock | Inbound + stock + demand → allocation and movement, report shortages | C11, warehouse layout | Pending | TC-001 and AT-13 duplicate inbound |
| PDF-01 | §9.4.4, §10.2.4 | Prevent double application against reported stock | PDF + movements → reconciled quantities, validate coverage | C04 and sample PDFs | Pending | TC-002 and AT-14 same-day inbound |
| ACT-01 | §9.6.3, §10.4.4 | Coordinate actual, stock, plan and reversal | Day + revision → actuals and movements or consistent failure | C09/C13 | Pending | AT-15 confirm, retry, failure and undo |
| FRT-01 | §9.5.1–5, §10.2.3 | Use owner tariffs and approved grouping | Weight, region, owner and vendor → JPY calc or missing-rate error | C03/C10/C16 | Pending | TC-003 and AT-16 mixed vendor flags, 12t/13t/24t |
| BIL-01 | §9.5.6, §10.4.4 | Aggregate approved freight, storage and handling | Month + actuals + stock → statement with audited adjustment | Rate and closing policies | Pending | AT-17 period boundary and adjustment |
| AI-01 | §10.3.1, minutes §2(1) | Log changes with reason, respect hard constraints | Approved history + preferences → reviewable proposal | Learning thresholds and approval | Partial, revision-bound sequence shadow in development | API revision/evidence tests and JavaScript constraint regressions. Full E2E pending. |
| FLT-01 | §9.2.9, §10.3.2 | Apply approved relative fleet priority | Eligible vehicles + stops → regular/spot assignment | C12 | Partial, shadow-only spot consolidation | Controlled capacity, availability and manual protection fixtures |
| ABC-01 | §9.4.6, §10.3.3 | Recommend valid locations | Active outbound ledger and explicit capacity → development placement preview | C17 and C11 | Partial, outbound-frequency ranking and configured previews | AT-19 production policy and recommendation review pending |
| DMG-01 | §9.4.7, minutes §2(5) | Audit transaction and reason | Damage report + lot → stock adjustment and case record | Insurance and billing policy | Pending | AT-20 trace lot and recover on failure |
| REP-01 | §9.6.2, master brief §25 | Preserve Japanese text and page grouping | Operations snapshot → print/PDF/CSV | Approved specimens and fonts | Pending | AT-21 Japanese characters and PDF pagination |
| UI-01 | §9.1.4, master brief §26 | Eight Japanese tabs, contextual date/month, tenant and account | Authorized user context → operational view and clear feedback | Role matrix | Pending | AT-22 responsive functional flows |
| OPS-01 | §9.8, master brief §§29–30 | Reject lost updates, back up daily, track audit and performance | Concurrent edits, backup and 1,000-line fixture → conflict, restore and timing | RPO/RTO and representative fixtures | Pending | AT-23 restore and 150-stop solve within 10 seconds |
