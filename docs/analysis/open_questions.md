# Open questions and missing evidence

| Decision or data | Required answer or artifact | Affected module |
| --- | --- | --- |
| Business division | Food/Pharma scope, tenant membership and permitted owner, hygiene and temperature combinations | Tenancy and loading |
| Fleet | Regular/spot/linker cost, region, depot and capacity, including head-office shared vehicle specification | Dispatch |
| Driver hours | Driver-specific start, breaks, working and return bounds | Routing |
| Booking | External format, approved override and recalculation flow | Booking |
| Stops | Permitted mixing exceptions, floor and extra service duration | Delivery and documents |
| Warehouse layout | Position format, floor/row/tier/bay, storage mode and capacity, Otsuka Chubu LC 1F scope | Inventory |
| ABC | Frequency/quantity metric, period, distance class and movement limits | ABC |
| Damage | Required fields, deduction workflow and insurance/settlement rules | Inventory and billing |
| Billing | Approved rate workbook, category grouping and proration, OS-1/Mikawa/Terumo keys, small-lot criteria and payer, carrier payment and closing rules | Freight and billing |
| Corrections | Full snapshot versus delta, order/slip identifiers, cancellation marker and reversal policy | Import and actuals |
| Sanko and Ace | Delivery-date column if present | Import |
| GIS | Approved JIS/distances, KML and representative coordinates | Routing and tariff |
| Validation files | Four owners’ sanitized inputs, legacy `seed/docs` masters, Sanyo/Otsuka CSVs, inbound sheets, Otsuka PDF and expected output specimens | Parity, PDF and acceptance |
| Security and operations | Identity/session method, tenant permissions, environment, SLA, RPO/RTO and retention | Foundation and production readiness |

The [conflict register](document_conflicts.md) tracks the decisions that change behavior. LLD §9.9 and the meeting minutes §3 identify customer follow-ups.
