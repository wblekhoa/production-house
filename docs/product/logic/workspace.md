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

**PH-UI-001 · Live** · `tooling/production-house/server/thumbnail-art.mjs` khai báo minh họa theo loại và mã, trả danh sách qua `library-covers.json`. Khi bổ sung phong cách, kiểm tra chủ thể ở chiều rộng 300 px. Chỉ dùng minh họa khi thiếu ảnh phù hợp. Kiểm tra cả khung ngang và dọc. Tuyến `thumbnail.svg` chỉ chọn hình có sẵn, không đọc đường dẫn từ tham số. Ảnh thật của studio thuộc kho riêng.

`tooling/production-house/projector/knowledge-library.mjs` dùng chung thứ tự chọn ảnh cho thẻ, gợi ý phối và chi tiết. Ảnh gốc, poster phim hoặc demo và khung hình liên kết đứng trước minh họa. Khung mở đầu gần như đơn sắc của video liên kết có thể dùng minh họa thay thế. Prompt có độ lệch chuẩn độ sáng dưới 10 trên thang 255 ở cỡ 48 × 27 px chuyển sang tra cứu gọn khi ảnh tải xong. Phép đo này chỉ phát hiện ảnh gần như đồng màu. Kiểm tra bằng `npm test` và `npm run test:ui` trên kho mẫu.

**PH-UI-001 · Live** · Kinh nghiệm lấy ba khung từ bảng ảnh 6 × 4 của video liên kết nếu đã chọn được khung phù hợp. Với tài liệu thiếu hình, dùng sơ đồ trong `tooling/production-house/server/lesson-art.mjs`. Trình phát chung giới hạn cả hai chiều theo vùng còn lại dưới tiêu đề, căn giữa và giữ nguyên tỷ lệ. Kiểm tra trong `smoke.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tools/capture-repo-covers.mjs` đọc danh sách nguồn và khung hình trong `shared/video/repo-covers.json` khi người dùng chạy lệnh. Với kho có ảnh trong README, ưu tiên khung mô tả rõ công cụ ở kích thước thẻ. Nếu chỉ có chữ, có thể dùng thẻ chia sẻ của GitHub. Mở Kinh nghiệm không tự tải ảnh bên ngoài. `tooling/production-house/server/repo-covers.mjs` chỉ phục vụ JPEG đã lưu trên máy theo mã nguồn đã khai báo. Giao diện so khớp mã tài nguyên và đường dẫn repo, chuyển về minh họa khi thiếu ảnh. Kiểm tra bằng `smoke.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tools/style-sources.mjs` đọc cây Git theo HEAD từng nguồn được hỗ trợ, tải các tệp theo cùng phiên bản và so mã Git từng tệp. Chỉ phân tích dữ liệu, kể cả mảng JSON của MG. Ghi nguyên tử theo từng nguồn sau khi kiểm tra mã, liên kết và ảnh. Nguồn lỗi giữ bản trước. Mặc định tắt, `sources enable` bật kiểm tra lúc mở máy chủ và mỗi giờ cho nguồn đã quá 24 giờ. `sources sync` chạy một lần. Kho có mã trùng được bảo toàn. Lemo ghép theo mã và đường dẫn repo. Kiểm chứng bằng `test/style-sources.test.mjs` và `npm run test:ui`.
