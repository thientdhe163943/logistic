# Canonical schema proposal

Status is proposed. C15 review precedes physical types and migrations.

| Area | Proposed records and invariants |
| --- | --- |
| Security | Tenant, User, UserTenant, Role, Permission. Enforce active membership and capability before data access. Preserve globally unique account references and unique membership pairs |
| Master | Owner, Product, Store, Vendor, Driver, Vehicle, VehicleType, TrunkRule, District, MapPin, Tariff, Location and LoadingCompatibilityRule. Scope tenant-owned keys, keep business codes as strings, retain shared fleet/district identities behind authorization |
| Dispatch | ImportBatch and raw rows reference tenant and file fingerprint. ShipmentLine retains original identifiers. DayPlan has tenant/operational-date uniqueness and a revision. Assignment, Route, RouteStop, RouteOrder and WindowOverride reference same-scope plan and immutable revision or audit |
| Inventory | StockLot, InventoryReport, Allocation, StockMovement, DailyStock and Inbound. Keep lot, position, owner and event identity and avoid replay through unique operation keys. Use an append-only movement record and reversal references |
| Actual and billing | ShipmentActual cites confirmation revision, Billing cites owner/month, BillingAdjustment stores actor and reason, FreightCalculation retains input snapshot, tariff version and amount breakdown |
| Extensions | ManualDispatchLog preserves before/after and reason. LearningRecommendation, ShipmentChange, Damage, SmallLotRate, Booking and FareGroup require approved semantics |

Propose exact decimal quantities for measured units, whole-JPY settlement values after approved rounding, and explicit nullable fields for absent source values. Review precision against source maxima and currency calculations. Keep Tokyo business dates as dates and timestamp audit events as instants. Review indexes for tenant/date, owner/code and lot/location. Confirm actuals, stock mutations and status atomically after revision validation. Approve deduplication identity and retry scope before writing a migration.
