# Blockers and pending decisions

Route preferences remain development review only. Historical snapshots without contiguous sequences are excluded from route statistics. Customer thresholds and policy for applying preferences, fleet optimization and solver adoption remain open.

Learning review is development-only. Customer data and policy are needed to validate driver identity, evidence thresholds, regional and sequence coverage, and whether a reviewed recommendation may ever influence the solver.

| Type | Item | Affected scope |
| --- | --- | --- |
| B | C01–C17 in [conflict register](docs/analysis/document_conflicts.md) | Production solver, stop grouping, confirmation, rates, roles and related extensions |
| B | Identity lifecycle and final permission matrix | Production login rollout and tenant/account administration |
| C | Four owner sample sets, legacy seeds and expected totals | Parser and dispatch parity, including EK016 variants |
| C | Approved tariff and PDF originals | Billing, warehouse reconciliation and print parity |
| C | Routing data, booking contract and map fixtures | Map and ETA validation |

Development Food ingestion and draft edits are explicitly gated by APP_ENV. Development vehicles and users are synthetic. See [detailed questions](docs/analysis/open_questions.md).

Phase 3 production gates also cover automatic dispatch and manual receiving. Store/vendor/trunk and long-distance rules, physical stop consolidation and special vehicle rules need further integration and acceptance. Approved Otsuka PDF and tariff examples remain necessary for customer parity.

Phase 3.3 implements outgoing and reversal totals in the development ledger. Production confirmation and reversal conditions still await C09 approval. Monthly freight estimates do not settle invoices. C03/C16, storage fees, Ace/Otsuka/vendor prices and official PDF examples remain open.
# Phase 4.2 remaining validation

Production eligibility requires approval of historical evidence thresholds, fleet and hiring policy, and home-bound trade-offs. Customer vehicle classification, cost data and representative dispatch acceptance inputs are pending. Synthetic fixtures can support development of the remaining strategies. Existing inventory imports, Otsuka reconciliation, required documents, C03, C04, C05, C09, C16 and core business E2E remain open.

## Phase 4.2D validation

The 1,000-line PostgreSQL HTTP benchmark reached the existing solver subprocess timeout and returned 503 in 8,079 ms. Keep the acceptance gate open until the target workload completes. Full Learning Playwright coverage, authoritative roster availability, production cost inputs and policy approval remain open.

## Phase 4 business inputs

Booking import and external synchronization await an approved sample mapping, destination matching policy and external contract. Customer driver policies, actual-work data, warehouse reconciliation samples and shared-resource authorization remain open. Advanced dispatch, advanced loading, the solver timeout, the 1,000-line benchmark and full Learning E2E are deferred by request.

## Phase 4.4 policy and data

Customer layout, approved unit conversions, ABC thresholds, storage compatibility and Otsuka PDF examples remain pending. The warehouse preview requires explicitly configured locations and policy. Inventory reconciliation warnings, ABC snapshots and recommendation review are still open. Phase 4.5 and 4.6 have not reached a delivery checkpoint.

