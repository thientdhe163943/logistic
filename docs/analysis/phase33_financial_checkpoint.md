# Phase 3.3 financial continuation

Development confirmation now snapshots configured Ace and Otsuka estimates alongside Sanko and Sanyo. Ace uses inclusive rank thresholds from customer requirements §5.1 and configured regional prices. Otsuka groups by store code, original destination name and company/vendor lane without merging physical stops. It resolves distance through the district master first, or the store when there is no district code. The prototype policy multiplies the complete split base by 1.1. The alternative preview leaves the first 12 tonnes at base price and applies the factor to the remaining charge. Both remain development policies under C03.

A chargeable group posts the estimated amount to its first line and links the other lines to it. Vendor code matching uses the existing owner-scoped resolver. Explicit non-charge flags produce zero. Mixed or unknown Otsuka vendor flags leave the group unpriced under C16. Missing rates leave the total incomplete. Existing confirmation snapshots keep their original prices and tariff revisions.

The monthly API adds three-period, month-end pallet, month-end case, fixed storage, handling, fixed fee and a development 10% tax calculation. Reversed confirmations remain in history and are excluded from active freight and outbound totals. The bilingual billing page can print a provisional A4 landscape summary. The data model and PostgreSQL migration head remain at `0006_shipment_events`.

## Development setup

- Set `rank_prices` on the owner-scoped `freight` tariff for Ace. Use rank keys D/B/A/C and region keys matching the store area.
- Set `bands` on the Otsuka `freight` tariff using `min_kg`, `max_kg`, `min_km`, `max_km` and `yen`. Use non-overlapping inclusive bands. The optional `weight_policy` accepts `prototype_all_base` or `excess_only_preview`. Store `distance_km` in each district override, or its coordinates. For shipments without a district code, set store `distance_km`.
- Set `storage_price`, `inbound_price`, `outbound_price`, and `fixed_fee` on an owner-scoped tariff with code `storage`. A configured zero is meaningful. Fixed storage needs `fixed_quantity`. Sanyo currently needs manually supplied `month_end_pallets` and `monthly_inbound_cases`; these are development inputs without monthly versioning.

## Outstanding acceptance items

Formal invoice issuance, invoice snapshots and approvals, trunk fees and adjustments, inbound file workflows, the complete PDF catalog, customer tariff and PDF parity, learning history and integrated dispatch benchmarking remain open. C03, C09 and C16 retain their approval gates. This checkpoint does not close the Phase 3 acceptance gate.

See [local commands](../development.md), [API operations](../api/operation-contract-review.md) and [test evidence](../../TEST_REPORT.md).
