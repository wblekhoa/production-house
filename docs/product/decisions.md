---
id: production-house-decisions
type: decisions
product: production-house
title: "Quyết định kiến trúc"
status: active
updated: 2026-12-24
summary: "Kho độc lập, hồ sơ ngoài Git và bộ kết nối tương thích."
tags: [area/video, area/publish]
export: []
---

# Quyết định kiến trúc

**2026-12-24** · Chủ sản phẩm chọn TakeGrain và mẫu L4 C (lam tím) với chuyển sắc nhẹ. Giữ khóa cấu hình, địa chỉ cục bộ, đường dẫn dữ liệu và lối mở cũ để người dùng tiếp tục với kho hiện tại. Có thể hoàn tác nhận diện mà không cần chuyển dữ liệu. Kiểm tra bằng `tools/check-ui.mjs`.

**2026-12-23** · Giao diện ưu tiên tiếng Anh, theo yêu cầu của chủ sản phẩm. Bản tiếng Việt cũ được giữ làm ngôn ngữ thứ hai và đổi bằng nút EN | VI. Giữ cả hai là lựa chọn của AI, chờ chủ sản phẩm xác nhận. Câu tiếng Anh nằm trong mã, bảng tiếng Việt nằm riêng, không thêm thư viện. Tài liệu và nội dung studio tự viết chưa dịch, vì nội dung đó thuộc kho studio. Đổi mặc định bằng một dòng trong `i18n.mjs`.

**2026-12-23** · PH mở ở Khám phá thay cho Tất cả video, vì mục tiêu chính là tra phong cách theo ý tưởng và cho người chưa có ý tưởng một chỗ bắt đầu. Chủ sản phẩm giao tự làm đến khi xong, chưa xem từng lựa chọn. Bốn điểm thay quyết định ngày 2026-11-10 và 2026-11-11: menu xếp lại thành Thư viện và Video của bạn, có lại lối vào tra cứu mọi thư viện, Mẫu dựng ngắn chuyển từ Phong cách sang Kỹ thuật, và Kinh nghiệm đổi tên thành Công cụ & kinh nghiệm. Tên này giữ chữ kinh nghiệm vì kho studio có cả bài học lẫn công cụ. Không xóa dữ liệu, địa chỉ cũ vẫn mở. Quay lại bằng cách hoàn tác commit.

**2026-12-22** · Tìm style theo ý tưởng dùng bảng từ và nhãn có sẵn trong kho, chạy trên máy, không gọi dịch vụ AI. Nhãn nằm ở `shared/video/style-index.json`, tách khỏi dữ liệu đồng bộ để cập nhật nguồn không ghi đè. Nhãn do AI viết từ phần mô tả gốc, chưa đối chiếu từng ảnh. Đổi lại, từ chưa có trong bảng sẽ không ra gợi ý mà đưa các hướng gần. Đo trên 50 ý tưởng chưa dùng để chỉnh, hai AI chấm độc lập thấy 36 và 39 ý tưởng có gợi ý dùng được, bản trước là 5. Mục tiêu 45 chưa đạt. Hai kiểm thử cũ đổi theo: “bất động sản cao cấp” không còn ghim Glass Product Render, và “Quán cà phê” nay có thẻ phù hợp. Lựa chọn mặc định, chờ chủ sản phẩm xác nhận.

**2026-12-22** · Dự án tạo bằng `new` khai loại trung tính Phim ngắn trong `video.json`. Cách đoán loại cho dự án cũ giữ nguyên vì biên nhận kiểm tra gắn với mã loại. Đây là lựa chọn mặc định của bản sửa, chờ chủ sản phẩm xác nhận. Đổi lại bằng cách bỏ dòng khai trong `createDraft`. Kiểm tra bằng `test/first-run.test.mjs`.

**2026-12-21** · Tích hợp kỹ thuật và prompt qua cùng cơ chế đồng bộ phong cách. Ưu tiên dữ liệu đang có trong kho và ghép lúc đọc. Mỗi nguồn có bộ đọc giới hạn ở phần đã rà soát. Thư viện hiển thị ảnh có nguồn, mục chỉ có chữ nằm ở danh sách tra cứu. Có thể ngừng cập nhật bằng `sources disable`.

**2026-12-21** · Thư viện phong cách dùng bộ đọc riêng cho từng nguồn công khai theo yêu cầu đồng bộ của người dùng. Kho mã chỉ giữ bộ đọc và danh sách nguồn. Dữ liệu tải về ở bộ nhớ đệm của tài khoản máy, độc lập với dự án cá nhân. Có thể tắt kiểm tra mạng bằng `sources disable`.

**2026-12-21** · Bắt đầu lịch sử Git mới bằng danh sách tệp được rà soát. Tách thư mục dữ liệu để cập nhật ứng dụng mà không phải đồng bộ media, thông tin tài khoản hoặc lịch sử cá nhân. Chỉ các công cụ video tùy chọn còn cần bản cài tương thích.

**2026-12-21** · [Quản lý kênh](logic/channels.md) dùng mã trong ứng dụng cho cả kho mới và kho đã kết nối. Kế hoạch cũ chỉ đọc. Lịch mới có kho riêng để hai hệ thống không gửi cùng một lệnh.
