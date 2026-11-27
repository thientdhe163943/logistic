# Feature inventory

Status describes the source baseline and scope. Production implementation is tracked in the matrix.

| ID | Module | Features | Source status |
| --- | --- | --- | --- |
| SEC-01 | Authentication | Session lifecycle, account management, server authorization and tenant membership | CONFLICT C14 |
| TEN-01 | Tenancy | Food and Pharma switch, scoped owners, optional shared fleet | NEW_REQUIREMENT |
| MAS-01 | Master data | Owner, product, destination, vehicle, vehicle type, driver, vendor, trunk, region, JIS, tariff, location, pins and system parameters | PARTIALLY_IMPLEMENTED |
| IMP-01 | Import | Owner detection, 1-based mappings, CSV/TSV/XLSX/XLS, row filters, preview and confirmation | PARTIALLY_IMPLEMENTED |
| IMP-02 | Units | Saisu, kanzan, weight fallback and owner coefficients | CONFLICT C08 |
| DST-01 | Destinations | Normalize address for lookup, preserve original labels, pin matching | IMPLEMENTED |
| DST-02 | Consolidation | Physical stops, nayose, owner-separated details, permitted mixed loading and floor/service time | CONFLICT C05 |
| DSP-01 | Automatic dispatch | Classification, pinned assignments, capacity, route evaluation, insertion and improvement | CONFLICT C01/C02/C06/C07 |
| DSP-02 | Manual dispatch | Drag, lock, unassign, order, recalculate and audit | PARTIALLY_IMPLEMENTED |
| MAP-01 | Map | Plot destinations and routes, missing-coordinate feedback and geocoding adapter | PARTIALLY_IMPLEMENTED |
| WIN-01 | Delivery windows | Master/time override, new sequence evaluation and external booking | PARTIALLY_IMPLEMENTED |
| WHS-01 | Picking | Loading detail and lists by vehicle, owner and location | IMPLEMENTED |
| WHS-02 | Stock | Location and daily stock, warehouse master, inbound, lot allocations and movements | CONFLICT C11 |
| PDF-01 | Otsuka PDF | Stock report parse, covered transactions, reapplication and post-shipment report | CONFLICT C04 |
| ACT-01 | Actuals | Confirm, undo, actual CSV, line history, correction and cancellation | CONFLICT C09/C13 |
| FRT-01 | Freight | Owner tariff, distance zones, vendor grouping, small-lot and payer policy | CONFLICT C03/C10/C16 |
| BIL-01 | Billing | Storage, handling, monthly aggregation and adjustments | PARTIALLY_IMPLEMENTED |
| AI-01 | Learning | Manual-change history, driver and stop pair statistics, home-bound suggestions | NEW_REQUIREMENT |
| FLT-01 | Fleet optimization | Regular priority, minimum spot/linker use and vehicle-region policy | CONFLICT C12 |
| ABC-01 | ABC | Rank products and recommend shelving and pallet consolidation | CONFLICT C17 |
| DMG-01 | Damage | Reason, traceability, stock deduction and insurance workflow | PENDING_CONFIRMATION |
| REP-01 | Reports | Japanese dispatch sheets, driver checks, picking, inventory, CSV and billing outputs | PARTIALLY_IMPLEMENTED |
| UI-01 | UI | Eight business tabs, dense tables, accessible feedback, Chrome/Edge/iPad | CONFIRMED |
| OPS-01 | Operations | Concurrency, audit, backup and restore, benchmark and UAT | PENDING_CONFIRMATION |
