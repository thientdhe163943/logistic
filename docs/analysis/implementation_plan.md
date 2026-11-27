# Implementation plan

| Stage | Deliverable and verification |
| --- | --- |
| Discovery | Validate source inventory, complete field-level traceability, confirm C01–C17 and gather sanitized acceptance files |
| Foundation | Review ADR and schema proposal, then wire identity, membership, versioned relational persistence and Japanese shell |
| Import | Validate all four formats/owners, encodings and baseline outputs before enabling committed import |
| Dispatch | Port custom solver from extracted source, compare behavior against approved fixtures, then wire manual operations and maps |
| Warehouse | Add stock and inbound, allocation and Otsuka reconciliation, then compare picking and stock reports |
| Actuals and billing | Exercise transaction rollback and idempotent undo, then reconcile owner rates and month totals against approved samples |
| Reports | Verify PDF content, fonts and pagination across target browsers |
| Extensions | Activate approved booking, learning, ABC, small-lot, damage and correction rules individually |
| Production readiness | Run TC-001–007, browser E2E, 1,000-line/150-stop benchmark, security review, backup/restore and UAT |

Current implementation covers the isolated destination lookup-key component and its focused tests. It is eligible independently of the unresolved physical stop policy. No integrated production feature has reached the brief’s definition of done.

Review the [architecture proposal](../adr/0001-application-architecture.md) and [canonical schema proposal](canonical_schema_proposal.md) before selecting the production stack or creating migrations.
