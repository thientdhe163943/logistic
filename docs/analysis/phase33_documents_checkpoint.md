# Phase 3.3C documents checkpoint

The loading screen opens a Japanese document selector with data preview, owner and vehicle filters, and PDF download. The tenant-scoped catalog includes forklift, manufacturer, vehicle dispatch, loading, trunk, headquarters shared-delivery, unassigned, vehicle summary, warehouse picking, and provisional Otsuka ledger-balance templates. Monthly billing retains its separate browser print workflow.

Dispatch templates read the current draft or the immutable confirmation snapshot. The API can select an explicit confirmation ID and marks reversed history. IDs from another tenant or delivery date are rejected. New confirmations snapshot vehicle ID and available route order and arrival. Older confirmations retain their original fields. Warehouse templates require an administrator. The Otsuka template shows receipt-ledger balances as of the selected date and carries a label indicating that inventory PDFs have yet to be reconciled.

The templates are provisional. The renderer paginates records and repeats table headings. The forklift form can span pages. The current CID font depends on viewer support and is not embedded. The final customer layouts, capacity fields, pallet and loose split presentation, signatures, and field parity remain to be validated. The prototype headquarters classification uses names containing 本社 or 共配.

No migration was added. Python adds ReportLab. See [local setup and tests](../development.md), [API operations](../api/operation-contract-review.md) and [test evidence](../../TEST_REPORT.md). Next work includes generic inbound Excel, Otsuka CSV/PDF ingestion and coverage policy, versioned financial inputs, history for learning, full integrated E2E and dispatch benchmark.
