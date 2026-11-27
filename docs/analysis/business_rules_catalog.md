# Business rules catalog

| Rule | Behavior | Evidence and limits |
| --- | --- | --- |
| BR-01 | Keep raw codes and original delivery names for traceability and documents. Use normalized values for lookup. | LLD §9.3 and §9.6.1, C05 for grouping |
| BR-02 | Apply owner mappings by 1-based position. Sanyo uses arrival date and Otsuka delivery date. Sanko and Ace use the selected date in the baseline. | LLD §9.6.1, customer requirements §6.1, date columns open |
| BR-03 | Ace requires column 1 equal to 売上. Otsuka requires transaction code 11 and a permitted warehouse value. Otsuka product/store codes use 8/7-digit padding and the EK016 format needs parity. | Customer requirements §6.1, Engine.parseOwner |
| BR-04 | Divide the product of mm dimensions by 27,800,000 by default with owner override. Divide saisu by 1.72 for kanzan. Preserve Sanyo import and raw weight handling. | Principles P03, LLD §9.2.1, C08 |
| BR-05 | Respect vehicle size, saisu and kg capacity, assignment pins, time windows and return bounds. Surface infeasible/unassigned work. | LLD §9.2, C01/C02/C06/C07 |
| BR-06 | Preserve distinct owner detail through loading, picking and documents. Require explicit compatibility for mixed loading. | Principles P06, LLD §9.3, C05 |
| BR-07 | Location stock and daily stock have distinct purposes. Location allocation prioritizes designated lot and applies pallet/remainder and FEFO/FIFO policies. | LLD §9.4 |
| BR-08 | Reconcile Otsuka PDF coverage before applying movements to avoid double deduction or receipt. | LLD §9.4.4, C04 |
| BR-09 | Exclude confirmed days from new imports. Prompt before adding records for an existing owner/day. Preserve audited shipments through confirm, undo and correction. | Requirements §6.1/6.3, C09/C13 |
| BR-10 | Use approved tariff, regional distance and vendor rules. Keep tariff versions and distinguish freight, handling, storage and adjustments. | LLD §9.5, C03/C10/C16 |
| BR-11 | Guard writes with tenant membership, role and current revision. Record actor, time, object and old/new values, with reason when required. | Principles P15, HLD §4, C14/C15 |
| BR-12 | Treat learning and ABC as proposals with review and keep restrictions enforced independently. | LLD §10.3, minutes §2(1)/(5), C12/C17 |
