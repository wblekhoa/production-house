---
id: production-house-decisions
type: decisions
product: production-house
title: "Quyết định kiến trúc"
status: active
updated: 2026-12-22
summary: "Kho độc lập, hồ sơ ngoài Git và bộ kết nối tương thích."
tags: [area/video, area/publish]
export: []
---

# Quyết định kiến trúc

**2026-12-22** · Dự án tạo bằng `new` khai loại trung tính Phim ngắn trong `video.json`. Cách đoán loại cho dự án cũ giữ nguyên vì biên nhận kiểm tra gắn với mã loại. Đây là lựa chọn mặc định của bản sửa, chờ chủ sản phẩm xác nhận. Đổi lại bằng cách bỏ dòng khai trong `createDraft`. Kiểm tra bằng `test/first-run.test.mjs`.

**2026-12-21** · Tích hợp kỹ thuật và prompt qua cùng cơ chế đồng bộ phong cách. Ưu tiên dữ liệu đang có trong kho và ghép lúc đọc. Mỗi nguồn có bộ đọc giới hạn ở phần đã rà soát. Thư viện hiển thị ảnh có nguồn, mục chỉ có chữ nằm ở danh sách tra cứu. Có thể ngừng cập nhật bằng `sources disable`.

**2026-12-21** · Thư viện phong cách dùng bộ đọc riêng cho từng nguồn công khai theo yêu cầu đồng bộ của người dùng. Kho mã chỉ giữ bộ đọc và danh sách nguồn. Dữ liệu tải về ở bộ nhớ đệm của tài khoản máy, độc lập với dự án cá nhân. Có thể tắt kiểm tra mạng bằng `sources disable`.

**2026-12-21** · Bắt đầu lịch sử Git mới bằng danh sách tệp được rà soát. Tách thư mục dữ liệu để cập nhật ứng dụng mà không phải đồng bộ media, thông tin tài khoản hoặc lịch sử cá nhân. Chỉ các công cụ video tùy chọn còn cần bản cài tương thích.

**2026-12-21** · [Quản lý kênh](logic/channels.md) dùng mã trong ứng dụng cho cả kho mới và kho đã kết nối. Kế hoạch cũ chỉ đọc. Lịch mới có kho riêng để hai hệ thống không gửi cùng một lệnh.
