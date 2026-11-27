# Implementation tasks

## Phase 4 continuation

- [x] Add persisted driver availability, daily schedule and break summaries with revision and conflict checks.
- [x] Add manual delivery booking, cancellation, shipment reference validation, overlap warnings and audit history.
- [x] Expose receipt-level warehouse movement history using the shipment ledger.
- [ ] Confirm booking file specifications, external data contract and authorization before enabling those entry points.
- [x] Add warehouse hierarchy, movement filters/CSV, outbound-frequency ABC and development storage previews.
- [ ] Add warehouse reconciliation warnings, saved ABC analysis and audited recommendation review.
- [ ] Complete inventory imports and Otsuka PDF reconciliation with approved formats and representative samples.
- [ ] Implement Phase 4.5 damage, insurance, small lots and shipment change review.
- [ ] Implement Phase 4.6 shared resource and compatibility policy, then prepare Phase 4.7.

Deferred by request: advanced dispatch, loading and allocation, the solver timeout, the 1,000-line benchmark, and full Learning E2E.

- [x] Build FastAPI and React entry points, migrations, development seed and eight navigation routes.
- [x] Add scoped master editing, audit and optimistic locking.
- [x] Wire development shipment preview, commit and draft vehicle assignment with real persistence.
- [x] Verify the browser workflow against PostgreSQL on the development Compose stack.
- [x] Connect the prototype solver to development dispatch with preview, save, revision checks and reload.
- [x] Save manual warehouse receipts and show receipt totals per day in development.
- [x] Apply development trunk/vendor/long-distance rules and render a master-coordinate route diagram.
- [ ] Complete physical stop grouping, window consolidation, manual sequencing and geographic source fallback.
- [x] Connect read-only allocation preview to warehouse receipts and loading details.
- [x] Implement outbound and reversal ledger under the development C09 policy.
- [x] Capture configured Sanko/Sanyo freight estimates and aggregate active actuals by owner and month.
- [x] Add Ace/Otsuka development freight policies, storage and handling estimates, and provisional billing print.
- [x] Connect provisional Japanese logistics documents to the draft, confirmation and stock ledger APIs.
- [x] Add development driver-frequency recommendations and audited review.
- [x] Add co-route pairs, directed adjacent sequences, driver/region and final-stop statistics from active confirmed routes.
- [x] Implement a revision-bound development shadow comparison for approved adjacent sequences.
- [x] Evaluate spot-to-regular consolidation, home-bound reordering, and regional reordering in development shadow mode.
- [ ] Extend fleet search to initial availability-aware allocation, alternative multi-route search and configured costing.
- [ ] Diagnose the 1,000-line integrated solver timeout and rerun all strategy measurements at target scale.
- [ ] Verify comparison UI end to end with confirmed history, accepted evidence and an applied preference.
- [ ] Validate and complete the individual customer document layouts and warehouse import/coverage workflows.
- [ ] Validate lifecycle and financial policies with customer data, add versioned monthly inputs, and complete invoices and document templates.
- [x] Port destination lookup normalization to the Python import pipeline.
- [ ] Add account and tenant administration and typed master screens.
- [ ] Verify all four owner mappings, EK016, XLS and deduplication against approved representative files.
- [ ] Wire a solver candidate workflow with hard constraint validation, drag-and-drop, sequencing and map.
- [ ] Implement inventory, confirmation/reversal, actuals, billing, PDF and approved extensions.
- [x] Measure the isolated prototype on a synthetic 1,000-line/150-destination fixture.
- [ ] Benchmark integrated dispatch against the acceptance fixture.
