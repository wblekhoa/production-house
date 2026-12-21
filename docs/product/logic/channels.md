---
id: production-house-logic-channels
type: logic
product: production-house
title: "Quản lý kênh độc lập"
status: active
updated: 2026-12-21
summary: "Phạm vi tài khoản, thời điểm đo, duyệt và đối chiếu nhà cung cấp."
tags: [area/video, area/publish]
export: []
reqPrefix: PH-COM
relations:
  specifiedBy: [production-house-ux-channels]
  implements: [tools/social.mjs, tools/social-import.mjs, tools/social-store.mjs, tools/social-projection.mjs, tools/providers.mjs, test/social.test.mjs]
---

# Quản lý kênh độc lập

PH-COM-002 · `tools/social.mjs` dùng chung cho CLI và API loopback có kiểm tra Origin, phiên và kho. Cả hai chạy với quyền của người dùng trên máy. Mã duyệt chứng minh phiên bản nội dung, không xác thực danh tính. Kho phải thuộc người tin cậy. Mọi cập nhật trong `.local/social` dùng khóa độc quyền và đổi tên tệp cùng thư mục. Khi tiến trình chết giữa lần ghi, kiểm tra PID trong `write.lock` và sao lưu dữ liệu trước khi xử lý khóa cũ.

Kênh định danh bằng nền tảng và bí danh. Đích dịch vụ gắn cố định. Mã bài là duy nhất trong kênh. Nhiều lần đo cùng giờ phải cho kết quả giống nhau. Dòng lỗi làm hủy cả lần nhập. Giữ mã băm, chỉ số dòng và thời điểm đo. Không cộng số tích lũy nhiều lần. Tổng theo ngày độc lập với tổng theo bài. Gợi ý dùng mẫu gần ngày thứ bảy nhất trong khoảng 6–8 ngày và báo trung vị nếu đủ ba bài cùng nhóm. Bản xuất mẫu trong [hướng dẫn](../../COMMUNICATIONS.md).

Kiểm tra thời điểm tương lai, khoảng cách toàn kênh và chính sách của kho trước khi duyệt và gửi. Việc sửa nháp xóa duyệt trước đó. Lưu `pending` trước lệnh tạo. Lưu mã từ xa trước truy vấn lại. Đối chiếu đích, mã, chữ, giờ dự kiến và trạng thái. Chỉ `sent` có giờ gửi hợp lệ mới được tính đã đăng qua Buffer. Giữ `held` khi xung đột. Không chạy lại lệnh tạo sau timeout. Không ghi vào kế hoạch cũ. URL không khóa nội dung tệp từ xa, chủ kênh phải chọn URL bất biến. Xem `test/social.test.mjs` cho bộ kiểm thử giả lập.
