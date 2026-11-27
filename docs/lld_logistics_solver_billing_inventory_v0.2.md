# Low-Level Design (LLD) — Logistics Solver, Inventory, Billing & Learning Contracts

> **Phiên bản:** 0.2 — bản tinh gọn
> **Dự án:** SYS Tồn kho・Điều xe・Thanh toán — Lac Service / kho Lac Chiaki.

Các thông số và phương án còn khác biệt cần được thống nhất trước khi triển khai; không tự thay đổi công thức hoặc quy tắc nghiệp vụ.

## 1. Mục đích và phạm vi thiết kế

Tổ chức contract logic theo module, thuật toán, cơ sở dữ liệu và kiểm thử. Đọc cả phần thiết kế tổng hợp và đặc tả nghiệp vụ chi tiết; không thay thế thuật toán bằng giả định mới.

## 2. Logical domain contracts

Các contract mô tả input/output; chưa phải endpoint REST hay DDL vật lý.

| Contract | Input | Output / invariant |
| --- | --- | --- |
| ImportShipment | owner, file, mapping, selected date | dayraw theo ngày; giữ mã gốc, bộ lọc, không nhập ngày confirmed |
| ComputeUnits | product, raw qty/kanzanD/weightD/saiD, owner config | saiU/sai/kanzan/weight và cảnh báo theo quy tắc nghiệp vụ |
| ResolveDestination | store, address, district, pin, nayose, vendor | điểm giao, khung giờ, phân tuyến, vị trí, giới hạn cỡ xe |
| DecideAssignment | manual, fixed driver, trunk/vendor rules, distance, auto result | assignee hoặc chưa điều xe |
| EvaluateRoute | stops, capacity, vehicle type, config | distance, arrival, wait, load, kg, late, vehicle NG, overTime, ok |
| SolveDispatch | vehicles, pinned, free stops | routes, left; không ghi đè pinned |
| ManualDispatch | day, assignee, order | thay đổi thủ công, cảnh báo, lưu day state |
| AllocateStock | owner/product, qty, designated lot, stock, PL size, location | allocation theo lô/PL/lẻ/FEFO/FIFO; short / khác lô |
| ImportInventoryReport | Otsuka PDF | tồn theo lô, meta thời gian, coverage theo quy tắc nghiệp vụ |
| Inbound | dòng nhập, lot, ngày, warehouse, PL | stock/moves; chống nhập kép |
| ConfirmShipment | day, lines, allocations | actual, stock, day confirmed; cảnh báo nghiệp vụ không tự biến thành chặn |
| UndoConfirmation | day confirmed | hoàn lại thực tích/tồn kho theo quy tắc nghiệp vụ |
| Freight | owner, dest, qty, sai, kanzan, kg, km, tariff/vendor | fee, căn cứ tính, cảnh báo |
| MonthlyBilling | actual, daily_stock, owner billing config, adjustment | phí giao, kho, nhập xuất, thuế |
| GenerateReport | lines/routes/actual/allocations | PDF theo từng mẫu chứng từ |
| Learning / ABC | thực tích, chỉnh tay, inbound, vị trí | đề xuất điều xe/xếp kệ; chưa kích hoạt tự động khi chưa duyệt |
| TrackSlip / SmallLot / Damage | khóa phiếu, file hiệu chỉnh, hàng lẻ, hư hỏng | xử lý và lịch sử theo phương án nghiệp vụ |

## 3. Module algorithms và điều kiện bắt buộc giữ nguyên

### 3.1 Ingestion / normalization

Dùng toàn bộ bảng ánh xạ cột 1-based ở mục 9.6.1, không thay bằng mapping suy đoán. Hỗ trợ UTF-8 BOM, CP932/Shift_JIS, CSV/TSV/xlsx/xls; owner theo tên file, cấu trúc Otsuka hoặc khung drop. Giữ filter Ace và Otsuka, leading zero, ngày đến Sanyo/ngày giao Otsuka, ngày confirmed không nhập, hỏi thêm trùng ngày/owner. Quy tắc tính đơn vị và `computeLines` có khác biệt ưu tiên `saiD` (C08). Xem mục 9.2.1, 9.6.1, 9.7.4. Không tự tạo quy tắc file thay thế.

### 3.2 Dispatch / solver

- `decide`: manual → fixed → trunk rule → xa >100km (ngoại lệ owner theo vendor) → auto → unassigned. Giữ thứ tự ưu tiên tên/quận/tỉnh và dòng bên dưới thắng; giữ bảng vendor đầy đủ.
- Capacity: ưu tiên giới hạn xe/cỡ theo mục 9.2.2; màu >100%, >=99.5%, >=80%; xe `no_limit` giữ hành vi prototype và đánh dấu C06 để khách hàng quyết định phạm vi. Không coi con số tên cỡ xe là tải pháp lý đã xác minh.
- Eval: Haversine × 1.3, 30km/h, 07:00–19:00, dỡ 15 + 0.05×saisu phút, chờ/khung giờ, quay về cơ sở; nguồn tọa độ theo mục 9.2.6.
- Solve: giữ pinned, xe lớn trước, insertion, score `(km thêm + 0.5)/(saisu + 8)`, ưu tiên giờ, cải thiện move/swap/replace/remove/add/2-opt, downsizing. Không tự quyết định khác biệt detour, 2-opt, downsizing (C01–C02, C07). Giữ các route không phân được và cảnh báo.
- Vùng, xe cố định, thêm xe, sắp xếp, home-bound, regular/spot/linker, khung booking và nghỉ được giữ theo đúng phần hiện tại/đề xuất của mục 9.2.9–9.2.13. Không tự chuyển đề xuất 13/15 giờ hoặc nghỉ 30 phút thành quy định pháp luật đã được kiểm chứng.

### 3.3 Inventory

Tồn ngày tất cả owner, tồn vị trí chỉ Otsuka/Sanko/Ace. Công thức tồn ngày = tồn hôm trước + nhập − xuất, cho phép ghi đè xuất theo mục 9.4.1. Lô chỉ định trước; thiếu lô dùng lô khác và ghi đỏ. PL = floor(qty/pl_qty)×pl_qty, số lẻ còn lại; PL ưu tiên ô PL, lẻ ưu tiên ô lẻ; trong loại FEFO/FIFO/pick_seq. Thiếu tồn lấy phần có và cảnh báo. Không suy hạn từ mã lô Otsuka, dùng từ điển product|lot. Giữ logic PDF thay thế tồn vị trí và ngày bao phủ; C04 chưa thống nhất. Nhập kho Otsuka giữ bộ lọc kho Chiaki, giao dịch không phải 11, cùng lô/cùng sản phẩm.

ABC và kho 3 tầng: giữ cả mô hình hiện tại và mở rộng, kỳ 90 ngày, ngưỡng A/B/C 70/90/100% là đề xuất tại mục 9.4.6; không tự chốt số tầng kệ, cách chấm ABC, sức chứa. Phải giữ đề xuất PDF xếp kệ, đổi vị trí hàng tháng, gom PL theo yêu cầu tối ưu kho. Damage/insurance giữ trường, nguyên nhân, trách nhiệm, ảnh, trừ tồn và số tiền đơn giá × thùng; chưa chốt bảo hiểm.

### 3.4 Freight / billing

Sanko thùng×đơn giá vùng, Sanyo kanzan×đơn giá, Ace hạng D/B/A/C theo saisu/thùng (giữ toàn bảng giá, ngưỡng ở mục 9.5.1), Otsuka nhóm `owner|dest|xe công ty hay xe nhà thầu`, bảng trọng lượng/khoảng cách và 12t split. Có hai cách tính: nhân 1.1 toàn base hoặc nhân phần vượt 12t (TC-003), không chốt. Giữ nhóm cước OS-1/NC/FD/KK, Mikawa, Terumo, bảng 90–110% đúng nội dung mới; chưa chọn cách cộng/chia. Giữ cước vendor không thu = 0; cảnh báo thiếu giá theo quy tắc nghiệp vụ, không tự chặn xác nhận. Giao lẻ, thu/chi spot, lợi nhuận, thanh toán riêng theo phần đề xuất; giữ nguyên phí lưu kho 3 kỳ/PL cuối tháng/thùng cuối tháng/cố định và các khoản cố định, thuế 10%.

### 3.5 Reports / correction / AI

Giữ đủ các mẫu chứng từ tại mục 9.6.2, kể cả 1 tờ theo nhà sản xuất, ô đóng dấu nhận hàng, tên điểm giao gốc, PDF tồn kho Otsuka và picking list. Danh sách kiểm hàng tài xế, tracking theo số phiếu, CSV thực tích/thiếu/trả, thay đổi ngày/hủy là mở rộng theo mục 9.6.3; không tự đổi điều kiện hủy. AI ghi lịch sử và thống kê tần suất/cặp điểm, đề xuất fixed driver khi chỉnh giống 3 lần liên tiếp (không tự cố định), cân nhắc ML sau nửa năm, home-bound; không tự đặt trọng số.

## 4. Schema và API

Hai phương án schema chi tiết được trình bày ở các mục 9 và 10. Thống nhất tên bảng, ID, FK, kiểu dữ liệu, precision và nullable trước DDL. `manual_dispatch_logs` thiếu `reason` trong định nghĩa bảng nhưng nghiệp vụ yêu cầu thẻ lý do; role cần bao gồm quyền văn phòng khi được thống nhất.

Nếu chọn REST, ánh xạ các operation sau sang API; method/path, payload vật lý, error code và auth scheme cần review.

| Operation group | Hành vi nghiệp vụ |
| --- | --- |
| import/preview/commit | chọn owner, ngày, xác nhận thêm, đọc lỗi |
| dispatch/read/solve/edit/order | hiển thị, điều xe, sửa tay, đổi thứ tự |
| stock/read/inbound/allocate/report | nhập, phân bổ, đọc PDF, in tồn |
| shipment/confirm/unconfirm | xác nhận/hủy, cập nhật thực tích và tồn |
| billing/read/print/adjust | cước, tồn ngày, phí tháng, PDF |
| master/read/write | master, tenant, quyền, quy tắc |
| new features | booking, damage, ABC, learning, small lot, slip corrections |

Transaction RDB và phát hiện ghi đè đồng thời là phương án kỹ thuật để bảo đảm nhất quán. Idempotency key, ledger, outbox, version hóa, lock hóa đơn, UUID, HTTP path và RBAC chi tiết cần được review trước khi bổ sung; không tự đổi cảnh báo thành hard failure hoặc thay đổi luồng hoàn tồn/xóa thực tích.

## 5. Các phương án nghiệp vụ cần thống nhất

| ID | Phương án A | Phương án B / khác biệt | Việc cần xác nhận |
|---|---|---|---|
| C01 | 2-opt tối đa 30 vòng | 2-opt 40 vòng; improve 30 vòng | Chốt riêng số vòng 2-opt và improve, không tự chọn. |
| C02 | Từ 8 km trở lên và >1 km/sai | `dd > DETOUR_KM`, `Math.max(sai,0.1)` | Chốt dấu so sánh và xử lý sai=0. |
| C03 | round(toàn base × 1.1) | Phần vượt 12t × 1.1 | Đối chiếu biểu cước Excel, 12t/13t/24t. |
| C04 | Theo ngày giao ≤ ngày xuất PDF; nhập cùng ngày so lô/qty | Theo thời điểm PDF | Chốt coverage ngày hay timestamp; dùng test nghiệp vụ, không tự đổi. |
| C05 | Tách điểm, đồng bộ cửa sổ cùng khóa hoặc 20m | Cùng nhóm gộp; TC-005: một điểm ghé, dòng riêng | Chốt stop vật lý và nhóm đồng bộ giờ. |
| C06 | `no_limit`, cảnh báo thiếu/chưa xe rồi cho xác nhận | Strict capacity/time và giới hạn lao động | Chốt ngoại lệ xe logic, chỉnh tay, xác nhận; không sao chép thiếu kiểm soát vào production. |
| C07 | Downsizing theo tổng lượng và kg | Chọn theo cap và vehNG, không kiểm đầy đủ kg/time ở bước chọn xe | Xác nhận và kiểm thử ràng buộc; không tự nhận code đạt. |
| C08 | Ưu tiên master trực tiếp | `r.saiD > 0` ưu tiên trước product | Chốt trường hợp source row saisu và fallback. |
| C09 | Xác nhận/hủy liên thông | Actual lưu/xóa trước, lỗi allocate/revert có thể vẫn đổi confirmed | Chốt cách xử lý lỗi, transaction; không tự đổi cảnh báo nghiệp vụ. |
| C10 | Ví dụ ≤30kg OR ≤3 thùng | Ví dụ ≤3 thùng AND ≤30kg | Chốt toán tử, ngưỡng/owner, cước và người trả. |
| C11 | Nest 3 tầng, vị trí 2F-A-01-1 | Tier 1–6, vị trí 02-B-12-3-A | Chốt bản vẽ, format, sức chứa theo vị trí. |
| C12 | Chạy regular trước, spot phần còn lại | Phạt chi phí và mục tiêu ≥95% | Chốt mục tiêu/cost; không coi 95% là ràng buộc cứng. |
| C13 | Hủy nếu thiếu trong dữ liệu mới hoặc phân loại hủy | Chưa rõ file đầy đủ/delta và format hủy | Không tự áp dụng điều kiện mới; xác nhận dữ liệu hiệu chỉnh. |
| C14 | Quản trị/điều xe/văn phòng/chỉ xem | ADMIN/DISPATCHER/VIEWER | Chốt role, quyền theo tenant. |
| C15 | Schema logic | Schema typed, thiếu một số thuộc tính như reason tag | Chốt canonical schema, không tự bỏ field. |
| C16 | Phí theo nhóm và vendor | Gán phí nhóm vào dòng đầu rồi xử lý charge flag | Đối chiếu nhóm trộn charge flag, rounding và master thật. |
| C17 | ABC theo số lần xuất, ví dụ 90 ngày | Tần suất và số lượng; đề xuất gom pallet | Chốt metric, kỳ, tie/độ gần và điều kiện di chuyển. |

Các giá trị ví dụ 100km penalty, +20km ngoài vùng, 95%, 90 ngày, 13/15 giờ cần được thống nhất trước production. Danh sách 16 vấn đề chi tiết nằm ở mục 9.9.

## 6. Kiểm thử nghiệm thu

Thực hiện TC-001–007 và các ví dụ nghiệp vụ ở mục 9.7.5. TC-002/003/005 cần thống nhất expected result trước UAT. Mục tiêu 1.000 dòng, 150 điểm, 10 giây; chưa chạy test với bộ fixture đầy đủ.

Các nhóm kiểm thử bổ sung: import đủ bốn format và mapping; route 8km, 12t/13t/24t; cùng địa chỉ khác owner; thiếu tồn/lô khác; xác nhận/hủy; PDF coverage; race edit cùng ngày; PDF không cắt trang; tenant/shared resource. Không ghi kết quả đạt khi chưa kiểm thử.

## 7. Hướng dẫn triển khai

Đọc Principles → HLD → LLD. Khi chưa có dữ liệu hoặc còn nhiều phương án, ghi câu hỏi và thống nhất trước khi triển khai phần liên quan. Không tự sửa giá, công thức, nghiệp vụ, thêm/bỏ tính năng hoặc thay đổi expected result. Chỉ chốt thiết kế vật lý và stack sau review.

## 8. Thuật ngữ

Saisu (才数): đơn vị thể tích (1 saisu ≈ 0,0278 m³); kanzan (換算): giá trị quy đổi; nayose (名寄せ): gộp địa chỉ/điểm giao trùng; nimiyose (荷寄せ): gộp hàng; kansen (幹線): tuyến trục; rosen-bin (路線便): vận chuyển tuyến (LTL); PL: pallet. Điểm xuất phát biểu cước Otsuka: Ichinomiya-shi Tanyo-cho Itsukaichiba Aza Tenjo 109.

## 9. Đặc tả nghiệp vụ chi tiết

Các tham chiếu nội bộ dạng “mục 2.6”, “mục 4.3” trong chương này được hiểu là 9.2.6, 9.4.3 tương ứng.

### 9.1. Tổng quan hệ thống và mục đích

#### 9.1.1 Mục đích
- **Chỉ cần kéo thả** là tiếp nhận được các tệp CSV xuất hàng gửi đến từ từng chủ hàng, rồi **tự động điều xe** có tính đến saisu (quy đổi), địa chỉ, giờ giao hàng và cỡ xe.
- Nhân viên điều xe **chỉnh sửa bằng danh sách (quy đổi) và bảng (kéo thả)**, xuất **chứng từ tại hiện trường (PDF)**, và khi **xác nhận xuất hàng** thì tồn kho, thực tích và thanh toán được phản ánh xuyên suốt trong một luồng.
- Thay thế quy trình Excel (macro) hiện tại “SYS Tồn kho・Điều xe・Thanh toán” bằng một hệ thống trên mạng.

#### 9.1.2 Người dùng
| Người dùng | Thao tác chính |
|---|---|
| Nhân viên điều xe (chính) | Nhập dữ liệu, điều xe, in ấn, xác nhận |
| Nhân viên văn phòng | Nhập tồn kho, thanh toán, quản lý master |
| Hiện trường (nhân viên xe nâng・tài xế) | Chỉ xem bản in (PDF) |

#### 9.1.3 Phạm vi nghiệp vụ đối tượng

| Nghiệp vụ | Tổng quan |
| --- | --- |
| Tiếp nhận dữ liệu xuất hàng | Đọc CSV/Excel của từng chủ hàng bằng ánh xạ số cột. Phân loại theo ngày giao |
| Điều xe tự động | Phân xe dựa trên saisu (quy đổi), vị trí, giờ giao, cỡ xe, giờ về; thứ tự giao cũng tự động |
| Điều xe thủ công (danh sách・bảng) | Dropdown người phụ trách, kéo thả, đổi thứ tự giao |
| Phân sang tuyến trục・nhà thầu・vận chuyển tuyến | Quy tắc theo tên điểm giao／quận huyện／tỉnh／xa／mã nhà thầu |
| Tồn kho theo ô vị trí・phân bổ (Otsuka・Sanko・Ace) | Lô chỉ định → PL/số lẻ → theo hạn sử dụng. Xác nhận xuất hàng thì trừ khỏi tồn kho |
| Nhập bảng tồn kho (PDF) của Otsuka・bảng tồn kho sau xuất hàng | Đọc PDF phiếu chỉ thị kiểm kê của Otsuka, in tồn kho sau xuất hàng của ngày giao theo cùng định dạng |
| Nhập kho・nhập dữ liệu dự kiến nhập hàng | CSV dự kiến nhập hàng・dữ liệu nhập xuất kho của Otsuka, Excel nhập kho chung |
| Tồn kho theo ngày (số lượng/PL theo từng chủ hàng) | Bảng tồn kho theo tháng. Là cơ sở tính phí lưu kho |
| Phí giao hàng・phí lưu kho・thanh toán | Biểu phí theo từng chủ hàng (quy đổi・hạng・thùng theo khu vực・biểu cước theo trọng lượng) |
| Chứng từ (PDF) | Dành cho nhân viên xe nâng・theo nhà sản xuất・bảng điều xe・xếp hàng・tuyến trục・chưa điều xe・tổng hợp |
| Hệ thống vị trí kho 3 tầng (dãy・cột・tầng kệ・bến) | Hiện tại chỉ đến “ô vị trí (ví dụ 2F-A-01-1) + khu vực + loại + sức chứa + thứ tự” |
| Phân tích ABC・chỉ thị xếp kệ |  |
| Đăng ký hư hỏng・xử lý bảo hiểm |  |
| Quản lý giao hàng lẻ (loại khỏi cước thông thường・thanh toán riêng) |  |
| Nhập thực tích theo số phiếu・theo dõi hủy・đổi ngày giao |  |
| Tài khoản・chuyển đổi hệ thống theo ngành (thực phẩm／dược phẩm, v.v.) |  |

#### 9.1.4 Cấu trúc màn hình (hiện tại)
8 tab: `取込` (Nhập dữ liệu) / `配車` (Điều xe) / `積込明細` (Chi tiết xếp hàng) / `番地在庫` (Tồn kho theo ô vị trí) / `出荷実績` (Thực tích xuất hàng) / `在庫` (Tồn kho) / `請求` (Thanh toán) / `マスタ・設定` (Master・Cài đặt).

#### 9.1.5 Chuyển đổi tài khoản・hệ thống theo ngành và hạng mục　

**Bối cảnh**: Ngoài thực phẩm (4 chủ hàng hiện tại), các hạng mục như dược phẩm có biểu cước và mục quản lý (lô・nhiệt độ・GDP, v.v.) khác nhau, nên muốn chuyển đổi hệ thống khi sử dụng.

**Đặc tả đề xuất**
- Đặt “ngành (tenant)” ở cấp cao nhất của dữ liệu: `tenant_id` (ví dụ: `food`, `pharma`). Mọi bảng đều có `tenant_id`, chuyển đổi ngành ở góc trên bên phải màn hình.
- Gán cho người dùng đăng nhập các ngành được dùng và quyền (`user_tenant(user_id, tenant_id, role)`, role = quản trị／điều xe／văn phòng／chỉ xem).
- Những thứ độc lập theo từng ngành: master chủ hàng・master sản phẩm・master cửa hàng・biểu cước・tồn kho・thực tích・thanh toán.
- Những thứ dùng chung giữa các ngành: master xe (khi xếp chung thực phẩm và dược phẩm trên cùng một xe), bảng mã khu vực, phân chia vùng.
- Khả năng xếp chung được xác định bằng “nhóm xếp chung” trong master chủ hàng (ví dụ: nếu dược phẩm và thực phẩm không xếp cùng chuyến thì đặt thành nhóm khác nhau).

**Cần xác nhận**
1. Dược phẩm dùng kho・xe riêng, hay xếp chung cùng xe?
2. Các mục quản lý cần thiết cho dược phẩm (lô・hạn sử dụng・dải nhiệt độ・số sản xuất・hồ sơ GDP).
3. Có phân chia người được xem theo từng ngành không (quyền hạn)?

---

### 9.2. Logic điều xe tự động・quản lý xe

#### 9.2.1 Các đơn vị cơ bản

| Thuật ngữ | Định nghĩa・công thức |
|---|---|
| Saisu (才数) | `dài mm × rộng mm × cao mm ÷ 27,800,000` (thống nhất toàn công ty. Có thể ghi đè số chia theo từng chủ hàng) |
| Quy đổi (quy đổi Sanyo) | `saisu ÷ 1.72` (`quy đổi 1 ＝ 1.72 saisu`, `quy đổi 70 ＝ 120.4 saisu`). Là đơn vị chuẩn để đánh giá tải |
| Saisu áp dụng của sản phẩm (thứ tự ưu tiên) | ① Nhập trực tiếp saisu trong master sản phẩm → ② Tính từ kích thước ngoài (dài×rộng×cao) → ③ Số quy đổi×1.72 → ④ Trọng lượng×“saisu trên 1kg” của chủ hàng (ước tính từ trọng lượng) → ⑤ “Saisu mặc định” của chủ hàng |
| Trọng lượng | ① Cột trọng lượng của dữ liệu nhập → ② Trọng lượng 1 thùng trong master sản phẩm×số lượng → ③ Saisu×“kg/saisu mặc định” của chủ hàng |
| Quy đổi (Sanyo) | Nếu dữ liệu nhập có cột số quy đổi thì dùng cột đó. Nếu không có, dùng số lượng×số quy đổi trong master sản phẩm |

#### 9.2.2 Master xe và tải trọng

**Các mục của master xe**: Tài xế (tên xe)／cỡ xe (type)／công ty／biển số／quy đổi tối đa (tùy chọn)／saisu tối đa (tùy chọn)／trọng lượng tối đa (tùy chọn)／dùng cho điều xe tự động (○)／không giới hạn cỡ xe・tải trọng (○)／ghi chú

**Master cỡ xe (giá trị hiện tại)**

| Cỡ xe | Quy đổi tối đa | Trọng lượng tối đa |
|---|---|---|
| Xe nhẹ (軽) | 70 (đặt riêng cho từng xe) | — |
| 2t | 300 | 3,000kg |
| 4t | 540 | 2,900kg |
| 8t | 690 | 8,000kg |
| 10t | 900 | 13,000kg |
| Tuyến vận chuyển・tuyến trục | Không giới hạn (9999 saisu) | — |

**Cách xác định tải tối đa (thứ tự ưu tiên)**: `quy đổi tối đa của xe × 1.72` → `saisu tối đa của xe` → `saisu tối đa của master cỡ xe` → `quy đổi của master cỡ xe × 1.72`
**Trọng lượng tối đa**: `trọng lượng tối đa của xe` → `trọng lượng tối đa của master cỡ xe` → `số của cỡ xe (t) × 1,000kg`
**Cỡ xe (t)**: Con số trong tên cỡ xe (ví dụ “4t” → 4). Dùng để đánh giá giới hạn cỡ xe của điểm giao (từ 2t trở xuống・không dùng xe từ 4t trở xuống, v.v.).

**Tỷ lệ xếp hàng (đã xếp được mấy phần mười)**
```
Tỷ lệ xếp(%) = Tổng saisu đã xếp lên xe ÷ Saisu xếp tối đa × 100     (màn hình hiển thị theo quy đổi = saisu÷1.72)
Tỷ lệ trọng lượng(%) = Tổng trọng lượng đã xếp lên xe ÷ Trọng lượng tối đa × 100
```
- Với từng xe trong danh sách・bảng, hiển thị đồng hồ “Tổng quy đổi / Tối đa (%)” và “Trọng lượng / Tối đa kg”. Trên 100% hiển thị đỏ (vượt), từ 99.5% trở lên là “đầy tải”, từ 80% trở lên là vàng.
- Xe có đánh dấu **“không giới hạn cỡ xe・tải trọng”** (hiện tại: xe giao chung trụ sở chính) không bị đánh giá giới hạn cỡ xe cũng như giới hạn tải・trọng lượng (chỉ hiển thị lượng đã xếp).

**Thứ tự hiển thị**: Các xe trong điều kiện điều xe “xe cố định ở trên cùng” (hiện tại: Tamakoshi, Land định kỳ, Takemoto, Saito, Yamagishi) luôn ở đầu, sau đó theo thứ tự trong master xe.
**Thêm xe từ màn hình điều xe**: Có thể nhập tên xe・cỡ xe・công ty từ nút bấm để thêm vào master xe.

#### 9.2.3 Điều kiện điều xe (tham số)

| Mục | Giá trị hiện tại | Mục đích |
|---|---|---|
| Vĩ độ kinh độ nơi xuất phát (trung tâm) | 35.315, 136.84 | Điểm đầu・điểm cuối của quãng đường・thời gian chạy |
| Giờ xuất phát | 07:00 | Thời điểm bắt đầu đánh giá lộ trình |
| Giờ về tối đa | 19:00 | Vượt quá thì báo “vượt giờ về” |
| Tốc độ trung bình | 30km/h | Thời gian chạy |
| Hệ số quãng đường | 1.3 | Khoảng cách đường thẳng×1.3 = quãng đường |
| Thời gian dỡ hàng | 15 phút/điểm + 0.05 phút mỗi saisu | Thời gian làm việc |
| Phạm vi “xa” | 100km | Điểm giao vượt mức này được coi là “xa” và chuyển sang vận chuyển tuyến (trừ chủ hàng xác định theo mã nhà thầu) |
| Nơi phân cho điểm giao xa | Vận chuyển tuyến | |
| Xe cố định ở trên cùng | Tamakoshi, Land định kỳ, Takemoto, Saito, Yamagishi | Thứ tự hiển thị |
| Gộp các điểm giao cùng địa chỉ thành một | Để trống (＝tách riêng) | Mục 3.3 |

#### 9.2.4 Phán định phân loại theo từng điểm giao (decide)

Với mỗi điểm giao, xác định người phụ trách theo thứ tự **từ trên xuống** dưới đây.

| Thứ tự | Điều kiện | Kết quả (người phụ trách) | Hiển thị |
|---|---|---|---|
| 1 | Trong ngày đó có phân công do nhân viên điều xe chọn bằng tay | Xe chọn thủ công (hoặc chưa điều xe) | Thủ công |
| 2 | Master cửa hàng có “tài xế cố định” | Tài xế cố định | Cố định |
| 3 | Khớp quy tắc phân tuyến trục hàng loạt (bảng dưới) | Tuyến trục・nhà thầu・xe giao chung | Hàng loạt (điểm giao/quận huyện/tỉnh) |
| 4 | Khoảng cách từ trung tâm > phạm vi xa (100km) ※Loại trừ điểm giao của chủ hàng chỉ xác định theo mã nhà thầu | Vận chuyển tuyến | Hàng loạt (xa) |
| 5 | Có kết quả điều xe tự động | Xe của điều xe tự động | Tự động |
| 6 | Không có các mục trên | Chưa điều xe | — |

**Quy tắc phân tuyến trục hàng loạt (trunkRules)**: Các cột = chủ hàng (để trống = mọi chủ hàng)／tỉnh／quận huyện／tên điểm giao (từ khóa, cách nhau bằng dấu cách = chứa tất cả)／tuyến trục (nơi phân tới. “Xe công ty” = ngoại lệ, không chuyển sang tuyến trục)
- Thứ tự ưu tiên: **chỉ định tên điểm giao ＞ chỉ định quận huyện ＞ chỉ định riêng tỉnh**. Nếu cùng mức mạnh thì **dòng bên dưới thắng**.
- Việc đối chiếu tên điểm giao: chuẩn hóa NFKC, loại bỏ dấu cách/㈱/株式会社/dấu ngoặc rồi khớp một phần. Tên được đối chiếu = tất cả tên điểm giao trong dữ liệu・tên nơi giao trong master cửa hàng・tên trước khi gộp (nayose).
- Dòng chỉ định chủ hàng chỉ có tác dụng với điểm giao có chứa hàng của chủ hàng đó.

**Quy tắc hiện tại**: Toyama・Ishikawa・Fukui → Wakamatsu Hokuriku, Gifu → Chubu, Shizuoka → Shizuoka, (Otsuka) Trung tâm Kato Sangyo Yokkaichi/Komaki/Kasugai → xe giao chung trụ sở chính.

**Phân loại theo mã nhà thầu (Otsuka)**: Chủ hàng có “quyết định tuyến trục theo mã nhà thầu” = ○ trong master chủ hàng thì xác định nơi phân tuyến bằng mã nhà thầu của dữ liệu nhập (master phân nhà thầu), không dùng quy tắc tỉnh・quận huyện・xa (chỉ dùng quy tắc tên điểm giao).

| Mã nhà thầu | Tên nhà thầu | Nơi phân tuyến | Thu phí giao hàng |
|---|---|---|---|
| 052313 | Lac | (Xe công ty ＝ đối tượng điều xe) | ○ |
| 052720 | Lac Yamato-bin | Vận chuyển tuyến | ○ |
| 051800 | Wakamatsu Konpo | Wakamatsu Hokuriku | × |
| 053800 | Sagitomi Transport | Sagitomi Transport | × |
| 056700 | Enshu Truck | Enshu Truck | × |
| 056200 | Chubu Transport | Chubu Transport | × |
| 056800 | Fujinomiya | Fujinomiya | × |
| 056400 | Shinshu Nanbu | Shinshu Nanbu | × |
| 056300 | LS Alta Mie | LS Alta Mie | × |
| 056600 | Fugaku Transport | Fugaku Transport | × |
| 058120 | Kiyosu TC | Kiyosu TC | × |

- Đối chiếu mã nhà thầu: mã chỉ gồm chữ số thì bỏ số 0 đầu rồi so sánh (`052313`＝`52313`). Nếu phía dữ liệu thiếu mã văn phòng “05” ở đầu (`2313`), thì **nếu chỉ có đúng 1 nhà thầu khớp các chữ số cuối** sẽ coi là nhà thầu đó.
- Dòng chuyển cho nhà thầu thu phí × có phí giao hàng 0 yên (2.10・chương 5).

#### 9.2.5 Giờ giao hàng (khung giờ)
- Nguồn lấy (theo thứ tự ưu tiên): “Giờ bắt đầu・kết thúc giao hàng” của master cửa hàng → ô mô tả của ghim trên bản đồ điểm giao (Google My Maps).
- Cách đọc ô mô tả của ghim: `8:00〜11:00`, `〜10:00`, `8時〜PM` (kết thúc 17:00), `10:00必着` (phải đến trước 10:00), `8:00〜`, `AM` (〜12:00), `PM` (12:00〜). `2t以下` (từ 2t trở xuống) → cỡ xe tối đa 2t, `大型不可` (cấm xe lớn) → tối đa 8t, `4t以下不可` (cấm xe từ 4t trở xuống) → tối thiểu 4.1t.
- **Thống nhất giờ giao cho các điểm giao cùng địa chỉ**: Trong các điểm giao có cùng khóa địa chỉ (mục 3.3) hoặc có tọa độ cách nhau trong 20m, thống nhất tất cả theo **khung giờ khắt khe nhất** (giờ bắt đầu lấy giờ muộn hơn, giờ kết thúc lấy giờ sớm hơn). Màn hình hiển thị “cùng địa chỉ”.

#### 9.2.6 Đánh giá lộ trình (evalRoute)
Đánh giá khi xếp dãy điểm giao `st` lên một xe:
```
t = giờ xuất phát; vị trí = trung tâm
for điểm giao s in st:
    chạy d = quãng đường(vị trí→s)  ; t += d / tốc độ × 60
    đến a = t
    if có giờ bắt đầu and t < giờ bắt đầu: chờ += giờ bắt đầu - t ; t = giờ bắt đầu
    if có giờ kết thúc and a > giờ kết thúc: trễ += 1
    if cỡ xe không phù hợp (t tối đa < cỡ xe hoặc t tối thiểu > cỡ xe): cỡ xe NG += 1
    t += dỡ hàng(15 phút + 0.05 phút × saisu)
Cộng thêm quãng chạy quay về trung tâm
vượt giờ về = t > giờ về tối đa ; vượt tải = tổng saisu > saisu tối đa or tổng trọng lượng > trọng lượng tối đa
ok = trễ 0 và không vượt giờ về và không vượt tải và cỡ xe NG 0
```
- Quãng đường = khoảng cách đường thẳng Haversine × hệ số quãng đường 1.3.
- Cách xác định vị trí (thứ tự ưu tiên): vĩ độ kinh độ của master cửa hàng → mã khu vực (vị trí tòa thị chính quận huyện) → ghim trên bản đồ điểm giao → điểm đại diện của quận huyện・tỉnh.

#### 9.2.7 Thuật toán điều xe tự động (solve)
1. Xóa phân công của phần tự động, giữ lại phần thủ công・cố định・hàng loạt (**điểm giao đã cố định ＝ pinned**).
2. Xe đối tượng ＝ xe công ty (tên cỡ xe không chứa “tuyến trục/vận chuyển tuyến”) và “dùng cho điều xe tự động” ○ và tải tối đa > 0.
3. Với xe có điểm giao đã cố định, tạo **thứ tự tối ưu** cho các điểm giao đó (phương pháp chèn + 2-opt).
4. Theo thứ tự **từ xe lớn**, với xe trống thì bắt đầu xếp từ điểm giao có “quãng chạy thêm trên mỗi saisu nhỏ nhất”, sau đó tiếp tục chèn điểm giao có
   `giá trị đánh giá = (quãng chạy thêm km + 0.5) ÷ (saisu + 8)` (điểm giao có chỉ định giờ được ưu đãi −0.02) nhỏ nhất vào vị trí giữ được các điều kiện (tải・trọng lượng・giờ・cỡ xe).
   - **Loại trừ điểm vòng**: Điểm giao có quãng chạy thêm từ 8km trở lên và vượt 1km mỗi saisu thì không xếp (phù hợp xe khác・tuyến trục).
5. Cải thiện (tối đa 30 lần): ① Chuyển điểm giao (A→B) ② Hoán đổi (A↔B) ③ Thay điểm giao xa bằng điểm giao chưa điều xe ở gần có quy mô tương đương (saisu từ 60% trở lên) ④ Loại điểm giao ít hàng so với độ vòng ⑤ Nếu còn chỗ thì thêm điểm giao chưa điều xe có độ vòng nhỏ ⑥ 2-opt cho từng lộ trình. Tất cả chỉ được chấp nhận khi quãng chạy giảm từ 0.3km trở lên (thay thế thì từ 2km trở lên), và không làm xấu đi điều kiện tải・giờ・cỡ xe.
6. **Giảm cỡ xe tối thiểu**: Với lộ trình không có điểm cố định, theo thứ tự lượng tải từ nhiều đến ít, chuyển sang “xe nhỏ nhất chở được” (chỉ giới hạn ở xe không bị cỡ xe NG).
7. Kết quả: các điểm giao không được phân công sẽ để lại ở trạng thái chưa điều xe.

**Giờ giao hàng là tuyệt đối (khi điều xe tự động)**: Với xe có điểm giao bị trễ sau khi điều xe, lần lượt loại ra “điểm giao khi loại bỏ sẽ cải thiện trễ・quãng đường nhiều nhất” cho đến khi không còn trễ, rồi trả về chưa điều xe (hiển thị lý do “Tránh trễ: ○○ đến lúc 9:40 nên không kịp giờ chỉ định đến 9:00”).
**Thủ công chỉ cảnh báo**: Với xe có điểm giao do xếp thủ công thì không loại ra. Khi xếp thủ công, trễ giờ giao・vượt giờ về **chỉ thông báo** và vẫn xếp được. **Cỡ xe NG thì không xếp được** (lỗi). Vượt tải・trọng lượng vẫn xếp được nhưng hiển thị màu đỏ.

#### 9.2.8 Thứ tự giao hàng
- Tự động: phương pháp chèn + 2-opt (quãng đường nhỏ nhất).
- Thủ công: kéo thả trong cùng một xe trên bảng, hoặc đổi thứ tự bằng nút ◀▶ thì chuyển sang “thứ tự: thủ công”. Điểm giao mới vào sẽ được chèn vào vị trí tốt nhất. Có thể hủy bằng “đưa thứ tự về tự động”.
- Điểm giao cùng địa chỉ có khoảng cách 0 nên nằm cạnh nhau.
- Nếu sau khi đổi thứ tự phát sinh trễ thì đưa ra cảnh báo.

#### 9.2.9 Phân biệt tuyến định kỳ (ưu tiên cao) với xe spot/linker và tối thiểu hóa số xe　
**Hiện tại**: Cố định các xe “cố định ở trên cùng” (tuyến định kỳ: Tamakoshi・Land định kỳ・Takemoto・Saito・Yamagishi) ở vị trí cao nhất trong hiển thị. Điều xe tự động xếp từ xe lớn, cuối cùng chuyển sang “xe nhỏ nhất chở được”. **Chưa triển khai ưu tiên “lấp đầy tuyến định kỳ trước, xe spot dùng sau cùng”.**

**Đặc tả đề xuất**
- Thêm vào master xe: `phân loại` (định kỳ／spot／linker (xe thuê ngoài)) và `độ ưu tiên` (1 là ưu tiên cao nhất), `chi phí cố định mỗi ngày`, `đơn giá spot (mỗi chuyến／đơn giá theo km)`.
- Quy trình điều xe tự động:
  1. Chạy solve chỉ với tuyến định kỳ (theo thứ tự ưu tiên).
  2. Nếu còn chưa điều xe, thêm xe spot・linker vào ứng viên và chỉ solve phần còn lại. Khi đó **cực tiểu hóa hàm mục tiêu ＝ số xe sử dụng×phạt số xe + quãng chạy + chi phí spot** (ví dụ: phạt số xe = tương đương 100km).
  3. Vì tuyến định kỳ “dù không dùng cũng mất chi phí cố định”, ưu tiên thử cải thiện chuyển các điểm giao của xe spot sang chỗ trống của tuyến định kỳ (xe có tỷ lệ xếp thấp).
- Hiển thị kết quả: số xe sử dụng・số xe spot・trung bình tỷ lệ xếp・chi phí spot dự kiến.

**Cần xác nhận**: Ranh giới giữa tuyến định kỳ và xe spot (có thay đổi theo thứ trong tuần không), hệ đơn giá của linker, giờ chốt có thể gọi xe spot.

#### 9.2.10 Phân nhóm xe (theo khu vực)・sắp xếp　
**Hiện tại (phân vùng)**: Các điểm giao chưa điều xe được hiển thị theo **từng cụm vùng** ở cả danh sách và bảng, kèm số lượng・quy đổi・trọng lượng theo từng vùng. Trên bảng có nút nhảy đến vùng.

| Tỉnh | Vùng (quận huyện) |
|---|---|
| Aichi | Nagoya-shi／Owari Tây (Ichinomiya・Inazawa・Tsushima・Aisai・Yatomi・Ama・Kiyosu・Kitanagoya・Oharu・Kanie・Tobishima)／Owari Bắc (Kasugai・Komaki・Inuyama・Konan・Iwakura・Toyoyama・Oguchi・Fuso)／Owari Đông (Seto・Owariasahi・Nisshin・Nagakute・Toyoake・Togo)／Chita (Handa・Tokoname・Tokai・Obu・Chita・Agui・Higashiura・Minamichita・Mihama・Taketoyo)／Tây Mikawa (Okazaki・Hekinan・Kariya・Toyota・Anjo・Nishio・Chiryu・Takahama・Miyoshi・Kota)／Đông Mikawa (Toyohashi・Toyokawa・Gamagori・Shinshiro・Tahara・Shitara・Toei・Toyone) |
| Gifu | Gifu／Seino／Chuno／Tono／Hida |
| Mie | Hokusei (Yokkaichi・Kuwana・Suzuka・Kameyama・Inabe・Kisosaki・Toin・Komono・Asahi・Kawagoe)／Chusei (Tsu)／Nansei (Matsusaka・Ise・Toba・Shima và các nơi khác)／Iga／Higashikishu |
| Shizuoka | Tây／Trung／Đông |
| Khác | Theo từng tỉnh. Không rõ thì ghi “địa chỉ không rõ” |

**Chưa triển khai (đặc tả đề xuất)**
- Gán cho xe cả “khu vực phụ trách” (có thể nhiều khu vực), và phạt (ví dụ: tương đương +20km) khi điều xe tự động xếp điểm giao ngoài khu vực.
- Sắp xếp danh sách: chuyển đổi các điểm giao theo “trọng lượng nhiều → ít”, “số thùng nhiều → ít”, “quy đổi nhiều → ít”, “giờ giao sớm → muộn”, “theo khoảng cách” (sắp xếp trong từng cụm vùng).
- Thiết lập chuyển đổi “xe công ty / tuyến trục” theo từng khu vực như Mie (phía nam Yokkaichi)・Mikawa (hiện biểu diễn bằng quy tắc tuyến trục hàng loạt).

#### 9.2.11 Đánh giá khoảng cách cửa hàng・xếp ghép・quyết định điều xe đồng thời　
- Khoảng cách: đường thẳng từ trung tâm×1.3 (`km0`). Trên 100km là xa (vận chuyển tuyến).
- Điều xe đồng thời: điểm giao cùng địa chỉ (hoặc trong 20m) được đặt cùng giờ giao, và nếu xếp lên cùng một xe thì sẽ đi liên tiếp.
- **Dù cùng địa chỉ vẫn tách thành điểm giao khác nhau** (mặc định hiện tại). Việc có gộp hay không xem mục 3.3.
- Chưa triển khai: hiển thị đề xuất “xếp ghép 2 điểm giao cùng hướng trên 1 xe hay chia 2 xe” (đề xuất: hiển thị chênh lệch tổng quãng đường giữa trường hợp cho vào cùng lộ trình và trường hợp xe riêng).

#### 9.2.12 Tối ưu hóa có xét thời gian vận hành・thời gian bị ràng buộc　
**Hiện tại**: Tính thời điểm theo xuất phát 7:00・giờ về tối đa 19:00・tốc độ・thời gian dỡ hàng, và xác định vượt giờ về. Thời gian chờ được cộng vào chi phí với hệ số 0.3.
**Chưa triển khai (đặc tả đề xuất)**
- Thời gian bị ràng buộc (thông báo tiêu chuẩn cải thiện): bị ràng buộc 13 giờ mỗi ngày (kéo dài tối đa 15 giờ), chèn nghỉ 30 phút mỗi 4 giờ lái liên tục vào tính toán thời điểm. Cho phép đặt giờ xuất phát riêng cho từng xe.
- Hạn chế di chuyển đường dài・giao hàng quay lại: phạt “số lần quay đầu” của lộ trình (quãng đường đoạn quay về hướng trung tâm). Phạt khi xếp các điểm giao có góc phương vị (góc nhìn từ trung tâm) lệch nhau nhiều vào cùng một xe.
- **Phương châm học thói quen giao hàng (AI)**: Tích lũy thực tích đã xác nhận xuất hàng (điểm giao×tài xế×thứ tự giao),
  1. Tần suất “tài xế thường phụ trách” theo từng điểm giao → dùng làm ứng viên・ưu tiên cho phân công ban đầu của điều xe tự động.
  2. Số lần “đi liên tiếp” của cặp điểm giao → thưởng “thứ tự quen thuộc” cho đánh giá 2-opt.
  3. Ghi lại chênh lệch của chỉnh sửa thủ công (điểm giao đã đổi từ tự động sang thủ công); điểm giao có cùng chỉnh sửa liên tiếp từ 3 lần trở lên được đề xuất làm ứng viên tài xế cố định (không tự động cố định).
  - Giai đoạn đầu chỉ cần dựa trên thống kê (tần suất) là đủ. Học máy sẽ xem xét sau khi thực tích tích lũy từ nửa năm trở lên.

**Cần xác nhận**: Giờ xuất phát・quy tắc nghỉ・thời gian bị ràng buộc tối đa cho từng tài xế.

#### 9.2.13 Thay đổi thủ công giờ giao chỉ định・thiết lập khung và tính lại　
**Hiện tại**: Giờ giao lấy từ master cửa hàng・bản đồ điểm giao. Không có thay đổi thủ công theo từng ngày (sửa master cửa hàng thì có hiệu lực cho mọi ngày).
**Đặc tả đề xuất**
- Có `day_window_override(ngày giao, điểm giao, bắt đầu, kết thúc, lý do, số đặt lịch)`, cho phép đổi trực tiếp giờ của điểm giao trên màn hình điều xe của ngày đó (nhập khung đã đặt được ở hệ thống đặt lịch bên ngoài: ví dụ “Teresa” (hệ thống đặt lịch của Trung tâm logistics Kuwana của Nippon Access)).
- Khi thay đổi thì đánh giá lại lộ trình của xe đó, nếu trễ thì cảnh báo. Nút “điều xe lại” sẽ tính lại các điểm giao không phải thủ công.
- Giữ cấu trúc có thể hỗ trợ cả nhập CSV đặt lịch (số đặt lịch・điểm giao・ngày giờ).

**Cần xác nhận**: Loại hệ thống đặt lịch và định dạng xuất, độ rộng khung đặt lịch (15 phút/30 phút).

---

### 9.3. Quản lý điểm giao hàng・đặc tả gộp hàng

#### 9.3.1 Master cửa hàng (điểm giao hàng)
Các mục: Chủ hàng／mã cửa hàng／tên cửa hàng／tên nơi giao (tên thống nhất)／tỉnh／khoảng cách km／(dự phòng)／địa chỉ／quận huyện／vĩ độ／kinh độ／bắt đầu giao／kết thúc giao／tài xế cố định
- Mã cửa hàng được đối chiếu sau khi bù số 0 cho đủ số chữ số của từng chủ hàng (Otsuka = 7 chữ số).
- **Tên hiển thị của điểm giao dùng nguyên tên điểm giao trong dữ liệu** (trung thành với từng nhà sản xuất). Tên nơi giao trong master cửa hàng chỉ dùng để tra vị trí・giờ giao・tài xế cố định.
- Điểm giao không có trong master cửa hàng: bổ sung khu vực・quận huyện・vị trí từ địa chỉ (tỉnh・quận huyện) hoặc mã khu vực của dữ liệu nhập. Ô kiểm tra hiển thị “cửa hàng chưa đăng ký”.

#### 9.3.2 Tự động đăng ký điểm giao mới (liên kết CSV・bản đồ)　
**Hiện tại**: Ngay cả điểm giao chưa đăng ký cũng có thể điều xe bằng cách ước tính vị trí từ địa chỉ・mã khu vực của dữ liệu nhập và ghim trên bản đồ điểm giao (tự động liên kết theo độ tương đồng tên). Không tự động thêm vào master.
**Bản đồ điểm giao**: Nhập KML của Google My Maps, chuẩn hóa tên ghim (thay thế tên viết tắt công ty: Nihon Access→Access, Kato Sangyo→Kato, Mitsui Bussan Ryutsu Group/Mitsui RG→Mitsui, Seven-Eleven→SEJ, v.v.), rồi liên kết với điểm giao bằng độ tương đồng theo đơn vị 2 ký tự (hệ số Dice) và sự trùng khớp tên công ty・quận huyện. Cũng có thể liên kết・hủy liên kết bằng tay.
**Đặc tả đề xuất (phần chưa triển khai)**
- Khi nhập, hiển thị mã cửa hàng chưa đăng ký ở danh sách “ứng viên mới”, geocoding địa chỉ (API của Cơ quan Thông tin Địa lý Nhật Bản, v.v.) để gán vĩ độ kinh độ, rồi đăng ký vào master cửa hàng chỉ với một cú nhấp.
- Có thể di chuyển ghim trên bản đồ để sửa vị trí.

#### 9.3.3 Gộp địa chỉ trùng (nayose)
- Khóa địa chỉ: `quận huyện | tên phường/xã (không tính 大字・字・町) + số nhà đầu tiên`. Hấp thụ sự khác biệt ký tự toàn chiều rộng/nửa chiều rộng, cách viết 丁目・番地・号・dấu gạch nối・「の」, và chữ số Hán (〇〜九十).
- **Mặc định là “tách riêng”**: Dù địa chỉ giống nhau, nếu tên điểm giao khác nhau thì là điểm giao khác (ví dụ: Access DY và Access Welcia, ISC7-11 và Mitsui RG 7-11).
- Với điều kiện điều xe “gộp các điểm giao cùng địa chỉ thành một” ＝ ○, các địa chỉ giống nhau được gộp thành một điểm giao (hành vi trước đây). Trong master nayose có thể chỉ định cho từng địa chỉ: “không gộp”, “tách theo công ty”, “tên đại diện”.
- Trong cả hai trường hợp đều thống nhất giờ giao (mục 2.5). Bản in luôn dùng tên đúng như dữ liệu.

#### 9.3.4 Thùng theo nhà sản xuất (nimiyose)
- Ngay cả cùng một điểm giao cũng làm **thùng (dòng) riêng cho mỗi nhà sản xuất (chủ hàng)**. Khóa nội bộ là “tên điểm giao + ký tự phân cách vô hình × số chủ hàng”.
- Trong danh sách, các nhà sản xuất khác nhau của cùng một điểm giao được xếp cạnh nhau, và cũng xem được tổng (quy đổi・trọng lượng).
- Mỗi thùng có thể được phân cho xe khác nhau.

#### 9.3.5 Chuyển đổi tự động／thủ công xếp ghép (nimiyose)　
**Đặc tả đề xuất**
- Giữ `quy tắc xếp ghép(chủ hàng A, chủ hàng B, cho phép/không, điều kiện)` theo từng tổ hợp chủ hàng:
  - `Cho phép tự động xếp ghép`: hai nhà sản xuất của cùng một điểm giao luôn được điều xe tự động lên cùng một xe (coi như một điểm dừng).
  - `Tách riêng`: vì lý do kiểm hàng・lấy hàng, ngay cả cùng điểm giao cũng tách chi tiết・danh sách kiểm hàng theo nhà sản xuất (vẫn được xếp lên cùng một xe).
  - `Xe riêng`: không xếp lên cùng một xe.
- Ghi đè theo từng điểm giao (ví dụ: Trung tâm Kato Sangyo Komaki chỉ Otsuka đi chuyến riêng).
- Khi điều xe tự động, các thùng “cho phép tự động xếp ghép” được gộp thành 1 điểm dừng để solve, còn “tách riêng” thì mỗi thùng là một điểm dừng (thời gian dỡ hàng tính 1 lần + tỷ lệ theo saisu).
- Chứng từ: danh sách theo nhà sản xuất・dành cho nhân viên xe nâng chia theo nhà sản xuất, dành cho tài xế thì gộp theo điểm giao.

**Cần xác nhận**: Tổ hợp chủ hàng nào được phép tự động xếp ghép, các ngoại lệ theo từng điểm giao.

#### 9.3.6 Khác tầng (ví dụ: giao tầng 9)・tách chi tiết theo lấy hàng　
**Hiện trạng**: Điểm giao có “小分け２Ｆ” (chia nhỏ tầng 2) trong tên điểm giao của dữ liệu Otsuka thì là điểm giao khác do tên khác. Các chỉ định tầng khác thì chưa quản lý.
**Đặc tả đề xuất**
- Thêm vào master cửa hàng `tầng giao`・`nơi nhận hàng` (ví dụ: 9F, cửa nhập B1)・`thời gian làm thêm theo tầng`. Điểm giao cùng địa chỉ nhưng khác tầng được coi là điểm dừng khác, và cộng phần thời gian thêm của tầng vào thời gian dỡ hàng.
- Có từ điển đọc tầng・giờ・bắt buộc đến từ ghi chú của dữ liệu nhập (ví dụ: ghi chú 1 của Otsuka “ﾖｯｶｲﾁ ｺﾜｹ10:00ﾋｯﾁｬｸ” – Yokkaichi, chia nhỏ, phải đến trước 10:00).
- Chi tiết theo lấy hàng: chia chi tiết của một điểm giao theo “phân loại lấy hàng” (PL／số lẻ／dải nhiệt độ／tầng) và đưa ra các danh sách kiểm hàng riêng.

**Cần xác nhận**: Điểm giao có chỉ định tầng và cách ghi, thời gian làm thêm.

---

### 9.4. Đặc tả quản lý tồn kho trong kho・phân bổ

#### 9.4.1 Hai loại tồn kho
| Loại | Đối tượng | Nội dung |
|---|---|---|
| Tồn kho theo ngày (tab Tồn kho) | Mọi chủ hàng | Quản lý theo ngày “số thùng nhập kho・số thùng xuất kho (tự động từ thực tích xuất hàng, có thể ghi đè bằng nhập tay)・số PL” của từng chủ hàng. Là cơ sở tính phí lưu kho |
| Tồn kho theo ô vị trí (tab Tồn kho theo ô vị trí) | Otsuka・Sanko・Ace (trừ Sanyo) | Sản phẩm × lô × ô vị trí × số thùng. Khi xác nhận xuất hàng thì trừ phần đã phân bổ |

**Tính tồn kho theo ngày**: `tồn kho trong ngày = tồn kho hôm trước + nhập kho − xuất kho`. Xuất kho là tổng số thùng xuất trong ngày của thực tích xuất hàng (nếu có nhập tay thì dùng giá trị đó).

#### 9.4.2 Master vị trí (ô vị trí)
**Hiện tại**: `ô vị trí, khu vực, loại (PL／số lẻ), sức chứa (PL), thứ tự lấy hàng, ghi chú`. Ô vị trí có thể tạo hàng loạt theo dạng “2F-A-01-1” (tầng-cột-số-tầng kệ), và đánh thứ tự lấy hàng theo thứ tự đã tạo. Với Nestainer 1.1PL 3 tầng thì số tầng là 3, sức chứa là 1. Trong “sơ đồ bố trí” của tồn kho theo ô vị trí, tình trạng sử dụng hiển thị bằng màu.

**Mở rộng sang kho cấu trúc 3 tầng (đặc tả đề xuất)**
```
Vị trí = Tầng(1F/2F/3F) - Dãy(A,B,…) - Cột(01,02,…) - Tầng kệ(1,2,3) - Ô vị trí(vị trí)
```
| Mục | Nội dung |
|---|---|
| floor | 1F／2F／3F |
| aisle (dãy) | Ký hiệu lối đi |
| bay (cột) | Số cột trong dãy |
| level (tầng kệ) | Sàn＝1, tầng nest thứ 2＝2, tầng thứ 3＝3 |
| slot (ô vị trí) | Vị trí trong cột |
| loc_type | PL／số lẻ (rời)／để tạm／để sàn |
| capacity_pl | Sức chứa (PL) |
| pick_seq | Thứ tự lấy hàng (tự động đánh số theo thứ tự ngoằn ngoèo dãy→cột→tầng kệ) |
| zone | Khu vực phân bổ chủ hàng・hạng mục |
| berth | Số bến (cửa xuất) gần nhất |
| x, y | Tọa độ trên sơ đồ bố trí (chồng lên bản vẽ) |

- Bố trí bến: `berth(số, tầng, vị trí, mục đích=nhập hàng/xuất hàng)`. Thứ tự lấy hàng cũng có thể chọn “theo thứ tự gần bến xuất hàng”.
- Tham khảo: Otsuka Retort ở tầng 2F được bố trí phía Y4〜Y7. Các cột Nest từ cạnh băng tải (X2)〜X5, mỗi nhịp có 7 cái theo chiều dọc × 4 cột, khoảng cách giữa các cột là 2.1m (xe nâng quay đầu). Xếp chồng 2 Nest, tính cả sàn là 3 tầng. Hai đảo X2〜X4 của Y4〜Y5 được dùng làm cột để tạm・để sàn.

#### 9.4.3 Thứ tự ưu tiên phân bổ
Với từng dòng chi tiết xuất hàng, lấy lô tồn kho theo thứ tự sau.
1. **Lô chỉ định**: Nếu dữ liệu xuất hàng có lô thì lấy trước từ lô đó (khớp sản phẩm + lô). Việc đối chiếu lô dùng NFKC・loại bỏ dấu cách・chuyển chữ hoa. Phần thiếu thì lấy từ lô khác theo thứ tự dưới đây, hiển thị đỏ là “khác lô” và đưa ra danh sách.
2. **Đơn vị PL và số lẻ** (khi master sản phẩm có số lượng/PL):
   - `phần PL = floor(số lượng ÷ số lượng/PL) × số lượng/PL`, `số lẻ = số lượng − phần PL`
   - Phần PL: ô PL → nếu thiếu thì kệ số lẻ
   - Số lẻ: **ưu tiên kệ số lẻ (đã mở・rời)** → nếu thiếu thì phá ô PL (“phá PL”)
   - Sản phẩm không có số lượng/PL: kệ số lẻ → ô PL
3. Thứ tự trong cùng một loại (FEFO→FIFO): **hạn sử dụng cũ trước** (khi cả hai đều có hạn) → **ngày nhập kho cũ trước** → thứ tự lấy hàng của ô vị trí.
4. Phần thiếu hiển thị trong danh sách là “thiếu tồn kho” (cảnh báo khi xác nhận. Lấy hết phần có).

**Xử lý hạn sử dụng (Otsuka)**: Lô của Otsuka chứa chữ cái và cách đặt khác nhau theo từng sản phẩm, nên **không suy hạn từ lô**. Ghi nhớ “lô + ngày hạn” của dữ liệu xuất hàng thành từ điển `sản phẩm|lô → ngày hạn` và tự động điền hạn của tồn kho theo ô vị trí. Lô không biết thì để trống.

#### 9.4.4 Nhập bảng tồn kho (PDF) của Otsuka và bảng tồn kho sau xuất hàng
- Kéo thả PDF “phiếu chỉ thị kiểm kê” của Otsuka để nhập. Phân tích trực tiếp văn bản PDF (hỗ trợ FlateDecode, phông UTF-16BE), đọc “tồn đầu・nhập・xuất・tồn・PL・K・S” theo tọa độ X của cột. Cũng đọc cả ngày giờ xuất (ví dụ 2026/11/04 09:26).
- Khi nhập, **thay thế tồn kho theo ô vị trí của Otsuka bằng nội dung bảng tồn kho**.
- **Xử lý ngày giờ xuất** (ngăn tính trùng):
  - Xuất hàng có ngày giao từ ngày xuất trở về trước → đã được trừ trong bảng tồn kho nên dù xác nhận xuất hàng cũng không trừ khỏi tồn kho theo ô vị trí (ghi “xuất (đã phản ánh vào bảng tồn kho)”).
  - Xuất hàng có ngày giao sau ngày xuất đã được xác nhận trước khi nhập → khi nhập sẽ phân bổ lại theo lô chỉ định của dữ liệu xuất hàng.
  - Nhập kho: ngày nhập trước ngày xuất → đã có trong bảng tồn kho nên không đăng ký. Đúng ngày xuất → chỉ coi là “đã có” khi trong mục “nhập” của bảng tồn kho có cùng lô với số thùng bằng hoặc lớn hơn, nếu không thì đăng ký như hàng nhập sau khi xuất bảng.
- **Bảng tồn kho sau xuất hàng**: Xuất PDF tồn kho đã trừ xuất hàng của ngày giao (nếu đã xác nhận thì phân bổ đã xác nhận, nếu chưa xác nhận thì phân bổ dự kiến) theo cùng định dạng với bảng tồn kho của Otsuka (theo sản phẩm・lô, tồn đầu→xuất→tồn, tổng theo hạng mục).

#### 9.4.5 Nhập kho・dự kiến nhập hàng
- Bảng nhập kho: chủ hàng・sản phẩm・ô vị trí・số thùng・hạn sử dụng・lô・ngày nhập kho. Nút “Trống” điền ô PL trống nếu từ 1PL trở lên, hoặc kệ số lẻ của cùng sản phẩm (nếu không có thì kệ số lẻ trống) nếu là số lẻ. Với dòng ô vị trí để trống thì chia theo số lượng/PL và tự động gán.
- Kéo thả CSV dự kiến nhập hàng của Otsuka (tên trung tâm nhập hàng・số thùng dự kiến nhập・số rời dự kiến nhập・số lượng/thùng・lô・ngày giao) và dữ liệu nhập xuất kho (phân loại giao dịch kho・mã logistics・số lượng kiện・lô・ngày hạn・ngày kế toán kho) để nhập. Loại trừ doanh thu (phân loại 11), và coi dòng có tên giao dịch chứa “入／仕入／返品” (nhập／mua vào／trả hàng) là nhập kho. Loại trừ các kho khác kho Chiaki (Kho Lac Chiaki Retort／Lac Chiaki Retort).
- Nếu đã có ô vị trí đang để cùng sản phẩm・cùng lô thì nhập vào đó.
- Khi đăng ký có kiểm tra tính trùng (mục 4.4).

#### 9.4.6 Phân tích ABC và chỉ thị xếp kệ　
**Đặc tả đề xuất**
- Từ thực tích xuất hàng của kỳ tổng hợp (mặc định: 90 ngày gần nhất), tổng hợp theo từng sản phẩm `số thùng xuất`・`số lần xuất (số dòng chi tiết)`・`số ngày xuất`.
- Phân loại ABC (tỷ lệ cấu thành lũy kế của số lần xuất): A＝đến top 70%, B＝70〜90%, C＝90〜100%.
- Gán cho ô vị trí “hạng khoảng cách” (độ gần bến xuất hàng: gần＝1〜xa＝3), khuyến nghị hàng A＝hạng 1 (phía trước), B＝2, C＝3.
- Khi nhập dữ liệu dự kiến nhập kho, từ phân loại ABC của sản phẩm và số PL cần thiết, **tự động đưa ra ô vị trí khuyến nghị (chỗ trống)**: ① ô vị trí liền kề cùng sản phẩm・cùng lô → ② ô PL trống có hạng khoảng cách phù hợp ABC (theo thứ tự lấy hàng nhỏ trước) → ③ để tạm. Xuất phiếu chỉ thị xếp kệ (PDF: sản phẩm・lô・thùng・số PL・ô vị trí khuyến nghị theo thứ tự dự kiến nhập hàng).
- Mỗi tháng một lần, đưa ra “ứng viên đổi vị trí” là các chỗ lệch giữa ô vị trí hiện tại và khuyến nghị ABC (ví dụ hàng A nhưng nằm sâu bên trong).

**Cần xác nhận**: Tiêu chí ABC (số lần hay số thùng), kỳ, cách đặt hạng khoảng cách.

#### 9.4.7 Truy xuất nguồn gốc・lịch sử nhập xuất kho　
**Hiện tại**: Nhập mã sản phẩm (mã rút gọn・mã logistics đều được) thì hiển thị lịch sử nhập xuất kho của sản phẩm đó (nhập kho・xuất kho・kiểm kê・nhập xuất của bảng tồn kho・dự kiến xuất hàng) theo thứ tự ngày. Khi xác nhận xuất hàng, ghi lại điểm giao・tài xế・ô vị trí・lô・thùng.
**Đặc tả đề xuất (bổ sung)**
- Truy vết theo lô chỉ định: tìm bằng số lô “lô này đã xuất khi nào・đi đâu・bao nhiêu thùng”. Xuất CSV danh sách điểm giao để thu hồi (recall).
- **Đăng ký hư hỏng**: `damage(ngày giờ, chủ hàng, sản phẩm, lô, ô vị trí, thùng, phân loại＝hỏng/bẩn/sai số lượng/hết hạn, nguyên nhân＝bốc xếp/vận chuyển/lúc nhập hàng/không rõ, trách nhiệm＝công ty/hãng vận tải/chủ hàng, yêu cầu bảo hiểm＝cần/không cần, ảnh, ghi chú)`. Khi đăng ký thì trừ khỏi tồn kho theo ô vị trí và để lại trong lịch sử di chuyển là “hư hỏng”. Với các mục cần yêu cầu bảo hiểm thì xuất danh sách・số tiền (đơn giá sản phẩm×thùng) hằng tháng.

**Cần xác nhận**: Loại bảo hiểm và các mục cần cho yêu cầu bồi thường, cách giữ đơn giá sản phẩm.

---

### 9.5. Đặc tả tính cước・quản lý master

#### 9.5.1 Hệ biểu phí giao hàng theo từng chủ hàng

| Chủ hàng | Phương thức (deliv) | Công thức (cho từng dòng chi tiết) | Đơn giá hiện tại |
|---|---|---|---|
| Sanko | Thùng theo khu vực | `số thùng × đơn giá khu vực (tỉnh)` | Aichi 42 yên・Gifu 43 yên・Mie 50 yên |
| Sanyo | Quy đổi | `số quy đổi × đơn giá` | Quy đổi 1＝75 yên |
| Ace | Hạng | `số thùng × đơn giá theo hạng・theo khu vực`. Hạng được xác định theo saisu 1 thùng của sản phẩm | Bảng dưới |
| Otsuka | Biểu cước theo trọng lượng | Tra biểu cước theo tổng trọng lượng của từng điểm giao (mục 5.2) | Hệ số 1.1・mức cắt 12t |
| (Chung) | Saisu／thùng | `saisu×đơn giá`／`thùng×đơn giá` | — |

**Bảng hạng của Ace** (nếu saisu của 1 thùng từ giá trị đó trở lên thì thuộc hạng tương ứng. Dòng càng dưới càng được ưu tiên)

| Hạng | Saisu (từ) | Aichi | Gifu | Mie |
|---|---|---|---|---|
| D | 0 | 11.9 | 12.6 | 13.5 |
| B | 0.49 | 24.0 | 25.4 | 27.2 |
| A | 0.63 | 35.4 | 38.0 | 40.1 |
| C | 1.46 | 70.7 | 76.2 | 81.4 |

- Dòng chuyển cho nhà thầu “thu phí giao hàng ×” trong phân nhà thầu thì phí giao hàng 0 yên.
- Kiểm tra: sản phẩm chưa đăng ký／chưa đặt saisu／nhà thầu chưa đăng ký／mã khu vực chưa đăng ký／chưa đặt khoảng cách／không có trọng lượng／ngoài biểu cước／không có đơn giá／saisu mặc định／cửa hàng chưa đăng ký.

#### 9.5.2 Otsuka: biểu cước theo trọng lượng (liên kết mã khu vực khoảng cách toàn quốc)
- **Đơn vị**: Tổng trọng lượng (kg) theo từng `chủ hàng | điểm giao | xe công ty hay xe nhà thầu`.
- **Khoảng cách**: Mã khu vực của dữ liệu nhập (mã tổ chức tự quản địa phương toàn quốc, 5 chữ số) → vĩ độ kinh độ của tòa thị chính quận huyện → khoảng cách đường thẳng từ nơi xuất phát (Ichinomiya-shi Tanyo-cho Itsukaichiba Aza Tenjo 109: 35.250492, 136.838181) × 1.3. Nếu có bảng ghi đè khoảng cách theo mã khu vực thì ưu tiên bảng đó. Nếu không có mã khu vực thì dùng khoảng cách km của master cửa hàng.
- **Biểu cước**: Hàng = dải trọng lượng (từ〜đến), cột = dải khoảng cách (từ〜đến), giá trị = số tiền. Tra theo dải “từ” mà trọng lượng・khoảng cách rơi vào. Ngoài phạm vi bảng là “ngoài biểu cước”.
- **Trọng lượng cắt**: Khi tổng trọng lượng > 12,000kg thì `số tiền của 12t × số lần + số tiền của trọng lượng còn lại` (ví dụ: 13t＝12t＋1t).
- **Hệ số**: `phí giao hàng = round(cước cơ bản × 1.1)` (làm tròn đến yên). Hiển thị cơ sở tính (“12t ○ yên×1＋1,000kg ○ yên ×1.1 ＝ ○ yên (○km)”) trong chi tiết.
- Biểu cước được nhập từ Excel.

#### 9.5.3 Tự động cộng dồn cước theo hạng mục (dược phẩm・đồ uống・NC・retort, v.v.)　
**Quy định biểu cước Otsuka do bên đặt hàng đưa ra** (quy tắc tính đang vận hành riêng bằng Excel. Chưa có trong bản thử nghiệm)
| Điều kiện | Cách tính |
|---|---|
| Chỉ OS-1 của mã chủ hàng NC・FD・KK | Biểu cước 95% × 1.1 |
| Mikawa | Biểu cước 100% × 1.1 × 1.1 |
| Terumo | Biểu cước 100% × 1.1. **Tính riêng, không cộng dồn với hàng khác** |
| Ngoài các trường hợp trên | Biểu cước 100% × 1.1 |
| Trọng lượng | Trường hợp 13t thì tính 12t＋1t |
| Khoảng cách | Tham chiếu mã khu vực chung toàn quốc (mã quận huyện) |
| Nơi xuất phát | Aichi-ken Ichinomiya-shi Tanyo-cho Itsukaichiba Aza Tenjo 109 |
| Biểu cước | Master mức sàn 90〜110% (có bảng theo từng tỷ lệ) |

**Đặc tả đề xuất**
- Master `nhóm cước`: `(mã chủ hàng, phân loại hạng mục/điều kiện sản phẩm, điều kiện khu vực, tỷ lệ biểu cước %, hệ số bổ sung, cờ tính riêng)`.
- Quy trình tính:
  1. Phán định nhóm cước cho từng chi tiết (mã chủ hàng＝chủ hàng bán FD/NC/KK, phán định OS-1 theo tên sản phẩm・mã sản phẩm, phán định Mikawa theo khu vực của điểm giao, phán định Terumo theo chủ hàng・sản phẩm).
  2. Cộng trọng lượng theo `điểm giao × xe công ty/nhà thầu × nhóm cước (nhóm có cờ tính riêng chỉ trong nhóm đó)`. Giữa các nhóm không có cờ tính riêng, **nếu cùng điểm giao thì cộng dồn trọng lượng để tra biểu cước, rồi chia số tiền theo tỷ lệ trọng lượng** (cần xác nhận: sau khi cộng dồn thì nhân từng tỷ lệ, hay cộng dồn riêng theo từng tỷ lệ).
  3. `số tiền = round(biểu cước(tỷ lệ %) × hệ số)`.
- Tỷ lệ・hệ số theo từng hạng mục như dược phẩm・đồ uống・NC・retort có thể tăng thêm trong cùng master.

**Cần xác nhận**: Cách cộng dồn và chia theo tỷ lệ, phạm vi “Mikawa” (có phải Tây Mikawa・Đông Mikawa ở mục 2.10 không), khóa phán định OS-1.

#### 9.5.4 Loại trừ giao hàng lẻ・thanh toán riêng　
**Hiện trạng**: Có thể chuyển sang vận chuyển tuyến bằng phân nhà thầu (Lac Yamato-bin→vận chuyển tuyến), nhưng chưa có chức năng loại khỏi tính cước hoặc thanh toán riêng.
**Đặc tả đề xuất**
- Ô chọn `giao lẻ` ở chi tiết hoặc điểm giao. Phán định: ① mã nhà thầu là nhà thầu giao lẻ (Yamato-bin, v.v.) ② tổng của điểm giao từ ngưỡng trở xuống (ví dụ: trọng lượng 30kg trở xuống hoặc 3 thùng trở xuống, đặt theo từng chủ hàng) ③ đánh dấu thủ công.
- Dòng giao lẻ bị loại khỏi cước thông thường (biểu cước・quy đổi, v.v.) và tính riêng bằng `bảng cước giao lẻ(chủ hàng, kích cỡ/dải trọng lượng, khu vực, đơn giá)`.
- Trên hóa đơn ghi thành một dòng riêng là “phí giao hàng lẻ”. Xuất bảng kê chỉ gồm giao lẻ (điểm giao・số kiện・trọng lượng・số tiền).

**Cần xác nhận**: Tiêu chí xác định giao lẻ, bảng cước, đối tượng gửi hóa đơn.

#### 9.5.5 Hiển thị theo thời gian thực cước・số tiền dự kiến thanh toán khi xác nhận điều xe　
**Hiện tại**: Tính phí giao hàng (thu) cho từng chi tiết, tổng hợp hằng tháng ở tab Thanh toán. Có thể xem tổng phí giao hàng theo từng xe ở phần tổng hợp. Chưa có số tiền dự kiến thanh toán (chi trả cho xe thuê ngoài・nhà thầu tuyến trục).
**Đặc tả đề xuất**
- Hiển thị theo thời gian thực “dự kiến thu (từ chủ hàng)”, “dự kiến chi (cho nhà thầu)”, “chênh lệch” cho từng xe trong danh sách・bảng.
- Chi: `master cước chi trả(nhà thầu/xe, phương thức＝cố định mỗi chuyến/đơn giá km/đơn giá thùng/% biểu cước, đơn giá)`. Áp dụng cho tuyến trục・vận chuyển tuyến・spot・linker.
- Tính lợi nhuận gộp theo ngày・tháng.

#### 9.5.6 Phí lưu kho・phí nhập xuất kho・thanh toán
| Chủ hàng | Phương thức phí lưu kho | Đơn giá | Phí nhập xuất kho | Khác |
|---|---|---|---|---|
| Sanko | 3 kỳ | 5 yên/thùng | Nhập kho 5 yên・xuất kho 5 yên | Chi phí cố định “phí công việc kiểm hàng, v.v.” 208,000 yên, phí tuyến trục 87,000 yên |
| Sanyo | PL cuối tháng | 1,800 yên/PL | 7.5 yên・7.5 yên | — |
| Ace | Thùng cuối tháng | (0) | 0 | — |
| Otsuka | Cố định | 300 tsubo × 3,450 yên | 5.5 yên・5.5 yên | — |

- **3 kỳ**: Số thùng của `(tồn cuối tháng trước + nhập kho ngày 1〜10) + (tồn cuối ngày 10 + nhập kho ngày 11〜20) + (tồn cuối ngày 20 + nhập kho ngày 21〜cuối tháng)` × đơn giá.
- Thùng cuối tháng＝số thùng tồn cuối tháng, PL cuối tháng＝số PL được nhập sau cùng trong tháng, cố định＝số lượng cố định (tsubo).
- `phí nhập kho = số thùng nhập kho trong tháng × đơn giá`, `phí xuất kho = số thùng xuất kho trong tháng × đơn giá`. Phí giao hàng＝tổng phí giao hàng của thực tích xuất hàng. Thuế suất 10%.

---

### 9.6. Đặc tả chứng từ・giao diện bên ngoài

#### 9.6.1 Đặc tả CSV nhập
- Tự động nhận diện mã hóa ký tự (UTF-8 BOM／Shift_JIS (CP932)), CSV／TSV／Excel (xlsx/xls).
- Xác định chủ hàng: nếu tên tệp chứa ký tự “chuỗi có trong tên tệp nhập” của master chủ hàng thì là chủ hàng đó. Nếu không có, nhưng có dạng dữ liệu xuất hàng của Otsuka (các cột như phân loại giao dịch kho・mã logistics) thì là Otsuka. Cũng có thể chỉ định bằng cách thả vào khung của từng công ty.
- **Phân loại theo ngày giao**: Chia theo ngày bằng cột ngày giao của dữ liệu (Sanyo＝ngày đến, Otsuka＝ngày giao hàng) và lưu. Ngày trên màn hình là ngày giao. Không nhập vào ngày đã xác nhận xuất hàng.
- Khi nhập tệp khác cho cùng ngày giao・cùng chủ hàng thì xác nhận “có thêm vào không?”, và không chồng các dòng giống nhau.
- Các cột được chỉ định bằng **số cột (bắt đầu từ 1) của master chủ hàng**:

| Mục | Sanko | Sanyo | Ace | Otsuka |
|---|---|---|---|---|
| Dòng bắt đầu dữ liệu | 2 | 3 | 2 | 2 |
| Mã cửa hàng | 8 | 6 | 6 | 28 (mã điểm giao, bù số 0 đủ 7 chữ số) |
| Tên cửa hàng | 9 | 7 | 7 | 29＋30 (tên điểm giao 1＋2) |
| Mã sản phẩm | 24 | —(tổng theo cửa hàng) | 34 | 41 (mã logistics, bù số 0 đủ 8 chữ số) |
| Tên sản phẩm | — | — | — | 44 |
| Số lượng | 26 | 11 | 39 | 48 (số lượng kiện) |
| Quy đổi | — | 13 | — | — |
| Trọng lượng | — | 10 | — | 73 |
| Địa chỉ | 62＋64 | 2＋8 | — | 33＋34 |
| Mã khu vực | — | — | — | 32 |
| Kích thước ngoài (3 cột) | — | — | — | 69〜71 |
| Mã nhà thầu | — | — | — | 17 |
| Ngày giao | — | 4 (ngày đến) | — | 8 (ngày giao hàng) |
| Lô／ngày hạn | — | — | — | 54／55 |
| Lọc 1 | — | — | Cột 1＝“売上” (doanh thu) | Cột 13 (phân loại giao dịch kho)＝11 |
| Lọc 2 | — | — | — | Cột 52 (tên kho 1)＝ラック千秋倉庫レトルト,ラック千秋レトルト |

- Otsuka dùng cùng bố cục và cũng hỗ trợ trường hợp mã thiếu số 0 ở đầu (dạng EK016), ký hiệu ngày “2026/11/10”, và mã nhà thầu thiếu mã văn phòng (2313). Với tệp có cột 55 là “sub-lot” thì coi ngày hạn là để trống.
- Trung tâm Kato Sangyo Yokkaichi・Komaki・Kasugai (Otsuka) được phân vào xe giao chung trụ sở chính ngay tại thời điểm nhập.

#### 9.6.2 Chứng từ (xuất PDF)
Chọn chứng từ trong hộp thoại in rồi lưu thành PDF (cũng tạo được PDF trong môi trường không dùng được chức năng in của trình duyệt). Vì từng trang được chuyển thành ảnh rồi dán vào, nên ngay cả bảng dài cũng không bị cắt bên phải・bên dưới. Dòng tiêu đề của bảng được lặp lại ở mỗi trang. Không bị ảnh hưởng bởi vị trí cuộn màn hình.

| Chứng từ | Nội dung |
|---|---|
| Dành cho nhân viên xe nâng (theo nhà sản xuất・1 tờ) | Với từng nhà sản xuất, đưa điểm đến theo từng xe (thứ tự・tên điểm giao・thùng) vào 1 tờ. Tổng quy đổi・tối đa・tỷ lệ xếp・số thùng của từng xe. Khi dài thì thu nhỏ để vừa 1 tờ |
| Danh sách theo nhà sản xuất | Danh sách theo từng nhà sản xuất cho biết điểm giao → xe phụ trách (không ghi giờ đến・mã cửa hàng・giờ chỉ định) |
| Bảng điều xe (theo từng xe) | Thứ tự giao・điểm giao・địa chỉ・thùng・quy đổi・trọng lượng theo từng xe |
| Chi tiết xếp hàng | Chi tiết sản phẩm theo từng xe・từng điểm giao |
| Tuyến trục・xe giao chung trụ sở chính | Điểm giao・giờ chỉ định・ô đóng dấu nhận hàng theo từng nhà thầu tuyến trục |
| Chưa điều xe | Danh sách điểm giao chưa điều xe |
| Tổng hợp | Số điểm・thùng・quy đổi・trọng lượng theo từng xe |
| Bảng tồn kho sau xuất hàng (Otsuka) | Mục 4.4 |
| Danh sách lấy hàng | Lấy hàng tổng theo thứ tự ô vị trí (hiển thị lô・lô chỉ định/khác lô) |

- Tên điểm giao trên bản in **đúng như dữ liệu** (không gộp nayose). Xe giao chung trụ sở chính hiển thị là không giới hạn cỡ xe・tải trọng.
- Danh sách kiểm hàng cho tài xế: Theo từng xe・từng điểm giao gồm “sản phẩm・lô・thùng・ô đánh dấu・ô chữ ký nhận”. Việc tách theo nhà sản xuất hay cộng dồn tuân theo quy tắc xếp ghép ở mục 3.5.

#### 9.6.3 Theo dõi nhập thực tích・đổi ngày giao・hủy　
**Hiện trạng**: Khi xác nhận xuất hàng thì lưu thực tích xuất hàng. Có thể hủy xác nhận (hoàn lại thực tích và tồn kho theo ô vị trí). Số phiếu chưa được lưu.
**Đặc tả đề xuất**
- Khi nhập, lưu số phiếu・số dòng phiếu, và `khóa chi tiết = chủ hàng + số phiếu + số dòng phiếu`.
- Khi nhập lại (dữ liệu hiệu chỉnh), xác định chênh lệch theo cùng khóa chi tiết:
  - Đổi số lượng → ghi chênh lệch, cập nhật điều xe・phân bổ (nếu đã xác nhận thì đăng ký xuất/hoàn lại phần chênh lệch).
  - Đổi ngày giao → xóa khỏi ngày giao cũ và chuyển sang ngày giao mới. Để lại lịch sử “di chuyển” ở cả hai ngày.
  - Hủy (không có trong dữ liệu mới・phân loại hủy) → đặt chi tiết sang trạng thái “hủy”, loại khỏi điều xe, nếu đã xác nhận thì hoàn lại tồn kho.
- `lịch sử thay đổi chi tiết(khóa chi tiết, ngày giờ, phân loại＝thêm/đổi số lượng/đổi ngày/hủy, giá trị cũ, giá trị mới, tệp nhập)`.
- Nhập CSV thực tích (hoàn tất giao hàng・thiếu hàng・trả hàng) để gắn thực tích theo từng phiếu.

**Cần xác nhận**: Cột số phiếu của từng chủ hàng, định dạng dữ liệu hủy・hiệu chỉnh.

---

### 9.7. Thiết kế dữ liệu・danh sách master・mã triển khai

#### 9.7.1 Cấu trúc bản thử nghiệm hiện tại
- Ứng dụng Web 1 trang (HTML＋JavaScript, ghép thành 1 tệp khi build). Dữ liệu được lưu vào cơ sở dữ liệu dành cho artifact của Claude (kiểu tài liệu・collection/ID tài liệu).
- Thư viện bên ngoài: SheetJS (đọc ghi Excel), html2pdf.js 0.10.1 (tạo PDF). Bản đồ là SVG tự làm (kèm GeoJSON ranh giới quận huyện・đường).
- **Khuyến nghị khi đưa vào thực tế**: RDB (PostgreSQL, v.v.) ＋ máy chủ API ＋ xác thực. Chuyển thiết kế logic bên dưới thành bảng.

| Tệp | Vai trò |
|---|---|
| shell.html | Khung màn hình・CSS (sáng/tối) |
| engine.js | Công cụ tính toán: phân tích dòng nhập, saisu・quy đổi・trọng lượng, phí giao hàng, biểu cước, khoảng cách mã khu vực, quy tắc tuyến trục, khóa địa chỉ |
| solver.js | Điều xe tự động: đánh giá lộ trình, phương pháp chèn, 2-opt, solve, cải thiện |
| pins.js | Phân tích bản đồ điểm giao (KML), phân tích ô mô tả ghim, liên kết với điểm giao |
| app.js | Quản lý trạng thái・DB, xe, dữ liệu theo ngày, phán định phân loại, nayose, nhập, điều xe tự động, xác nhận xuất hàng, tính tồn kho・thanh toán, nhập master |
| views.js | Các màn hình nhập・chi tiết xếp hàng・thực tích・tồn kho・thanh toán |
| board.js | Màn hình điều xe (danh sách・bảng・phân vùng・kéo thả) |
| map.js | Bản đồ của màn hình điều xe |
| print.js | Chứng từ và tạo PDF |
| loc.js | Tồn kho theo ô vị trí: phân bổ, nhập kho, phân tích PDF bảng tồn kho, bảng tồn kho sau xuất hàng, lịch sử |
| master.js | Màn hình master・cài đặt |
| main.js | Sự kiện・khởi động |
| build.sh | Build ghép (shell.html＋các JS trên thành 1 tệp HTML) |
| test/*.js | Kiểm thử tự động bằng Puppeteer (kiểm chứng bằng bản sao dữ liệu thực) |

#### 9.7.2 Danh sách dữ liệu (đơn vị lưu trữ)

| Collection/tài liệu | Nội dung | Các mục chính |
|---|---|---|
| master/config | Toàn bộ cài đặt | general (số chia saisu 27,800,000・quy đổi 1.72・thuế suất), owners (chủ hàng), vtypes (cỡ xe), vehicles (xe), vendors (phân nhà thầu), trunkRules (tuyến trục hàng loạt), ranks・rankRegions (hạng Ace), areaPrice (đơn giá khu vực), dispatch (điều kiện điều xe), districts (ghi đè khoảng cách mã khu vực), places (điểm đại diện tên địa danh), prefs (điểm đại diện tỉnh), nayose (chỉ định nayose), pinLinks (liên kết ghim thủ công) |
| master/stores-n | Master cửa hàng (lưu chia nhỏ) | Chủ hàng, mã cửa hàng, tên cửa hàng, tên nơi giao, tỉnh, khoảng cách km, —, địa chỉ, quận huyện, vĩ độ, kinh độ, bắt đầu giao, kết thúc giao, tài xế cố định |
| master/products-n | Master sản phẩm | Chủ hàng, mã sản phẩm, tên sản phẩm, đơn vị, —, dài, rộng, cao, saisu trực tiếp, số quy đổi, kg/thùng, số lượng/PL |
| master/tariff-0 | Biểu cước | Dải trọng lượng×dải khoảng cách×số tiền |
| master/jis-0 | Mã khu vực | Mã 5 chữ số, tỉnh, quận huyện, vĩ độ, kinh độ |
| master/pins-0 | Bản đồ điểm giao | Layer, tên, vĩ độ kinh độ, mô tả |
| master/locs-0 | Master ô vị trí | Ô vị trí, khu vực, loại, sức chứa PL, thứ tự, ghi chú |
| master/meta | Số lượng lưu・ngày giờ cập nhật | |
| dayraw/{ngày giao}_{số chủ hàng} | Chi tiết nhập (theo ngày giao) | store, storeName, item, qty, kanzanD, weightD, vendor, saiD, itemName, addr, district, date, lot, lbbd |
| days/{ngày giao} | Điều xe của ngày đó | assign (điểm giao, người phụ trách, cờ thủ công), orders (thứ tự thủ công theo từng xe), files (tên tệp đã nhập), confirmed, alloc (kết quả phân bổ: chủ hàng, sản phẩm, ô vị trí, thùng, hạn, ngày nhập kho, ID tồn kho, loại, người phụ trách, điểm giao, lô, đã phản ánh vào bảng tồn kho) |
| actual/{ngày giao}_{số chủ hàng} | Thực tích xuất hàng | dest, area, store, item, itemName, unit, qty, saiU, sai, kanzan, rank, weight, fee, car, who |
| inv/{năm tháng} | Tồn kho theo ngày | Chủ hàng→tháng trước (thùng・PL)・theo từng ngày (nhập kho・ghi đè xuất kho・PL) |
| bill/{năm tháng} | Phần nhập tay của thanh toán | Số tiền điều chỉnh theo từng chủ hàng, v.v. |
| stock/o{số chủ hàng} | Tồn kho theo ô vị trí | [ID tồn kho, sản phẩm, ô vị trí, thùng, hạn sử dụng, ngày nhập kho, lô, rời] |
| zairep/o{số chủ hàng} | Bảng tồn kho của Otsuka (kết quả phân tích PDF) | meta (ngày kiểm kê・ngày giờ xuất), items (tồn đầu/nhập/xuất/tồn/PL/K/S theo sản phẩm・lô) |
| lotbbd/o{số chủ hàng} | Từ điển lô→ngày hạn | `sản phẩm|lô` → ngày hạn |
| moves/{ngày} | Lịch sử nhập xuất kho | [ngày giờ, phân loại (nhập kho/xuất kho/hủy xuất kho/kiểm kê/xuất kho (đã phản ánh vào bảng tồn kho)/hư hỏng…), chủ hàng, sản phẩm, ô vị trí, thùng, hạn, ghi chú] |

#### 9.7.3 Thiết kế bảng logic cho bản chính thức (khuyến nghị)

```
tenant(id, name)                                   -- thực phẩm/dược phẩm
user(id, name, email) / user_tenant(user_id, tenant_id, role)
owner(id, tenant_id, name, bill_to, deliv_method, deliv_price, store_mode, store_price,
      in_fee, out_fee, fixed_fee, fixed_name, fixed_qty, trunk_price, tariff_mult, tariff_split_kg,
      trunk_by_vendor, item_pad, store_pad, deem_sai, deem_kg, est_sai_per_kg, sai_mm3, file_keys, mix_group)
owner_import_map(owner_id, field, col_no, filter_values)       -- ánh xạ cột
store(id, owner_id, store_code, name, dest_name, pref, city, address, lat, lng, km,
      win_start, win_end, fixed_driver, floor, receiving_point, max_t, min_t, note)
product(id, owner_id, item_code, name, unit, len, wid, hgt, sai_direct, kanzan, kg, pl_qty, abc)
vehicle_type(code, kanzan, max_sai, max_kg)
vehicle(id, driver, type, company, car_no, max_kz, max_sai, max_kg, use_auto, no_limit,
        category(định kỳ/spot/linker), priority, areas, fixed_cost, spot_rate, top_order)
vendor(owner_id, code, name, assign_to, charge_flag, small_lot_flag)
trunk_rule(id, owner_id, pref, city, name_keywords, trunk_to, seq)
mix_rule(owner_a, owner_b, mode(tự động xếp ghép/tách riêng/xe riêng), store_id)
tariff(id, name, rate_pct) / tariff_cell(tariff_id, w_lo, w_hi, d_lo, d_hi, amount)
fare_group(id, owner_id, cond_owner_code, cond_item, cond_area, tariff_rate, mult, standalone)
small_lot_rate(owner_id, size_band, area, price)
district(code, pref, city, lat, lng, km_override, src)
region(pref, region, city)                                    -- phân vùng
location(code, floor, aisle, bay, level, slot, type, capacity_pl, pick_seq, zone, berth, x, y, dist_rank)
berth(no, floor, x, y, purpose)
shipment_line(id, tenant_id, owner_id, deliv_date, slip_no, slip_line, store_code, store_name, item_code,
              qty, kanzan, weight, sai, vendor_code, lot, bbd, address, district, status, import_file)
shipment_change(line_id, at, kind, old, new, file)
day_plan(deliv_date, confirmed, confirmed_at)
assignment(deliv_date, dest_key, driver, manual)
route_order(deliv_date, driver, seq, dest_key)
window_override(deliv_date, dest_key, start, end, reason, reserve_no)
stock_lot(id, owner_id, item_code, location, qty, bbd, in_date, lot)
allocation(deliv_date, line_id, stock_lot_id, qty, kind, covered_by_report)
stock_move(id, at, kind, owner_id, item_code, location, qty, bbd, lot, note)
lot_bbd(owner_id, item_code, lot, bbd)
inventory_report(owner_id, stocktake_date, printed_at, file) / inventory_report_line(...)
damage(id, at, owner_id, item_code, lot, location, qty, kind, cause, liable, insurance, photo, note)
daily_stock(owner_id, date, in_qty, out_override, pl)
actual(deliv_date, line_id, driver, car, fee)
bill_adjust(owner_id, month, item, amount)
```

#### 9.7.4 Logic chính (trích đoạn mã triển khai)
Các đoạn mã dưới đây mô tả logic cốt lõi.

**Áp dụng saisu (engine.js `productSai`)**
```js
if (direct !== "") return num(direct);                         // saisu nhập trực tiếp
if (L>0 && W>0 && H>0) return L*W*H / (owner.saiMm3 || 27800000); // kích thước ngoài
if (kz !== "") return kz * 1.72;                                // quy đổi
if (kg>0 && owner.estSaiPerKg>0) return kg * owner.estSaiPerKg;  // ước tính từ trọng lượng
return owner.deemSai;                                           // mặc định
```

**Biểu cước Otsuka (engine.js `tariffCalc`)**
```js
const S = owner.tariffSplitKg /*12000*/, M = owner.tariffMult /*1.1*/;
if (S > 0 && w > S) { const n = Math.floor(w / S), rem = w - n * S;
  base = tariffBase(tf, km, S) * n + (rem > 0 ? tariffBase(tf, km, rem) : 0); }
else base = tariffBase(tf, km, w);      // ô của dải “từ” theo dải trọng lượng・dải khoảng cách
fee = Math.round(base * M);
```

**Đánh giá lộ trình・điều xe tự động (solver.js)**: Như mã giả ở các mục 2.6・2.7. Hằng số `DETOUR_KM = 8`, `DETOUR_PER_SAI = 1.0`, giá trị đánh giá `(km thêm + 0.5) / (saisu + 8)`, ngưỡng chấp nhận cải thiện 0.3km (thay thế 2km), số lần cải thiện 30, 2-opt 40 lần.

**Phân bổ (loc.js `allocate`)**: Như mục 4.3.

**Khóa địa chỉ (engine.js `addrKey`)**: Như mục 3.3.

#### 9.7.5 Ví dụ nghiệp vụ phục vụ kiểm thử nghiệm thu
- 8178 (The Bon Curry, 02407743): Phân bổ từ lô chỉ định 2027078 của dữ liệu xuất hàng (không phải 202704G của FEFO).
- 8108 (02407376): Sau khi nhập bảng tồn kho (xuất 11/4 9:26, 202708H 30 thùng), phần giao ngày 11/4 đã được phản ánh trong bảng tồn kho nên không trừ, chỉ trừ 18 thùng của 11/5 thành 12 thùng.
- 8391 (02407805): Dự kiến nhập hàng 202801C 288 thùng nằm trong phần nhập của bảng tồn kho nên không đăng ký (863 thùng).
- 8565 (02408025): 202708D 40 thùng nhập sau khi xuất bảng tồn kho thì đăng ký (sau xuất hàng 11/6 còn 82 thùng).
- CSV dạng shipment của Otsuka (173 dòng giao ngày 11/10): Đối chiếu mã nhà thầu “2313”, “3800”, v.v. với 052313・053800, phân thành Sagitomi Transport 123・Chubu Transport 97・Enshu Truck 60・xe giao chung trụ sở chính 41・xe công ty 383 thùng.
- Xe giao chung trụ sở chính: không giới hạn cỡ xe・tải tối đa.
- Dù cùng địa chỉ nhưng khác tên thì là điểm giao khác (“ISC７－１１常温愛知センター” và “三井ＲＧ㈱７－１１愛知Ｃ” là khác nhau, giờ giao thống nhất 7:00〜10:00).

---

### 9.8. Yêu cầu phi chức năng (đề xuất)
| Mục | Yêu cầu |
|---|---|
| Môi trường sử dụng | PC (Chrome/Edge), iPad. In qua PDF không bị lỗi bố cục |
| Sử dụng đồng thời | Vài người tại văn phòng cùng xem・chỉnh sửa. Khi cùng thao tác điều xe của cùng một ngày thì không áp dụng ghi sau thắng mà phải thông báo xung đột |
| Hiệu năng | Với 1,000 dòng chi tiết・150 điểm giao mỗi ngày, điều xe tự động trong vòng 10 giây |
| Quyền hạn | Quản trị (sửa master)／điều xe (nhập・điều xe・xác nhận)／văn phòng (tồn kho・thanh toán)／chỉ xem |
| Sao lưu | Hằng ngày. Thay đổi xác nhận xuất hàng・tồn kho phải để lại lịch sử và có thể hủy |
| Chia sẻ bên ngoài | Chia sẻ PDF chứng từ hoặc trang chỉ xem dành cho người không có tài khoản Claude (hiện trường・chủ hàng) |
| Kiểm toán | Ghi lại ai đã thay đổi điều xe・tồn kho・xác nhận vào lúc nào |

### 9.9. Danh sách các vấn đề chưa quyết định (cần xác nhận)
1. Cách phân chia ngành (thực phẩm／dược phẩm) và khả năng xếp chung (1.5)
2. Phân loại và chi phí của tuyến định kỳ・spot・linker (2.9)
3. Thời gian bị ràng buộc・nghỉ ngơi・giờ xuất phát theo từng tài xế (2.12)
4. Định dạng hệ thống đặt lịch và cách thay đổi khung giờ (2.13)
5. Tổ hợp chủ hàng được phép xếp ghép và ngoại lệ của điểm giao (3.5)
6. Điểm giao có chỉ định tầng và thời gian làm thêm (3.6)
7. Cách đánh số dãy・cột・tầng kệ・bến của kho 3 tầng và bản vẽ (4.2)
8. Tiêu chí ABC và hạng khoảng cách (4.6)
9. Các mục hư hỏng・bảo hiểm (4.7)
10. Cách cộng dồn・chia theo tỷ lệ cước theo hạng mục, khóa phán định OS-1・Mikawa・Terumo (5.3)
11. Tiêu chí giao lẻ và bảng cước (5.4)
12. Hệ biểu cước chi trả (5.5)
13. Định dạng dữ liệu số phiếu・hiệu chỉnh・hủy (6.3)
14. Cột ngày giao của Sanko・Ace (hiện tại ngày nhập＝ngày trên màn hình)
15. Cách xử lý tồn kho・xuất hàng tầng 1 của Otsuka (Chubu LC 1F) (hiện chỉ nhập kho của Chiaki)
16. Cỡ xe của xe giao chung trụ sở chính (hiện coi là 4t・không giới hạn)

## 10. Thiết kế logic phát triển Web

### 10.1. Tổng quan hệ thống và kiến trúc

#### 10.1.1 Mục đích chuyển đổi hệ thống

Lấy bản thử nghiệm “SYS Tồn kho・Điều xe・Thanh toán” (triển khai đơn lẻ bằng HTML/JavaScript) đã được kiểm chứng hoạt động trên Claude làm nền tảng, xây dựng lại thành ứng dụng Web vận hành thực tế đủ sức đáp ứng sử dụng ở quy mô doanh nghiệp. Áp dụng kiến trúc kết nối lỏng, tách biệt frontend, máy chủ API và cơ sở dữ liệu quan hệ (RDB), nhằm đảm bảo tính sẵn sàng cao, khả năng bảo trì và bảo mật.

#### 10.1.2 Cấu trúc đa tenant và thiết kế phân tách miền

Hệ thống này áp dụng kiến trúc đa tenant nâng cao tùy theo bộ phận kinh doanh và đặc tính hạng mục.

Đưa vào mã định danh tổ chức cấp cao nhất (tenant_id)

Thực hiện phân tách dữ liệu hoàn toàn trên toàn hệ thống với khóa là tenant_id.

food: Bộ phận thực phẩm (bao gồm các chủ hàng như Sanko, Sanyo, Ace, Otsuka, v.v.).

pharma: Bộ phận dược phẩm・đồ uống chính xác, v.v.

Chuyển đổi ngữ cảnh động trên màn hình

Bố trí thành phần chuyển đổi tenant ở phía trên giao diện người dùng, cho phép chuyển ngữ cảnh xử lý chỉ bằng một cú nhấp chuột.

Khi chuyển đổi, thông tin phiên và tiêu đề yêu cầu API cũng được chuyển theo, giới hạn phạm vi tham chiếu và cập nhật.

Tách biệt và dùng chung phạm vi tham chiếu tài nguyên

Tài nguyên tách biệt: Master sản phẩm, master cửa hàng, master bảng cước, dữ liệu tồn kho, thực tích xuất hàng, dữ liệu thanh toán.

Tài nguyên dùng chung: Master xe, master mã khu vực tiêu chuẩn, master tài xế dùng chung.

Kiểm soát xếp hàng chung giữa các tenant (Cross-Tenant Loading Control)

Xây dựng “master nhóm xếp chung” để xác định xem hàng thuộc các tenant khác nhau có thể xếp lên cùng một xe hay không.

Chỉ khi thỏa mãn các điều kiện không được xếp chung giữa thực phẩm và dược phẩm, phân loại vệ sinh và yêu cầu dải nhiệt độ thì bộ giải điều xe tối ưu mới cho phép phân vào cùng một xe.

### 10.2. Logic xử lý nghiệp vụ

#### 10.2.1 Logic tiếp nhận và chuẩn hóa dữ liệu

Tự động chuyển đổi và chuẩn hóa dữ liệu yêu cầu xuất hàng được đưa vào từ bên ngoài sang định dạng chung.

Giao diện tiếp nhận tệp

Hỗ trợ tiếp nhận hàng loạt bằng kéo thả định dạng CSV và Excel (.xlsx).

Tự động nhận diện mã hóa ký tự (Shift_JIS / UTF-8) và mã xuống dòng để tránh lỗi font chữ.

Tự động phân loại theo ngày giao hàng

Phân tích các trường ngày giao hàng và ngày đến chỉ định trong dữ liệu tiếp nhận, chia và lưu bản ghi nội bộ theo từng ngày.

Quy tắc tính saisu, giá trị quy đổi và trọng lượng

Tính saisu (才数)

Công thức cơ bản: $\text{saisu} = \frac{\text{dài(mm)} \times \text{rộng(mm)} \times \text{cao(mm)}}{27,800,000}$

※Cho phép ghi đè số chia theo thiết lập của từng chủ hàng (ví dụ: 28,300,000, v.v.).

Thứ tự ưu tiên xác định saisu áp dụng

Saisu xác định ghi trong master sản phẩm

Saisu tính từ ba cạnh kích thước ngoài

Tính ngược từ giá trị quy đổi (saisu = giá trị quy đổi × 1.72)

Quy đổi từ trọng lượng (trọng lượng × saisu quy định trên mỗi 1kg)

Saisu mặc định của hệ thống (giá trị mặc định)

Tính giá trị quy đổi: $\\text{giá trị quy đổi} = \\frac{\\text{saisu}}{1.72}$ (đơn vị chuẩn dùng để xác định giới hạn xếp hàng theo cỡ xe)

Thứ tự ưu tiên xác định trọng lượng

Giá trị trọng lượng nêu rõ trong dữ liệu tiếp nhận

Trọng lượng đơn vị trong master sản phẩm × số lượng

Saisu × hệ số quy đổi trọng lượng ước tính (kg/saisu)

Kiểm soát gộp hàng theo cùng địa chỉ (nayose)

Khóa chuẩn hóa địa chỉ: Tỉnh/thành + quận/huyện | tên phường/xã + số nhà đầu tiên(tự động hấp thụ sự khác biệt giữa ký tự nửa chiều rộng/toàn chiều rộng và cách viết dấu gạch nối).

Quy tắc duy trì tách riêng: Hành vi mặc định là “tách riêng”. Ngay cả khi cùng địa chỉ, nếu tên điểm giao hoặc chủ hàng khác nhau thì giữ thành các thùng/dòng giao hàng riêng biệt.

Tự động thống nhất khung giờ: Nếu trong cùng một địa chỉ và cùng nhóm gộp hàng có nhiều khung giờ giao hàng chỉ định, tự động quy về khung giờ khắt khe nhất (khung có thể giao hẹp nhất).

#### 10.2.2 Công cụ xếp hàng lên xe và điều xe tự động (Solver)

[Dữ liệu yêu cầu xuất hàng (đã chuẩn hóa)]

        │

        ▼

┌──────────────────────────────────────────┐

│     Bộ giải điều xe (Solver Engine)      │

│                                          │

│  1. Ràng buộc cứng (tải·saisu·cỡ xe)     │

│  2. Hàm chi phí (quãng đường·giờ·dỡ)     │

│  3. Tối ưu lộ trình (chèn + 2-opt)       │

│  4. Lọc điểm vòng & giảm cỡ xe nhỏ nhất  │

└──────────────────────────────────────────┘

        │

        ▼

[Kế hoạch điều xe tối ưu / Xác định lộ trình giao hàng]



Xác định nghiêm ngặt giới hạn xếp hàng

Kiểm tra nghiêm ngặt đối với tải trọng tối đa (kg) và giá trị quy đổi tối đa (hoặc saisu tối đa) của từng xe.

Tuân thủ các hạn chế về cỡ xe (ví dụ: giới hạn 2t của điểm giao, điều kiện xe lớn không được vào).

Hàm đánh giá lộ trình (Cost Function)

Tính quãng đường: $\text{khoảng cách đường thẳng (Haversine)} \times \text{hệ số quãng đường (1.3)}$

Tính thời gian di chuyển: áp dụng tốc độ di chuyển trung bình 30 km/h.

Thời gian dỡ hàng: $15\text{phút} + (0.05\text{phút} \times \text{tổng saisu})$

Ràng buộc khung giờ: giờ xuất phát từ cơ sở (cố định 07:00), giờ về tối đa (nghiêm ngặt 19:00), khung giờ chỉ định của từng điểm giao.

Thuật toán điều xe

Tạo và cải thiện nghiệm ban đầu: Sau khi dựng lộ trình ban đầu bằng phương pháp chèn (Insertion Heuristic), tối ưu thứ tự di chuyển bằng tìm kiếm cục bộ 2-opt (lặp tối đa 30 lần).

Quy tắc loại trừ điểm vòng: Điểm giao có quãng đường đi vòng phát sinh do thêm vào lộ trình từ 8km trở lên và vượt quá 1km trên mỗi saisu sẽ bị tự động loại khỏi lộ trình đó và phân lại sang chuyến khác.

Giảm cỡ xe (tối thiểu hóa cỡ xe): Sau khi xác định lộ trình điều xe, tự động chuyển sang cỡ xe nhỏ nhất phù hợp dựa trên tổng lượng và tổng trọng lượng hàng thực tế đã xếp (ví dụ: từ thiết lập 4t xuống xe 2t).

#### 10.2.3 Master tính cước tự động (logic theo từng chủ hàng)

| Tên chủ hàng | Phương thức tính | Logic áp dụng và công thức |
| --- | --- | --- |
| Sanko (三幸) | Phương thức theo khu vực × số thùng | Master đơn giá theo tỉnh $\times$ tổng số thùng xuất |
| Sanyo (サンヨー) | Phương thức quy đổi | Số quy đổi tính được $\times$ đơn giá hợp đồng |
| Ace (エース) | Phương thức hạng theo saisu | Xác định hạng (D/B/A/C) từ saisu trên mỗi thùng, đơn giá hạng theo khu vực $\times$ số lượng |
| Otsuka (大塚) | Phương thức biểu cước theo trọng lượng | Đối chiếu tổng trọng lượng theo điểm giao với khoảng cách mã khu vực toàn quốc. Áp dụng bảng biểu cước chia theo mức 12t (phần vượt quá tính 1.1 lần) |

#### 10.2.4 Quản lý tồn kho và phân bổ (kho lập thể, liên kết PDF)

Xác định ưu tiên phân bổ

Lô chỉ định rõ ràng

Phân bổ toàn bộ theo đơn vị pallet (PL) (ưu tiên ô PL)

Ưu tiên phân bổ từ kệ hàng lẻ (tránh phá PL)

FEFO (ưu tiên hạn sử dụng cũ nhất) / FIFO (ưu tiên ngày nhập kho cũ nhất)

Liên kết phiếu chỉ thị kiểm kê Otsuka (PDF)

Tự động nhập tồn kho hiện tại theo lô bằng công cụ phân tích văn bản PDF.

Logic ngăn trừ kép đối với các giao dịch xuất hàng và di chuyển phát sinh sau thời điểm xuất PDF.

Tự động tạo PDF chứng nhận số dư sau xuất hàng sau khi xác nhận tiếp nhận.

Tự động học lô và hạn sử dụng (learnLots)

Phân tích cặp số lô và hạn sử dụng có trong dữ liệu xuất hàng, tự động tích lũy vào master từ điển nội bộ hệ thống và dùng để tự động bổ sung lần sau.

### 10.3. Điều xe, học máy và tối ưu kho

#### 10.3.1 Công cụ học điều xe bằng AI và tích lũy thói quen điều xe thủ công

Xây dựng cơ chế ghi nhận và học các can thiệp thủ công (đổi xe, đổi thứ tự giao, thay tài xế) mà nhân viên điều xe thực hiện đối với kết quả tính toán điều xe tự động.

Tích lũy nhật ký chỉnh sửa thủ công

Dữ liệu đối tượng: ngày điều xe, ID điểm giao, ID tài xế được phân công, thứ tự lộ trình giao hàng, thẻ lý do chỉnh sửa.

Thiên lệch phân bổ ban đầu (hiệu chỉnh điểm số)

Thống kê hóa “tần suất phụ trách của từng tài xế tại một điểm giao cụ thể” và “xu hướng ghé thăm liên tiếp của các cặp điểm giao cụ thể”.

Trong hàm đánh giá của bộ giải điều xe, cộng điểm thưởng tương ứng cho các cặp ghép khớp với thực tích đã xác định trong quá khứ, nhằm tái hiện “thói quen điều xe” của nhân viên điều xe lành nghề.

Tối ưu hướng về (Home-Bound Optimization)

Khi chọn điểm giao cuối cùng, gán trọng số cho việc chọn lộ trình sao cho quãng đường quay về kho xe của công ty hoặc cơ sở cụ thể (ví dụ: khu vực Mikawa, v.v.) từ điểm hoàn tất giao hàng cuối cùng là ngắn nhất.

#### 10.3.2 Ưu tiên tuyến định kỳ, tối thiểu hóa xe thuê ngoài/xe spot

Nhằm tối thiểu hóa chi phí logistics, tối đa hóa tỷ lệ xếp hàng của các tuyến định kỳ của công ty.

Định nghĩa thuộc tính phân loại xe

Định nghĩa category (REGULAR: tuyến định kỳ, SPOT: tuyến spot, CHARTER: xe thuê ngoài) trong master xe.

Điều xe bằng bộ giải có phạt chi phí

Khi chạy thuật toán, thiết lập mức phạt đối với dung lượng chưa xếp của xe REGULAR và chi phí khởi phát (phạt chi phí điều xe cố định) của xe SPOT / CHARTER.

Xếp đầy tuyến định kỳ đến giới hạn (tỷ lệ xếp tối đa từ 95% trở lên), chỉ phân phần hàng thực sự tràn ra cho xe spot/xe thuê ngoài với số xe tối thiểu.

#### 10.3.3 Vị trí kho lập thể 3 tầng và xếp kệ theo phân tích ABC

[Cấu trúc phân cấp kho lập thể 3 tầng]

 Floor (1F - 3F)

  └── Aisles (dãy: A - Z)

       └── Columns (cột: 01 - 50)

            └── Tiers (tầng kệ: 1 - 6)

                 └── Slots (ô: A, B)

      [Vị trí bến: North Gate / South Gate]



Mã định danh vị trí độ phân giải cao

Định dạng mã vị trí: [Floor]-[Aisle]-[Column]-[Tier]-[Slot] (ví dụ: 02-B-12-3-A). Mỗi mã giữ thuộc tính khoảng cách đường thẳng và đường đi đến bến.

Xếp kệ động dựa trên phân tích vòng quay ABC

Phân loại sản phẩm thành A (quay vòng cao), B (trung bình), C (thấp) dựa trên tần suất và số lượng xuất hàng trong quá khứ.

Đối với sản phẩm hạng A, phát hành chỉ thị xếp kệ tự động đến tầng gần bến và kệ phía trước (vị trí dễ tiếp cận ở tầng 1F–2F).

#### 10.3.4 Tách giao hàng lẻ và theo dõi phiếu

Tự động xác định giao hàng lẻ (tuyến vận chuyển, v.v.)

Hàng thấp hơn ngưỡng trọng lượng/saisu chỉ định (ví dụ: từ 3 thùng trở xuống và tổng trọng lượng từ 30kg trở xuống) được loại khỏi mạng xe thuê chuyến của công ty.

Rẽ nhánh sang logic tính cước lẻ riêng dựa trên master cước vận chuyển tuyến.

Theo dõi chênh lệch theo từng số phiếu (Audit Trail)

Với các yêu cầu hiệu chỉnh dữ liệu, thay đổi ngày giao, hủy từ chủ hàng, theo dõi đầy đủ lịch sử thay đổi với số phiếu làm khóa. Hiển thị cảnh báo chênh lệch trước và sau thay đổi cùng mức độ ảnh hưởng đến kế hoạch điều xe.

### 10.4. Thiết kế logic cơ sở dữ liệu bản chính thức (định nghĩa các bảng chính)

#### 10.4.1 Quản lý tenant và người dùng

tenants(master tenant)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| tenant_id | VARCHAR(32) | PK | ID tenant (food, pharma, v.v.) |
| name | VARCHAR(100) | NOT NULL | Tên tenant |
| created_at | TIMESTAMP | NOT NULL | Thời điểm đăng ký |

users(master người dùng)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| user_id | BIGINT | PK, AUTO_INC | ID người dùng |
| email | VARCHAR(255) | UNIQUE, NOT NULL | Địa chỉ email |
| password_hash | VARCHAR(255) | NOT NULL | Băm mật khẩu |
| full_name | VARCHAR(100) | NOT NULL | Họ tên |

user_tenants(tenant mà người dùng thuộc về)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| user_id | BIGINT | PK, FK(users.user_id) | ID người dùng |
| tenant_id | VARCHAR(32) | PK, FK(tenants.tenant_id) | ID tenant có thể truy cập |
| role | VARCHAR(20) | NOT NULL | Vai trò (ADMIN, DISPATCHER, VIEWER) |

#### 10.4.2 Các bảng thuộc nhóm master

owners(master chủ hàng)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| owner_id | BIGINT | PK, AUTO_INC | ID chủ hàng |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| owner_code | VARCHAR(20) | NOT NULL | Mã chủ hàng |
| name | VARCHAR(100) | NOT NULL | Tên chủ hàng |
| cubic_divisor | DECIMAL(10,2) | DEFAULT 27800000 | Số chia dùng để tính saisu |

stores(master cửa hàng・điểm giao hàng)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| store_id | BIGINT | PK, AUTO_INC | ID cửa hàng |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| store_code | VARCHAR(20) | NOT NULL | Mã cửa hàng |
| name | VARCHAR(100) | NOT NULL | Tên cửa hàng |
| address_raw | VARCHAR(255) | NOT NULL | Văn bản địa chỉ gốc |
| address_normalized | VARCHAR(255) | NOT NULL, INDEX | Địa chỉ chuẩn hóa dùng để gộp trùng (nayose) |
| district_code | VARCHAR(10) | INDEX | Mã khu vực dùng chung toàn quốc |
| time_window_start | TIME | NULL | Giờ bắt đầu giao hàng chỉ định |
| time_window_end | TIME | NULL | Giờ kết thúc giao hàng chỉ định |
| max_vehicle_type | VARCHAR(20) | NULL | Cỡ xe tối đa được phép vào |

products(master sản phẩm)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| product_id | BIGINT | PK, AUTO_INC | ID sản phẩm |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| owner_id | BIGINT | FK(owners.owner_id) | ID chủ hàng |
| sku | VARCHAR(50) | NOT NULL | Mã sản phẩm |
| name | VARCHAR(100) | NOT NULL | Tên sản phẩm |
| weight_kg | DECIMAL(8,2) | DEFAULT 0 | Trọng lượng 1 thùng (kg) |
| volume_sai | DECIMAL(8,3) | DEFAULT 0 | Saisu xác định của 1 thùng |
| abc_class | CHAR(1) | DEFAULT 'C' | Phân loại vòng quay ABC (A/B/C) |

vehicles(master xe)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| vehicle_id | BIGINT | PK, AUTO_INC | ID xe |
| vehicle_number | VARCHAR(20) | NOT NULL | Biển số xe |
| category | VARCHAR(20) | NOT NULL | Phân loại xe (REGULAR, SPOT, CHARTER) |
| max_weight_kg | DECIMAL(8,2) | NOT NULL | Tải trọng tối đa (kg) |
| max_conversion | DECIMAL(8,2) | NOT NULL | Giá trị quy đổi tối đa cho phép |
| home_base_location | VARCHAR(100) | NOT NULL | Vị trí kho xe・cơ sở về |

#### 10.4.3 Các bảng thuộc nhóm vận hành và điều xe

shipment_lines(chi tiết yêu cầu xuất hàng)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| line_id | BIGINT | PK, AUTO_INC | ID chi tiết |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| slip_number | VARCHAR(50) | NOT NULL, INDEX | Số phiếu |
| delivery_date | DATE | NOT NULL, INDEX | Ngày giao hàng chỉ định |
| owner_id | BIGINT | FK(owners.owner_id) | ID chủ hàng |
| store_id | BIGINT | FK(stores.store_id) | ID cửa hàng điểm giao |
| product_id | BIGINT | FK(products.product_id) | ID sản phẩm |
| quantity | INT | NOT NULL | Số thùng xuất |
| calculated_sai | DECIMAL(8,3) | NOT NULL | Saisu tính được |
| calculated_weight | DECIMAL(8,2) | NOT NULL | Trọng lượng tính được (kg) |
| is_small_lot | BOOLEAN | DEFAULT FALSE | Cờ tách giao hàng lẻ |

assignments(tiêu đề phân bổ điều xe)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| assignment_id | BIGINT | PK, AUTO_INC | ID phân bổ điều xe |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| dispatch_date | DATE | NOT NULL, INDEX | Ngày vận hành |
| vehicle_id | BIGINT | FK(vehicles.vehicle_id) | ID xe sử dụng |
| total_weight_kg | DECIMAL(8,2) | NOT NULL | Tổng trọng lượng xếp |
| total_conversion | DECIMAL(8,2) | NOT NULL | Tổng giá trị quy đổi xếp |

manual_dispatch_logs(nhật ký chỉnh sửa điều xe thủ công)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| log_id | BIGINT | PK, AUTO_INC | ID nhật ký |
| assignment_id | BIGINT | FK(assignments.assignment_id) | ID phân bổ điều xe đối tượng |
| store_id | BIGINT | FK(stores.store_id) | ID điểm giao đối tượng |
| driver_id | BIGINT | NOT NULL | ID tài xế sau thay đổi |
| sequence_order | INT | NOT NULL | Thứ tự giao hàng sau khi thay đổi thủ công |
| modified_at | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Thời điểm chỉnh sửa |

#### 10.4.4 Các bảng thuộc nhóm tồn kho・thực tích・thanh toán

stock_lots(tồn kho theo lô)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| stock_id | BIGINT | PK, AUTO_INC | ID tồn kho |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| product_id | BIGINT | FK(products.product_id) | ID sản phẩm |
| location_code | VARCHAR(30) | NOT NULL, INDEX | Mã vị trí |
| lot_number | VARCHAR(50) | NOT NULL | Số lô |
| expiration_date | DATE | NOT NULL | Hạn sử dụng |
| quantity | INT | NOT NULL | Số lượng tồn kho hiện tại |
| is_pallet | BOOLEAN | DEFAULT FALSE | Cờ tồn kho theo đơn vị PL |

billings(thực tích thanh toán・tính cước)

| Tên cột | Kiểu | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| billing_id | BIGINT | PK, AUTO_INC | ID thanh toán |
| tenant_id | VARCHAR(32) | FK(tenants.tenant_id) | ID tenant |
| shipment_line_id | BIGINT | FK(shipment_lines.line_id) | ID chi tiết xuất hàng |
| owner_id | BIGINT | FK(owners.owner_id) | ID chủ hàng |
| calculated_freight | DECIMAL(10,2) | NOT NULL | Cước xác định đã tính |
| tariff_type_used | VARCHAR(30) | NOT NULL | Loại biểu cước áp dụng |

### 10.5. Các trường hợp kiểm thử nghiệm thu và tiêu chí xác minh

Khi phát hành chính thức hệ thống này, điều kiện đạt kiểm thử là nạp dữ liệu thực của bản thử nghiệm và đáp ứng toàn bộ các tiêu chí xác minh sau.

#### 10.5.1 Danh sách đặc tả các trường hợp kiểm thử

| ID trường hợp | Hạng mục xác minh | Điều kiện đầu vào・kịch bản | Hành vi mong đợi và tiêu chí đạt |
| --- | --- | --- | --- |
| TC-001 | Phân bổ tồn kho | Tiếp nhận dữ liệu xuất hàng trong trạng thái có tồn tại lô chỉ định | Hệ thống bỏ qua quy tắc FEFO/FIFO và phân bổ ưu tiên cao nhất từ tồn kho của số lô lot_number được chỉ định. |
| TC-002 | Liên kết PDF | Phân bổ chênh lệch sau khi nhập PDF phiếu chỉ thị kiểm kê Otsuka | Các giao dịch xuất hàng được tạo trước thời điểm hoàn tất nhập PDF không bị trừ kép, và việc phân bổ được thực hiện từ tồn kho chênh lệch chính xác sau khi nhập. |
| TC-003 | Tính cước | Tính cước dữ liệu giao hàng trên 12t của chủ hàng Otsuka | Đối chiếu khoảng cách mã khu vực toàn quốc với trọng lượng, công thức 1.1 lần được áp dụng chính xác cho phần vượt quá 12t, và cước được tính với sai số ￥0. |
| TC-004 | Ràng buộc của bộ giải | Điều xe lớn đến cửa hàng hạn chế vào (chỉ xe 2t) | stores.max_vehicle_type được đặt giới hạn 2t thì với điểm giao đó, lộ trình phân bổ không được chứa xe từ 4t trở lên. |
| TC-005 | Kiểm soát gộp trùng (nayose) | Tiếp nhận yêu cầu xuất hàng cùng địa chỉ・khác chủ hàng | Dù khóa chuẩn hóa địa chỉ trùng khớp, dữ liệu vẫn được giữ ở dòng/thùng riêng, đồng thời được gộp thành 1 điểm ghé thăm trong lộ trình. |
| TC-006 | Học AI | Tích lũy nhật ký thay đổi tài xế thủ công cho điểm giao cụ thể | Sau khi tích lũy nhật ký điều xe thủ công, khi chạy lại bộ giải điều xe tự động thì điểm phân công tài xế cho điểm giao đó được cộng thêm và lựa chọn thủ công được tái hiện ưu tiên. |
| TC-007 | Tối ưu xe | Chạy điều xe khi có lẫn tuyến định kỳ và xe thuê ngoài | REGULAR (tuyến định kỳ) được xếp đầy đến giới hạn, và chỉ sau đó CHARTER (xe thuê ngoài) mới được chỉ định với số xe tối thiểu. |

## 11. Yêu cầu vận hành và tối ưu bổ sung

- Học từ lịch sử điều xe và kéo thả, kể cả cặp điểm xa về địa chỉ nhưng thường đi cùng do đường đi/quy tắc thực tế, đường hẹp chỉ một số cỡ xe vào được. Tránh lộ trình bất hợp lý như đi Mie rồi cuối chiều đột ngột tới Toyohashi; tuân thủ giới hạn lao động và thời gian bị ràng buộc. Ưu tiên điểm cuối gần gara, cơ sở hoặc hướng Mikawa. Tích hợp giờ đặt lịch Web và tính ngược thứ tự giao để kịp giờ.
- Xe định kỳ ở trên, tận dụng tải trọng và thể tích; xe spot/thuê ngoài/linker ở dưới, chỉ dùng tối thiểu cho phần tràn. Kéo thả theo cỡ xe; cộng trọng lượng, thùng, saisu/kanzan và hiển thị tỷ lệ tải realtime, lọc vùng Mie/Mikawa, hỗ trợ ưu tiên xe lớn.
- Nhận nhiều định dạng của các chủ hàng thực phẩm, dược phẩm, đồ uống; tự liên kết tọa độ điểm mới. Mặc định tách chi tiết theo nhà sản xuất và tầng giao; gộp thủ công hoặc thiết lập trước khi cần. Chuyển tenant một nút; hỗ trợ tài khoản chung/riêng, food có khung nhập 4 chủ hàng và tồn kho 3 tầng; pharma/đồ uống điều xe trực tiếp với cước riêng.
- Tính cước khi xác nhận điều xe từ mã vùng, khoảng cách, trọng lượng, saisu/kanzan và bảng giá. Tách thuốc/NC trong cùng phiếu để tính riêng rồi cộng; cho phép mặt hàng thuốc dùng cước đồ uống; chia 12t và tính phần dư. Tham chiếu ngưỡng chi trả spot; đánh dấu hàng lẻ để loại cước thường, tính riêng.
- Quản lý kệ, nền kho, nestainer (ví dụ chồng 2 tầng); FIFO/FEFO và ưu tiên pallet lẻ. ABC dựa vào thực tích xuất, xếp hàng quay vòng cao gần lối lấy, thấp ở sâu/tầng cao; đề xuất gom pallet (ví dụ còn 2 pallet một dãy) để dành chỗ cho nhập lớn hôm sau. Truy ngược điểm giao/ngày từ số phiếu; hư hỏng ghi lý do, giảm tồn và xử lý bảo hiểm.
- In picking list theo nhà sản xuất, tài xế và vị trí; phiếu kiểm hàng tài xế dễ đọc trên giấy. Đổi ngày giao sớm/muộn, hủy theo phiếu. Xuất CSV thực tích điều xe/vận hành mỗi ngày và tự đối chiếu với hóa đơn từng chủ hàng.
- Chuẩn bị mẫu CSV xuất hàng, master sản phẩm, mẫu bảng cước đã bỏ thông tin cá nhân và giá bí mật; thiết kế DB, UI và AI learning pipeline trên dữ liệu được phép.
