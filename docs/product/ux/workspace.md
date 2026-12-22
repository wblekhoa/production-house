---
id: production-house-ux-workspace
type: ux
product: production-house
title: "Kho làm việc trên máy"
status: active
updated: 2026-12-23
summary: "Lần đầu mở PH, đổi kho, xem mẫu, giữ công thức và rà lịch."
tags: [area/video, area/publish]
export: []
---

# Kho làm việc trên máy

- **PH-UI-001** · Mở PH là vào **Khám phá**. Gõ ý tưởng vào ô “Bạn muốn làm video gì?” để xem phong cách hợp kèm lý do. Chưa có ý tưởng thì chọn một ảnh theo cảm xúc hoặc theo chủ đề. Mỗi ảnh dẫn tới các phong cách cùng hướng.
- **PH-UI-001** · **Kho có gì** cho biết mỗi thư viện chứa gì, bao nhiêu mục và AI dùng nó thế nào. Gõ vào ô tìm để tra trong mọi thư viện, xóa chữ để trở lại. Kết quả chia theo đúng tên thư viện. Showcase và Âm thanh có trang riêng nên chỉ hiện số mục khớp, bấm vào để mở danh sách. Showcase và Âm thanh chỉ có trên menu khi đã có nội dung. Khi còn trống, chúng nằm ở dòng cuối của trang này. Tham khảo luôn có trên menu, vì nút Lưu link ở đó là chỗ thêm mục đầu tiên.
- **PH-UI-001** · Mỗi thẻ, trình phối và giỏ có một nút **Sao chép cho AI**. Bản sao có sẵn prompt, mã mục và tệp nguồn. Trên trang chỉ hiện phần để đọc.

- **PH-UI-001** · Vào Kỹ thuật, mở Nguồn GitHub và chọn OpenMontage. Bật Có prompt mẫu, mở Product Comparison, kiểm tra prompt gốc rồi chọn Sao chép cho AI hoặc Dùng làm mẫu. Thêm một phong cách từ thẻ khác và chọn Phối phong cách. Nguồn có ảnh thật hiện trên lưới, hướng dẫn chữ hiện trong Tra cứu bằng tên.

- **PH-UI-001** · Bật bằng `node ph.mjs sources enable` và mở lại PH. Vào Phong cách, chọn một hoặc nhiều mục ở Nguồn phong cách, tìm theo mã hoặc chất liệu, mở poster để xem công thức rồi chọn Dùng làm mẫu. Thêm thẻ khác để phối. Tải lại trang sau khi đồng bộ. Khi ngoại tuyến, các mục đã tải vẫn xem được.

- **PH-DATA-001** · Xem đường dẫn bằng `node ph.mjs doctor --check`. Khi thấy `uninitialized`, chọn `init --empty` nếu muốn kho trống. Mở bằng lối tắt hoặc `npm start`. Người dùng thấy hai mẫu trừ khi đã chọn khởi tạo trống. `doctor` cho biết ứng dụng, kho và chế độ. Khi đổi kho, mở lại PH. Bản nháp trình duyệt được phân tách theo ứng dụng và kho. Ghi chú cũ chưa gửi vẫn thuộc trình duyệt trước khi đổi.
- **PH-DATA-001** · Tạo dự án bằng `node ph.mjs new`. Quy trình ghi Phim ngắn và việc tiếp theo là khai bản dựng. Danh sách Công cụ & module chỉ có công cụ dùng được trên máy này.
- **PH-UI-001** · Gõ ý tưởng bằng lời thường ở Phong cách, có dấu hoặc không dấu. Ba thẻ đầu ghi lý do ở dòng “Hợp vì” và mô tả tiếng Việt. Chọn Xem thêm gợi ý để mở thêm sáu thẻ. Khi chỉ nhận ra mục đích, tiêu đề đổi thành Gợi ý theo mục đích video. Khi không nhận ra gì, trang đưa các nút cảm xúc và chủ đề để chọn tiếp.
- **PH-UI-001** · Khi gợi ý theo đề bài chưa có thẻ khớp, lệnh nói rõ và đưa ba điểm bắt đầu chung. Prompt sao chép từ giỏ góp ý chỉ dùng lệnh và tệp có trên bản vừa tải về. AI không duyệt hoặc đặt lịch thay chủ.
- **PH-DATA-002** · Chọn BLOOM. trong Phong cách, xem phim, dùng năm vai trò cho một brief khác. Đánh giá tốt lưu công thức trong kho. Đánh giá lại cùng phim không tạo thẻ thứ hai. Báo cáo trùng chỉ giúp xem xét, không thay tệp.
- **PH-COM-001** · `channels example` đưa mẫu, `channels review` chỉ ra hai bài quá sát cùng kênh. `overview` cho biết độ phủ của dữ liệu cục bộ. Xem [hướng dẫn](../../COMMUNICATIONS.md).

## PH-UI-001 · Điều hướng và khả năng đọc

Tên studio hiển thị ngay dưới Production House để phân biệt chế độ chạy. Thanh bên có hai nhóm. **Thư viện** để tra cứu. **Video của bạn** gồm Tất cả video, Lịch đăng, [Quản lý kênh](channels.md) và Hiệu quả nội dung. Trên điện thoại, thanh bên thu gọn sẵn, chỉ còn tên trang đang mở và nút Bộ lọc, để kết quả hiện ngay bên dưới. Nút ghi “đang lọc” khi có lựa chọn. Khi nhóm chỉ có hai dự án mẫu hoặc một trong hai, ảnh bìa lớn và nút Khám phá phong cách dẫn thẳng tới thư viện. Các nhóm sản xuất vẫn dùng lưới nhiều cột. Thống kê hiển thị bốn chỉ số riêng, chuyển thành hai cột khi không đủ chiều rộng. Lịch mới trống khi chưa có bài.

Khi thu gọn thanh bên, rê chuột hoặc dùng Tab để đọc tên mục. Nhấn Esc để ẩn nhãn. Trong Tổng quan, biểu tượng, tên và định dạng nằm bên trái. Trạng thái nằm bên phải và tên dài tự xuống dòng. Bàn làm việc, Trao đổi và Quy trình dùng cùng kiểu thẻ phẳng.

Biểu tượng chữ P có nút phát đưa bạn về **Khám phá**. Khi cuộn thư viện, tên nhóm nằm sát dưới các bộ lọc. Các thẻ gợi ý đặt ảnh ở trên, tên và mô tả ở dưới. Video vuông và phim dọc hiện đủ khung hình.

Mở **BLOOM.** để xem phim và thời lượng cạnh phần mô tả. Dùng **Sao chép cho AI** ngay trong phần **Prompt mẫu** hoặc **Phối lại 5 thẻ** ở **Công thức gốc**. Phần **Khi dựng lại** cho biết yếu tố cần giữ, có thể thay và cách kiểm tra. Bản sao kèm mã phiên bản và tệp nguồn.

Ảnh bìa Live Testimonial và Live Testimonial Clip là minh họa AI với nhân vật hư cấu. Thẻ tên, vai trò và phụ đề nhấn từ khóa minh họa cách dựng. Tên và lời thoại chỉ xuất hiện trên bìa. Khi bạn dựng phim mới, thư viện vẫn giữ ảnh mẫu để bảo vệ người tham gia phỏng vấn.

Trong Phong cách, chọn **Dùng làm mẫu** để mở trình phối và sửa yêu cầu. Các bộ lọc cho biết lựa chọn hiện tại. Kho chưa có tài liệu hiển thị hướng dẫn bắt đầu. Khi chưa có kênh hoặc bài đăng, từ Hiệu quả nội dung hoặc Lịch đăng có thể mở Quản lý kênh.

Trong Tổng quan, đường kẻ dưới tiêu đề và mô tả ngắn giúp phân biệt phần đầu thẻ với các nhóm gợi ý và thông tin phiên bản. Khung xem phim và chỉ số đơn giữ khoảng trống.

Trong Phong cách, xem trọn bố cục của ảnh dọc, ảnh ngang và phim mẫu. Thẻ và phần chi tiết dùng cùng poster gốc khi có trên máy. Video dọc và ngang nằm giữa khung phát, hiển thị đủ hình và thanh điều khiển. Trong Kỹ thuật, rê chuột lên thẻ có demo để xem chuyển động thật. Tài liệu chỉ có chữ và prompt có ảnh gần như trống nằm ở phần tra cứu gọn. Vẫn có thể tìm theo tên, sao chép và mở video nếu có nguồn phát.

Trong Công cụ & kinh nghiệm, ảnh ba khung trích từ video đã lưu giúp so sánh các thời điểm. Với nguồn GitHub, thẻ và phần chi tiết ưu tiên ảnh chụp từ dự án hoặc thẻ chia sẻ của GitHub. Khi thiếu ảnh, PH dùng sơ đồ minh họa. [Cách lấy ảnh](../../../README.md#ảnh-repo-trong-công-cụ--kinh-nghiệm). Chọn hình hoặc tên để mở bài học và xem nguồn.
