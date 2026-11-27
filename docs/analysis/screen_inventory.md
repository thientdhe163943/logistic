# Screen inventory

The shell uses Japanese labels, delivery date, active tenant, account and sign-out. Billing also needs a month selector. Screen visibility derives from server-confirmed capabilities.

| Tab | Required operations | Related IDs |
| --- | --- | --- |
| 取込 | Owner drop zones, preview, row errors, confirmation and history | IMP-01/02 |
| 配車 | Assignment list/board, route order, map, capacity, time windows, manual adjustment and confirmation | DSP-01/02, MAP-01, WIN-01 |
| 積込明細 | Per-vehicle, owner and destination detail, picking and print | WHS-01, REP-01 |
| 番地在庫 | Position/lot stock, inbound, allocation, stock report import and history | WHS-02, PDF-01 |
| 出荷実績 | Confirmed day history, actual exports and approved corrections | ACT-01 |
| 在庫 | Daily stock and movements by owner/product/date | WHS-02 |
| 請求 | Month, freight and warehouse fees, adjustment and output | FRT-01, BIL-01, REP-01 |
| マスタ・設定 | Master forms, tenant permissions and operational parameters | MAS-01, SEC-01, TEN-01 |

Each tab needs loading, empty, validation and error states with actionable messages. The Japanese logistics design tokens are available in the existing repository. Verify large tables, keyboard interaction and overflow on desktop Chrome, Edge and iPad.
