# Implementation and verification status

This file records the initial discovery baseline. The current implementation and test evidence are tracked in [implementation status](../../IMPLEMENTATION_STATUS.md) and [verification report](../../TEST_REPORT.md).

| Deliverable | Current evidence |
| --- | --- |
| Analysis | Ten requested discovery documents, a proposed ADR and a canonical logical schema proposal. Traceability is at module level |
| Prototype | Fourteen extracted sections verified byte for byte. Every extracted JavaScript file passed Node syntax checks |
| Backend | Pure address lookup-key component and regression tests. No HTTP server or persistence integration |
| Address regression | Ten synthetic cases passed against explicit expected keys and the prototype |
| Production frontend, database and migrations | Awaiting technology and schema review |
| API | Operation boundary proposal in [API contract review](../api/operation-contract-review.md). HTTP contract awaits review |
| Prototype end-to-end regression | Pending legacy master seeds and Sanyo/Otsuka CSV files, plus a compatible browser harness |
| Business acceptance | TC-001–007 are pending. C04, C03 and C05 affect TC-002, TC-003 and TC-005 respectively |
| Performance | Pending an integrated solver and representative 1,000-line/150-stop fixture. No measured result for the 10-second target |
| Security, deployment, backup and user manual | Pending an integrated application, approved environments, identity model and operational requirements |

Run the focused suite from the repository root with Node.js available.

```sh
node --test backend/tests/address-key.test.mjs
```
