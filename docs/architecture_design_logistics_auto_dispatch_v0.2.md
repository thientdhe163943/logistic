# Architecture Design (HLD) — Logistics Management & AI Auto Dispatch

> **Phiên bản:** 0.2 — bản tinh gọn
> **Dự án:** SYS Tồn kho・Điều xe・Thanh toán — Lac Service / kho Lac Chiaki.

Các thông số và phương án còn khác biệt cần được thống nhất trước khi triển khai; không tự thay đổi công thức hoặc quy tắc nghiệp vụ.

## 1. Kiến trúc và quyết định thiết kế

| ID | Quyết định/điểm mở |
| --- | --- |
| A01 | Web tách frontend, API server, RDB |
| A02 | Tách tenant food/pharma; master chung và riêng; nhóm xếp chung |
| A03 | Tái hiện logic HTML/JS từ prototype, không thay bằng AI tùy ý |
| A04 | Solver insertion/2-opt, phân tuyến và giới hạn tải/giờ |
| A05 | Học thống kê tần suất tài xế/điểm và cặp điểm, home-bound |
| A06 | RDB: PostgreSQL là ví dụ khuyến nghị, chưa chốt engine |
| A07 | Frontend framework, backend language, cloud/on-prem, số máy |
| A08 | Tách module logic trước, không bắt buộc microservice |

## 2. Logical architecture

```mermaid
flowchart TB
  UI[Web UI: 8 tab + chuyển tenant] --> API[API server / xác thực]
  API --> IM[Import và chuẩn hóa]
  API --> DIS[Điều xe và điều chỉnh tay]
  API --> INV[Tồn kho và phân bổ]
  API --> BILL[Tính cước và thanh toán]
  API --> REP[Chứng từ PDF / thực tích CSV]
  API --> MAS[Master / cài đặt]
  IM --> DB[(RDB)]
  MAS --> DB
  DIS --> DB
  INV --> DB
  BILL --> DB
  REP --> DB
  DIS --> SOL[Solver: phân tuyến / insertion / 2-opt]
  DIS --> GEO[Địa chỉ / ghim KML / mã khu vực / bản đồ]
  DB -. lịch sử .-> LEARN[Learning / ABC - mở rộng]
  LEARN -. đề xuất .-> SOL
  LEARN -. đề xuất xếp kệ .-> INV
```

Sơ đồ mô tả module logic, không bắt buộc tách thành microservice. GIS sử dụng địa chỉ, mã khu vực và ghim; dữ liệu GeoJSON, tọa độ và routing API cần xác định trước triển khai.

## 3. Trách nhiệm module

| Module | Input / output nghiệp vụ |
| --- | --- |
| Auth & tenant | user/role/tenant → phạm vi và màn hình |
| Import | file CSV/TSV/xlsx/xls, owner map → dayraw theo ngày |
| Master | owner/store/product/vehicle/vendor/rules/tariff/location |
| Dispatch | dòng đã chuẩn hóa, master, pinned → route, left, cảnh báo, thứ tự |
| Warehouse | đơn, stock, báo cáo Otsuka → allocation, movements, daily stock |
| Billing | actual, km, kg, saisu, kanzan, bảng giá → cước và phí tháng |
| Reporting | route, lines, actual, allocation → PDF/CSV |
| Learning | thực tích đã xác nhận và chỉnh tay → ưu tiên, cặp ghé, home-bound |
| Warehouse optimization | thực tích, inbound, vị trí → ABC, phiếu chỉ thị, đề xuất gom PL |

## 4. Tenant boundary

Giữ `tenant_id` là ngữ cảnh cấp cao. Master chủ hàng, sản phẩm, cửa hàng, bảng cước, tồn kho, thực tích và thanh toán tách theo tenant; master xe, mã khu vực, vùng và tài xế là tài nguyên dùng chung. Xếp chung kiểm tra nhóm xếp chung, vệ sinh và nhiệt độ. Food có khung nhập 4 chủ hàng, kho 3 tầng; pharma/đồ uống trực tiếp điều xe và cước riêng. Quy tắc xếp chung, tài khoản dùng chung/riêng và quyền chi tiết cần thống nhất.

Phương án kỹ thuật: kiểm tra membership và tenant context tại API server thay vì tin header browser; FK/index theo scope cần review schema vật lý.

## 5. Data flow và điểm quyết định

### 5.1 Ingestion

```mermaid
flowchart LR
  F[File drop] --> R[Nhận diện định dạng và chủ hàng]
  R --> M[Mapping cột / bộ lọc theo owner]
  M --> D[Chuẩn hóa mã và chia ngày giao]
  D --> Q{Ngày đã xác nhận?}
  Q -->|Có| X[Không nhập]
  Q -->|Không| A[Hỏi thêm nếu trùng ngày và owner]
  A --> S[Lưu dòng, không chồng dòng giống nhau]
  S --> C[Tính đơn vị và phân tuyến]
```

Mapping cột 1-based, Otsuka EK016, ngày Sanko/Ace và khóa dedup được mô tả trong LLD; không tự suy cột ngày hoặc khóa mới.

### 5.2 Dispatch

```mermaid
flowchart LR
  A[Dòng đã tính đơn vị] --> B[decide theo thứ tự ưu tiên]
  B --> C[Giữ manual / fixed / bulk]
  C --> D[solve phần tự động]
  D --> E[Route / left / cảnh báo]
  E --> F[Chỉnh thủ công / đổi thứ tự]
  F --> G[Chứng từ]
```

Không tự đổi ngưỡng detour hay 2-opt. Regular-first, thời gian nghỉ, booking, home-bound và learned bias cần thống nhất tham số trước triển khai.

### 5.3 Inventory, actual, billing

```mermaid
flowchart LR
  I[Nhập kho / PDF kiểm kê] --> S[Tồn theo vị trí]
  L[Chi tiết xuất] --> A[Phân bổ lô / PL / số lẻ]
  S --> A
  A --> C[Xác nhận xuất]
  C --> U[Thực tích / tồn kho]
  U --> B[Phí giao / kho / nhập xuất / thanh toán]
  C --> R[Hủy xác nhận theo quy tắc nghiệp vụ]
```

Tồn theo ngày áp dụng tất cả chủ hàng; tồn theo vị trí áp dụng Otsuka/Sanko/Ace. Giữ cơ chế bao phủ PDF và cảnh báo thiếu tồn; không tự thêm điều kiện chặn. Tính cước xem trước và dự kiến thu/chi. Transaction nhất quán là phương án kỹ thuật, không đổi hành vi nghiệp vụ.

## 6. UI và chứng từ

8 tab: `取込` / `配車` / `積込明細` / `番地在庫` / `出荷実績` / `在庫` / `請求` / `マスタ・設定`. Giữ nút, danh sách, bảng kéo thả, vùng, xe cố định trên đầu, thêm xe, đồng hồ tải, cảnh báo, bản đồ, thứ tự giao, quy cách in. Tenant switch, giao lẻ, booking, ABC, truy vết phiếu và damage thuộc phạm vi hệ thống; không mặc định thêm dashboard hay mobile app riêng.

## 7. Data architecture

| Phân vùng | Dữ liệu prototype | Logical design |
|---|---|---|
| Configuration | master/config, stores, products, tariff, jis, pins, locs, meta | Xem thiết kế bảng trong LLD |
| Day operation | dayraw, days | shipment_line, day_plan, assignment, route_order, window_override |
| Inventory | stock, zairep, lotbbd, moves, inv | stock_lot, allocation, stock_move, inventory_report, daily_stock |
| Actual & billing | actual, bill | actual, bill_adjust; billings |
| Mở rộng | chưa đầy đủ trong prototype | shipment_change, damage, mix_rule, fare_group, small_lot_rate, manual_dispatch_logs |

Hai phương án schema trong LLD cần được đối chiếu trước khi chọn PK, ID, kiểu và precision; không tự bỏ trường hoặc thay đổi ràng buộc.

## 8. Phương án công nghệ

Các công nghệ dưới đây là ứng viên tham khảo, cần thống nhất trước khi triển khai.

| Layer | Ứng viên tham khảo | Gate |
|---|---|---|
| UI | React + TypeScript hoặc giữ nền JavaScript phù hợp | review UI và đội phát triển |
| API | Python/FastAPI hoặc Node.js phù hợp đội ngũ | quyết định runtime, contract |
| RDB | PostgreSQL | migration, concurrency, dữ liệu mẫu |
| Solver | Port custom solver trước; OR-Tools chỉ thử nghiệm nếu duyệt | parity, không thay thuật toán nghiệp vụ |
| File/PDF | parser tương thích định dạng đầu vào; Playwright PDF là ứng viên | đủ CSV/TSV/xlsx/xls, layout, font Nhật |
| Map | SVG/KML hiện tại; adapter/MapLibre nếu được duyệt | bản đồ và dữ liệu tọa độ thật |
| Vận hành | transaction RDB, audit, backup; Docker/queue nếu cần | hạ tầng và tải chưa chốt |

GPU, LLM API, Redis, Celery, OIDC, object storage, SLA và cấu hình máy chưa được quyết định.

## 9. Yêu cầu phi chức năng, kiểm thử và triển khai

Tuân thủ mục yêu cầu phi chức năng và kiểm thử của LLD, gồm 7 TC và các ví dụ nghiệp vụ. Kế hoạch: xác nhận mapping; replay import, solver, billing, inventory, PDF; migration RDB/API và thử đồng thời; thống nhất phần mở rộng; UAT với dữ liệu được phép. Chưa có kết quả benchmark hoặc bộ fixture đầy đủ. Không tự chốt phase, lịch release hoặc ưu tiên khác khách hàng.

## 10. Tài liệu liên kết

[Principles v0.2](system_design_principles_logistics_auto_dispatch_v0.2.md) · [LLD v0.2](lld_logistics_solver_billing_inventory_v0.2.md)
