# Tiến độ dự án Lac Service Logistics

Cập nhật ngày 27/11/2026 theo tài liệu triển khai và báo cáo kiểm thử. Mốc gần nhất là **Phase 4.4 — Kho và báo cáo tồn kho** trên môi trường phát triển. Nghiệm thu với dữ liệu khách hàng còn chờ.

## Đã triển khai

| Hạng mục | Phạm vi hiện tại |
| --- | --- |
| Nền tảng | Frontend React, API FastAPI, PostgreSQL, Docker Compose và giao diện Việt/Nhật. Có đăng nhập, phân quyền cơ bản theo tenant và nhật ký thao tác. |
| Đơn hàng và điều phối | Xem trước và lưu dữ liệu nhập theo bốn chủ hàng, lưu nháp điều phối, gán xe thủ công hoặc chạy bộ giải, và xem sơ đồ tuyến. |
| Xuất hàng và chứng từ | Xác nhận, hoàn tác và tra cứu lịch sử xuất hàng. Có PDF chứng từ tiếng Nhật và bản in dự tính cước, lưu kho, xử lý hàng. Biểu mẫu đang ở mức tạm thời. |
| Lịch tài xế và lịch giao | Lưu lịch làm việc, giờ nghỉ và lịch giao nhập tay. Có kiểm tra xung đột, hủy lịch giao và nhật ký thay đổi. |
| Kho | Xem tồn theo kho, nhóm kho hoặc vị trí. Báo cáo nhập, xuất và hoàn tác có bộ lọc và xuất CSV. Có phân tích ABC theo tần suất xuất và xem trước đề xuất vị trí lưu kho. |
| So sánh phương án điều phối | Có chế độ so sánh thử nghiệm với dữ liệu lịch sử và các phương án gom chuyến, sắp xếp theo vùng và tối ưu chặng về. |

## Kiểm thử đã ghi nhận

- Mốc Phase 4.4 ghi nhận 37 ca Pytest và 25 ca hồi quy JavaScript đạt, cùng kiểm tra Ruff. Luồng trình duyệt trên PostgreSQL kiểm tra lọc báo cáo kho, tải CSV và loại giao dịch đã hoàn tác khỏi ABC. Migration hiện tại là `0007_operations_entries`. [Báo cáo kiểm thử](TEST_REPORT.md)
- Benchmark API với 150 dòng và 150 điểm giao mất 7.007 ms. Lần chạy 1.000 dòng trả HTTP 503 sau 8.079 ms do hết thời gian chờ bộ giải. Mốc hiệu năng tích hợp 1.000 dòng vẫn mở. [Kết quả benchmark](TEST_REPORT.md#phase-42c-and-42d)

## Việc còn lại

- Bổ sung cảnh báo chênh lệch tồn kho, lưu kết quả ABC và ghi nhật ký duyệt đề xuất vị trí lưu kho.
- Chốt mẫu nhập kho, đối soát PDF Otsuka, quy cách nhập lịch giao và hợp đồng đồng bộ bên ngoài.
- Xác nhận quy tắc nghiệp vụ, biểu cước và biểu mẫu chứng từ trên dữ liệu khách hàng. Hoàn thiện các hạng mục Phase 4.5–4.7, kiểm thử đầu cuối và nghiệm thu.
- Điều phối và xếp hàng nâng cao, xử lý giới hạn thời gian bộ giải, benchmark 1.000 dòng và kiểm thử Learning đầu cuối đang được tạm hoãn. [Danh sách công việc](TASKS.md) · [Các vướng mắc](BLOCKERS.md)

[Trạng thái theo yêu cầu](IMPLEMENTATION_STATUS.md) · [Chi tiết Phase 4.4](docs/analysis/phase44_warehouse_checkpoint.md)
