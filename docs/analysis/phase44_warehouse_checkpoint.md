# Phase 4.4 warehouse checkpoint

The existing warehouse and rack-location master records now support a typed hierarchy through the warehouse-group kind. Stock can be inspected by warehouse, group or individual location. The movement report combines receipt, outbound and reversal data and can export its filtered result to CSV. Development ABC uses distinct outbound lines. The development storage preview requires a configured location match and reads current lot balances.

The warehouse screen adds reusable tree, report, ABC and recommendation views in Vietnamese and Japanese. The existing browser workflow stores the warehouse navigation screenshot under `frontend/test-results/browser-smoke/phase3-locations.png`. The schema remains at `0007_operations_entries`.

The next warehouse increment is a read-only reconciliation report that surfaces signed-ledger discrepancies, followed by audited review and saved ABC results. Inventory imports and the Otsuka PDF flow require approved sample mappings. Damage, insurance, small-lot delivery, shipment change tracking and advanced multi-tenant work remain open. Phase 4.7 remains pending. Solver, loading, performance and Learning work remain deferred.
