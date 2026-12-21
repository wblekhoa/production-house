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

**Live** · `doctor --check` xác định kho mà không tạo thư mục, chép phim hoặc lưu hồ sơ. Kho chưa khởi tạo trả `uninitialized` với hai số đếm `null`. Kho hợp lệ trả `ready`. Sai cờ của `init` hay `doctor` và thư mục không được nhận diện đều báo lỗi. Giữ hành vi tạo mẫu của `doctor`. Kiểm tra bằng `test/onboarding.test.mjs`.

`PH_DATA_DIR` → hồ sơ theo đường dẫn tuyệt đối của app trong `~/.config/production-house/` → `~/Production House/Data`. Chỉ kho được đánh dấu mới được dùng lại ở chế độ mặc định. Từ chối đường dẫn lồng nhau và liên kết thay thế thư mục cốt lõi. Khởi tạo bằng đổi tên thư mục tạm. Hồ sơ studio có quyền nạp mã bên ngoài khi được chọn rõ ràng. Ở chế độ dữ liệu, registry, công cụ và giao diện đến từ ứng dụng. QA cần chạy mã dự án trả về unknown. Xem trước cảnh là lệnh riêng chạy mã, chỉ dành cho nguồn tin cậy.

`127.0.0.1` phục vụ trình duyệt cục bộ. Lối tắt nhận diện máy chủ bằng SHA-256 của hai đường dẫn. Bộ nhớ trình duyệt cho nội dung dùng cùng định danh, yêu cầu API mang định danh sai bị từ chối. Đây là tách dữ liệu theo cấu hình, không cung cấp xác thực nhiều người trên một máy chủ dùng chung.

### PH-DATA-002 · Tái sử dụng

Một bản xem thử cho mỗi mẫu trong Git. Khởi tạo sao chép sang kho để sửa độc lập. Đánh giá tốt đóng gói phim, poster, công thức và trường thiếu dưới `output/ph-style-<sha256>`. Khi mẫu trùng mã băm, thẻ gốc giữ vai trò và nhận ghi chú. Báo cáo trùng so kích thước, định danh ổ và inode rồi SHA-256. Mặc định giới hạn 2 GB dữ liệu đọc, `--deep` mở rộng phạm vi và `--all-bytes` gỡ hạn mức. Số byte lặp theo logic có thể khác dung lượng thật.

### PH-COM-001 · Lịch và số liệu

Xem [hợp đồng đầu vào](../../COMMUNICATIONS.md). So khoảng cách theo nền tảng, tài khoản và bề mặt đăng. Mỗi bài có ID duy nhất trong nhóm. Bản đo cần nguồn và thời điểm hợp lệ của một bài đã đăng. Giữ lần đo gần nhất, phân biệt thiếu với số không. Lệnh review chỉ phân tích, xem [kết nối và lịch mới](channels.md). `npm test` kiểm các luồng này và máy chủ mẫu.

### PH-UI-001 · WAVE trên máy

PH đóng gói WAVE Core 0.23.0 (nguồn sinh 8bfab1ff) và các mẫu Card, Toolbar, Sidebar Rail, Modal, Chip, Tooltip. Đã đối chiếu với WAVE 6d91b990. Trình duyệt tải Core, các mẫu, rồi mới tới CSS của PH. `smoke.test.mjs` kiểm tra các biến CSS bắt buộc có định nghĩa trong bộ tệp đóng gói. Không cần checkout WAVE cho chế độ độc lập. Dùng font hệ thống khi máy không có Google Sans Flex hoặc Plus Jakarta Sans. Bộ biểu tượng đầy đủ có thể đọc từ WAVE_ROOT.

Khi chưa có bài ở chế độ cục bộ, dựng lịch trống mà không đọc quy tắc đăng của studio. Nếu kho có quy tắc riêng, tệp phải hợp lệ. Kiểm bằng smoke.test.mjs, rà WAVE trên CSS và các tệp giao diện sản phẩm đã thay đổi, thử hai chế độ ở 1.100 và 1.440 px. Kiểm cả máy không có mạng, tên video dài và vai trò sau khi phục hồi công thức.

Nhãn nổi của thanh bên dùng chung một phần tử bên ngoài vùng cuộn. Khi trình duyệt hỗ trợ Popover, nhãn nằm trên lớp trên cùng. Biểu đồ dành chỗ cho số sau khi định dạng tiếng Việt, kể cả giá trị thập phân ở giữa trục. Màn hình không có kênh hướng dẫn nhập dữ liệu. Màn hình có kênh giữ riêng số liệu theo bài và theo ngày.

**PH-UI-001 · Live** · `tools/check-ui.mjs` chạy Chrome với kho mẫu tạm, kiểm tra hai độ rộng, khoảng cách trạng thái, nhãn khi dùng bàn phím, phối mẫu và các kiểu kết nối kênh. Chỉ cho phép yêu cầu đọc tới máy chủ thử nghiệm.

**PH-UI-001 · Live** · WAVE Card 2.4.1 dùng viền trên 1 px ở thân thẻ khi có văn bản. Nhóm gợi ý có mô tả dùng `data-card-text`, thông báo chờ dùng `role="status"`. Kiểm tra bằng `tools/check-ui.mjs` trên gợi ý, thông tin phiên bản và video.
