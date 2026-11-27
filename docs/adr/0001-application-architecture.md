# ADR 0001 Proposed application architecture

**Status** Proposed for review. Sources are HLD §§1–8, Principles §§4–7 and LLD §§4, 9.7 and 10.4.

Use separate web presentation and API deployments with a modular monolith API and relational persistence. Organize the API into application use cases and pure domain rules. Keep authorization, audit and transaction orchestration in application services. Isolate repositories and external file, geocoding, route and PDF providers behind infrastructure interfaces. Preserve the custom JavaScript solver behind a deterministic interface with versioned configuration.

| Choice | Proposal and evaluation |
| --- | --- |
| Presentation | React/TypeScript/Vite is a candidate for dense grids and drag/reorder state. Use existing Japanese tokens. Compare grid keyboard support, iPad interaction and licensing before choosing dependencies |
| API | Node/TypeScript can run solver parity fixtures directly with minimal port friction. FastAPI is an alternative if the support team prefers Python and agrees on solver execution and decimal parity |
| Persistence | PostgreSQL is the leading candidate for transactional updates, scoped keys and revision checks. Confirm deployment support and schema C15 first |
| Infrastructure | Docker/Compose can reproduce local services. Production topology, backup schedule, restore targets and provider await review |

Design tenant checks at each use case. Include tenant in foreign-key relationships for tenant-owned rows. Use revisions for editing operations and an atomic unit of work for confirmation/undo. Confirm the API contract before fixing HTTP paths or schemas.
