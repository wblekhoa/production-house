---
id: production-house-ux-workspace
type: ux
product: production-house
title: "Kho làm việc trên máy"
status: active
updated: 2026-12-24
summary: "Lần đầu mở TakeGrain, đổi kho, xem mẫu, giữ công thức và rà lịch."
tags: [area/video, area/publish]
export: []
---

# Kho làm việc trên máy

- **PH-UI-001** · Giao diện mặc định là tiếng Anh. Nút **EN | VI** nằm cuối thanh bên, trên điện thoại nằm góc trên bên phải. Bấm VI thì trang tải lại bằng tiếng Việt và nhớ lựa chọn trên trình duyệt đó. Ý tưởng gõ bằng tiếng Anh hay tiếng Việt đều tìm được ở cả hai ngôn ngữ. Tên video, tên kỹ thuật và bài học do studio tự viết giữ nguyên ngôn ngữ gốc.
- **PH-UI-001** · Mỗi trang thư viện mở bằng một dòng giới thiệu và số mục ở thanh trên cùng, không lặp lại tên trang. Thẻ âm thanh có sóng âm, độ dài thật và nút nghe. Bấm nghe bài khác thì bài đang phát dừng lại.
- **PH-UI-001** · Mở TakeGrain là vào **Explore**. Gõ ý tưởng vào ô “What video do you want to make?” để xem phong cách hợp kèm lý do. Chưa có ý tưởng thì chọn một ảnh theo cảm xúc hoặc theo chủ đề. Mỗi ảnh dẫn tới các phong cách cùng hướng.
- **PH-UI-001** · **What’s inside** cho biết mỗi thư viện chứa gì, bao nhiêu mục và AI dùng nó thế nào. Mỗi thư viện là một hộp riêng nằm ngang, bốn ảnh thẳng cột với nhau, để thấy cả sáu trong một màn hình máy tính. Phía dưới, mục By group chia nhỏ từng thư viện thành các nhóm kèm số mục, bấm vào là mở đúng nhóm đó. Riêng Sound có bốn âm thanh nghe thử. Điện thoại hiện ba ô mỗi hàng. Gõ vào ô tìm để tra trong mọi thư viện, xóa chữ để trở lại. Kết quả chia theo đúng tên thư viện. Showcase và Sound có trang riêng nên chỉ hiện số mục khớp, bấm vào để mở danh sách. Showcase và Sound chỉ có trên menu khi đã có nội dung. Khi còn trống, chúng nằm ở dòng cuối của trang này. References luôn có trên menu, vì nút Save link ở đó là chỗ thêm mục đầu tiên.
- **PH-UI-001** · Mỗi thẻ, trình phối và giỏ có một nút **Copy for AI**. Bản sao có sẵn prompt, mã mục và tệp nguồn. Trên trang chỉ hiện phần để đọc.
- **PH-UI-001** · Mọi biểu tượng giao diện lấy từ Iconsax: nét mảnh, bản đậm cho trang đang mở (chủ sản phẩm chọn 2026-12-24). Nút hành động có biểu tượng đứng trước chữ, mỗi việc một biểu tượng. Tab, bộ lọc, Cancel và Hide chỉ có chữ. Nút đóng của mọi hộp thoại và bảng chi tiết chỉ còn biểu tượng, vẫn có tên cho trình đọc màn hình.
- **PH-UI-001** · Khi mở hộp thoại, trang phía sau mờ đi và khung có viền đậm hơn thẻ. Thanh cuộn mảnh, không có rãnh và dừng trước góc bo của khung.
- **PH-UI-001** · Mở, đóng, gập và tải đều có chuyển động ngắn, dài nhất 0,3 giây, lúc đóng nhanh hơn lúc mở. Gập menu bên trái thì từng biểu tượng trượt về chỗ mới. Khung chờ chỉ hiện khi trang tải lâu. Đánh dấu bộ lọc không phát lại chuyển động. Máy bật giảm chuyển động thì mọi thứ đổi ngay.
- **PH-UI-001** · Khi cuộn một thư viện, nút lọc và tên nhóm đang xem ghim trên cùng thành một dải trắng, khép bằng một đường mảnh. Nút lọc luôn nằm trên một hàng. Phần chưa hiện mờ dần ở mép, có mũi tên để xem tiếp. Bấm nút lọc trên dải khi đang cuộn sâu thì danh sách mới hiện từ đầu.

- **PH-UI-001** · Vào Techniques, mở GitHub source và chọn OpenMontage. Bật Has a sample prompt, mở Product Comparison, kiểm tra prompt gốc rồi chọn Copy for AI hoặc Use as a template. Thêm một phong cách từ thẻ khác và chọn Mix styles. Nguồn có ảnh thật hiện trên lưới, hướng dẫn chữ hiện trong Look up by name.

- **PH-UI-001** · Bật bằng `node ph.mjs sources enable` và mở lại TakeGrain. Vào Styles, chọn một hoặc nhiều mục ở Style source, tìm theo mã hoặc chất liệu, mở poster để xem công thức rồi chọn Use as a template. Thêm thẻ khác để phối. Tải lại trang sau khi đồng bộ. Khi ngoại tuyến, các mục đã tải vẫn xem được.

- **PH-DATA-001** · Xem đường dẫn bằng `node ph.mjs doctor --check`. Khi thấy `uninitialized`, chọn `init --empty` nếu muốn kho trống. Mở bằng lối tắt hoặc `npm start`. Người dùng thấy hai mẫu trừ khi đã chọn khởi tạo trống. `doctor` cho biết ứng dụng, kho và chế độ. Khi đổi kho, mở lại TakeGrain. Bản nháp trình duyệt được phân tách theo ứng dụng và kho. Ghi chú cũ chưa gửi vẫn thuộc trình duyệt trước khi đổi.
- **PH-DATA-001** · Tạo dự án bằng `node ph.mjs new`. Workflow & checks ghi Short film và việc tiếp theo là khai bản dựng. Danh sách Tools & modules chỉ có công cụ dùng được trên máy này.
- **PH-UI-001** · Gõ ý tưởng bằng lời thường ở Styles, có dấu hoặc không dấu. Ba thẻ đầu ghi lý do ở dòng “Fits because” và mô tả ngắn. Chọn Show more suggestions để mở thêm sáu thẻ. Khi chỉ nhận ra mục đích, tiêu đề đổi thành Suggestions by video purpose. Khi không nhận ra gì, trang đưa các nút cảm xúc và chủ đề để chọn tiếp.
- **PH-UI-001** · Khi gợi ý theo đề bài chưa có thẻ khớp, lệnh nói rõ và đưa ba điểm bắt đầu chung. Prompt sao chép từ giỏ góp ý chỉ dùng lệnh và tệp có trên bản vừa tải về. AI không duyệt hoặc đặt lịch thay chủ.
- **PH-DATA-002** · Chọn BLOOM. trong Styles, xem phim, dùng năm vai trò cho một brief khác. Đánh giá tốt lưu công thức trong kho. Đánh giá lại cùng phim không tạo thẻ thứ hai. Báo cáo trùng chỉ giúp xem xét, không thay tệp.
- **PH-COM-001** · `channels example` đưa mẫu, `channels review` chỉ ra hai bài quá sát cùng kênh. `overview` cho biết độ phủ của dữ liệu cục bộ. Xem [hướng dẫn](../../COMMUNICATIONS.md).

## PH-UI-001 · Điều hướng và khả năng đọc

Tên studio hiển thị ngay dưới TakeGrain để phân biệt chế độ chạy. Thanh bên có hai nhóm. **Library** để tra cứu. **Your videos** gồm All videos, Schedule, [Channels](channels.md) và Performance. Trên điện thoại, thanh bên thu gọn sẵn, chỉ còn tên trang đang mở và nút Filters, để kết quả hiện ngay bên dưới. Chọn một trang thì menu tự gập lại. Nút ghi “on” khi có lựa chọn. Khi nhóm chỉ có hai dự án mẫu hoặc một trong hai, ảnh bìa lớn và nút Explore styles dẫn thẳng tới thư viện. Các nhóm sản xuất vẫn dùng lưới nhiều cột. Thống kê hiển thị bốn chỉ số riêng, chuyển thành hai cột khi không đủ chiều rộng. Lịch mới trống khi chưa có bài.

Khi thu gọn thanh bên, rê chuột hoặc dùng Tab để đọc tên mục. Nhấn Esc để ẩn nhãn. Trong Overview, biểu tượng, tên và định dạng nằm bên trái. Trạng thái nằm bên phải và tên dài tự xuống dòng. Workbench, Feedback & to-dos và Workflow & checks dùng cùng kiểu thẻ phẳng.

Biểu tượng chữ P có nút phát đưa bạn về **Explore**. Khi cuộn thư viện, tên nhóm nằm sát dưới các bộ lọc. Các thẻ gợi ý đặt ảnh ở trên, tên và mô tả ở dưới. Video vuông và phim dọc hiện đủ khung hình.

Mở **BLOOM.** để xem phim và thời lượng cạnh phần mô tả. Dùng **Copy for AI** ngay trong phần **Sample prompt** hoặc **Mix 5 cards again** ở **Original recipe**. Phần **When you rebuild it** cho biết yếu tố cần giữ, có thể thay và cách kiểm tra. Bản sao kèm mã phiên bản và tệp nguồn.

Ảnh bìa Live Testimonial và Live Testimonial Clip là minh họa AI với nhân vật hư cấu. Thẻ tên, vai trò và phụ đề nhấn từ khóa minh họa cách dựng. Tên và lời thoại chỉ xuất hiện trên bìa. Khi bạn dựng phim mới, thư viện vẫn giữ ảnh mẫu để bảo vệ người tham gia phỏng vấn.

Trong Styles, chọn **Use as a template** để mở trình phối và sửa yêu cầu. Các bộ lọc cho biết lựa chọn hiện tại. Kho chưa có tài liệu hiển thị hướng dẫn bắt đầu. Khi chưa có kênh hoặc bài đăng, từ Performance hoặc Schedule có thể mở Channels.

Trong Overview, đường kẻ dưới tiêu đề và mô tả ngắn giúp phân biệt phần đầu thẻ với các nhóm gợi ý và thông tin phiên bản. Khung xem phim và chỉ số đơn giữ khoảng trống.

Trong Styles, xem trọn bố cục của ảnh dọc, ảnh ngang và phim mẫu. Thẻ và phần chi tiết dùng cùng poster gốc khi có trên máy. Video dọc và ngang nằm giữa khung phát, hiển thị đủ hình và thanh điều khiển. Trong Techniques, rê chuột lên thẻ có demo để xem chuyển động thật. Tài liệu chỉ có chữ và prompt có ảnh gần như trống nằm ở phần tra cứu gọn. Vẫn có thể tìm theo tên, sao chép và mở video nếu có nguồn phát.

Trong Tools & lessons, ảnh ba khung trích từ video đã lưu giúp so sánh các thời điểm. Với nguồn GitHub, thẻ và phần chi tiết ưu tiên ảnh chụp từ dự án hoặc thẻ chia sẻ của GitHub. Khi thiếu ảnh, TakeGrain dùng sơ đồ minh họa. [Cách lấy ảnh](../../../README.md#ảnh-repo-trong-tools--lessons). Chọn hình hoặc tên để mở bài học và xem nguồn.
