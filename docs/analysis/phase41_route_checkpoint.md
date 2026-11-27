# Phase 4.1 route learning checkpoint

The dispatch learning panel now displays co-route pairs, directed adjacent stops, driver by region, and final stops. Pair and adjacent-sequence proposals reuse the existing accept/reject endpoint. The service omits reversed confirmations, external shipments, and vehicle routes missing contiguous position data. A point key is owner plus store code. Repeated shipment lines do not inflate per-route pair support. Actual confirmation now captures available store area for regional observations.

Development proposals require at least two observations. Any observed reverse direction suppresses a sequence proposal, although both directions can appear in statistics if they reach the threshold. Regional and final-stop patterns are evidence displays only. Bounds and truncation policy are recorded in [decisions](../../DECISIONS.md).

Code changed in `backend/app/domain/route_learning.py`, `learning.py`, `shipments.py`, `frontend/src/learning-panel.tsx` and localization. Tests cover deduplication, directed conflict, missing routes and the proposal threshold. Existing APIs and migration `0006_shipment_events` are reused.

Next implementation task is a read-only, revision-bound shadow comparison that evaluates approved preferences without weakening baseline constraints. Regular/spot and home-bound optimization, file-based receiving, Otsuka PDF reconciliation, complete E2E and integrated benchmarking remain open. No optimization improvement or customer-data validation has been measured.
