# System Design Principles — Logistics Management & AI Auto Dispatch

> **Phiên bản:** 0.2 — bản tinh gọn
> **Dự án:** SYS Tồn kho・Điều xe・Thanh toán — Lac Service / kho Lac Chiaki.

Các thông số và phương án còn khác biệt cần được thống nhất trước khi triển khai; không tự thay đổi công thức hoặc quy tắc nghiệp vụ.

## 1. Bối cảnh và mục tiêu

Lac Service đã sử dụng Excel/CSV và thao tác thủ công khoảng 10 năm. Mục tiêu là chuyển prototype HTML/JavaScript trên Claude thành hệ thống Web vận hành thực tế: nhập dữ liệu, điều xe tự động, chỉnh tay, xuất PDF giấy cho hiện trường, xác nhận xuất hàng liên thông tồn kho, thực tích và thanh toán. AI học thói quen điều xe để giảm chỉnh tay và hướng tới điều xe bằng một nút.

## 2. Phạm vi và tác nhân

| Tác nhân | Trách nhiệm |
|---|---|
| Nhân viên điều xe | Nhập dữ liệu, điều xe tự động/thủ công, in, xác nhận. |
| Nhân viên văn phòng | Nhập tồn kho, thanh toán, quản lý master. |
| Xe nâng/tài xế | Xem bản in PDF; ưu tiên thao tác giấy. |
| Quản trị/chỉ xem | Phân quyền theo vai trò; quyền chi tiết cần thống nhất. |

Bộ phận food gồm Sanko, Sanyo, Ace, Otsuka. Bộ phận pharma/đồ uống điều xe trực tiếp không qua tồn kho; chi tiết kho, xe, quyền và GDP cần thống nhất. Tồn kho theo vị trí áp dụng Otsuka, Sanko, Ace, không áp dụng Sanyo.

## 3. Nguyên tắc nghiệp vụ và thiết kế logic

| ID | Nguyên tắc |
| --- | --- |
| P01 | Tái hiện logic hiện hành; phần mở rộng cần được thống nhất. |
| P02 | Tiếp nhận đa định dạng và chia theo ngày giao/chủ hàng; giữ đúng mapping và điều kiện lọc. |
| P03 | Tính tải bằng cả saisu/kanzan và kg theo thứ tự ưu tiên, không tự đổi hệ số. |
| P04 | Giữ phân công thủ công, cố định và hàng loạt theo thứ tự decide. |
| P05 | Tôn trọng khung giờ, cỡ xe, tải, giờ về; giữ nguyên ngoại lệ/cảnh báo đã quy định; các khác biệt cần thống nhất. |
| P06 | Tách điểm giao và chi tiết theo mặc định; gộp khi có thiết lập hợp lệ, không phá chứng từ. |
| P07 | Ưu tiên tuyến định kỳ, giảm thuê ngoài là hướng mở rộng, không giả định đã có trong solver. |
| P08 | AI học lịch sử điều xe, cập nhật lựa chọn thủ công, hướng về cơ sở; không tự chốt trọng số. |
| P09 | Tồn kho theo ngày và tồn kho theo vị trí là hai nghiệp vụ riêng. |
| P10 | Phân bổ ưu tiên lô chỉ định, phần PL/số lẻ, rồi FEFO/FIFO; thiếu và khác lô xử lý theo quy tắc nghiệp vụ. |
| P11 | Bảng kiểm kê Otsuka có logic bao phủ riêng, chống trừ/nhập kép. |
| P12 | Cước theo chủ hàng, đơn vị, nhóm, bảng giá và ngoại lệ; không tự suy giá thiếu. |
| P13 | Chứng từ giữ đúng tên gốc, nội dung, phân nhóm và hình thức giấy đã quy định. |
| P14 | Xác nhận và hủy phản ánh thực tích/tồn kho; theo dõi phiếu là mở rộng. |
| P15 | Phân quyền, kiểm toán, sao lưu, xử lý xung đột sửa đồng thời theo NFR đề xuất. |

## 4. Kiến trúc cấp nguyên tắc

```mermaid
flowchart TD
    A[CSV / TSV / Excel / PDF] --> B[Tiếp nhận và chuẩn hóa]
    M[Master chủ hàng / điểm giao / sản phẩm / xe / cước] --> B
    B --> C[Phân tuyến và điều xe]
    C --> D[Điều chỉnh tay và chứng từ]
    B --> E[Phân bổ tồn kho food]
    E --> F[Xác nhận xuất hàng]
    D --> F
    F --> G[Thực tích và tồn kho theo ngày]
    G --> H[Tính cước và thanh toán]
    G -. Yêu cầu mở rộng .-> I[Học thói quen và ABC]
    I -. Đề xuất .-> C
```

Luồng trên không quyết định thứ tự commit hay thời điểm khóa hóa đơn. Cước có thể được xem trước, không chỉ sau xác nhận.

## 5. Phạm vi chức năng

- Tài khoản, tenant, nhóm xếp chung
- Đơn vị, xe, phân tuyến, solver, điều xe thủ công, vùng
- Thời gian vận hành, AI Learning, đặt lịch
- Master điểm giao và gộp hàng
- Tồn kho, nhập kho, kiểm kê, ABC, hư hỏng
- Cước giao hàng, phí kho, chi trả, hóa đơn
- Nhập tệp, chứng từ, thực tích, sửa/hủy phiếu
- Thiết kế dữ liệu, migration, kiểm thử
- NFR và quyết định chưa chốt

## 6. Yêu cầu phi chức năng

PC Chrome/Edge, iPad; PDF không lỗi bố cục. Vài người có thể đồng thời xem và sửa; khi sửa cùng ngày phải thông báo xung đột thay vì ghi sau thắng. Mục tiêu điều xe 1.000 dòng/150 điểm trong 10 giây. Phân quyền quản trị/điều xe/văn phòng/chỉ xem; sao lưu hằng ngày; lưu lịch sử, có thể hủy; chia sẻ PDF hoặc trang chỉ xem; kiểm toán người và thời điểm sửa. SLA, RPO/RTO, hạ tầng và thông số bảo mật cần được xác định; chưa benchmark.

## 7. Ranh giới và kiểm thử bàn giao

- Không tự đặt dữ liệu, ngưỡng, công thức hoặc chính sách khi chưa có quyết định nghiệp vụ.
- Chuẩn bị dữ liệu mẫu, bảng giá, định dạng booking, bản vẽ kho, quyền và quy tắc vận hành; loại bỏ thông tin cá nhân và giá bí mật khỏi dữ liệu bàn giao.
- Kiểm thử đối chiếu prototype trên dữ liệu được phép; kiểm thử riêng phần mở rộng; lưu kết quả đối chiếu.
- Thống nhất các khác biệt được liệt kê trong LLD trước nghiệm thu, gồm `no_limit`, cảnh báo, cước, số vòng lặp và thuật toán hủy.

## 8. Tài liệu liên kết

- [HLD v0.2](architecture_design_logistics_auto_dispatch_v0.2.md): kiến trúc, thành phần và luồng xử lý.
- [LLD v0.2](lld_logistics_solver_billing_inventory_v0.2.md): contract logic, đặc tả chi tiết, schema và kiểm thử.
