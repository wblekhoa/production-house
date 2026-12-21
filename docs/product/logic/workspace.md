---
id: production-house-logic-workspace
type: logic
product: production-house
title: "Tách dữ liệu và tích hợp"
status: active
updated: 2026-12-21
summary: "Ranh giới dữ liệu, quyền chạy công cụ, nhận diện phim và bằng chứng lịch."
tags: [area/video, area/publish]
export: []
reqPrefix: PH-DATA
relations:
  specifiedBy: [production-house-ux-workspace]
  implements: [workspace.mjs, studio.mjs, tools/catalog.mjs, tools/channels.mjs, test/workspace.test.mjs, test/channels.test.mjs]
---

# Tách dữ liệu và tích hợp

### PH-DATA-001 · Vị trí và quyền

`PH_DATA_DIR` → hồ sơ theo đường dẫn tuyệt đối của app trong `~/.config/production-house/` → `~/Production House/Data`. Chỉ kho được đánh dấu mới được dùng lại ở chế độ mặc định. Từ chối đường dẫn lồng nhau và liên kết thay thế thư mục cốt lõi. Khởi tạo bằng đổi tên thư mục tạm. Hồ sơ studio có quyền nạp mã bên ngoài khi được chọn rõ ràng. Ở chế độ dữ liệu, registry, công cụ và giao diện đến từ ứng dụng. QA cần chạy mã dự án trả về unknown. Xem trước cảnh là lệnh riêng chạy mã, chỉ dành cho nguồn tin cậy.

`127.0.0.1` phục vụ trình duyệt cục bộ. Lối tắt nhận diện máy chủ bằng SHA-256 của hai đường dẫn. Bộ nhớ trình duyệt cho nội dung dùng cùng định danh, yêu cầu API mang định danh sai bị từ chối. Đây là tách dữ liệu theo cấu hình, không cung cấp xác thực nhiều người trên một máy chủ dùng chung.

### PH-DATA-002 · Tái sử dụng

Một bản xem thử cho mỗi mẫu trong Git. Khởi tạo sao chép sang kho để sửa độc lập. Đánh giá tốt đóng gói phim, poster, công thức và trường thiếu dưới `output/ph-style-<sha256>`. Khi mẫu trùng mã băm, thẻ gốc giữ vai trò và nhận ghi chú. Báo cáo trùng so kích thước, định danh ổ và inode rồi SHA-256. Mặc định giới hạn 2 GB dữ liệu đọc, `--deep` mở rộng phạm vi và `--all-bytes` gỡ hạn mức. Số byte lặp theo logic có thể khác dung lượng thật.

### PH-COM-001 · Lịch và số liệu

Xem [hợp đồng đầu vào](../../COMMUNICATIONS.md). So khoảng cách theo nền tảng, tài khoản và bề mặt đăng. Mỗi bài có ID duy nhất trong nhóm. Bản đo cần nguồn và thời điểm hợp lệ của một bài đã đăng. Giữ lần đo gần nhất, phân biệt thiếu với số không. Lệnh review chỉ phân tích, xem [kết nối và lịch mới](channels.md). `npm test` kiểm các luồng này và máy chủ mẫu.

### PH-UI-001 · WAVE trên máy

Máy chủ phục vụ WAVE Core 0.23.0 và các mẫu CSS Card, toolbar và sidebar rail trước CSS của PH. Giữ dòng nguồn gốc của tệp Core sinh từ fdb7ff13. Đã đối chiếu với WAVE 137369c8, các giá trị token không đổi, hai mô tả bề mặt và viền đã cập nhật. Dùng bề mặt mặc định và viền trung tính cho bảng. Không cần checkout WAVE cho chế độ độc lập. Dùng font hệ thống khi máy không có Google Sans Flex hoặc Plus Jakarta Sans. Bộ biểu tượng đầy đủ có thể đọc từ WAVE_ROOT.

Khi chưa có bài ở chế độ cục bộ, dựng lịch trống mà không đọc quy tắc đăng của studio. Nếu kho có quy tắc riêng, tệp phải hợp lệ. Kiểm bằng smoke.test.mjs, rà WAVE trên CSS và các tệp giao diện sản phẩm đã thay đổi, thử hai chế độ ở 1.100 và 1.440 px. Kiểm cả máy không có mạng, tên video dài và vai trò sau khi phục hồi công thức.
