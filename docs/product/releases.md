---
id: production-house-releases
type: releases
product: production-house
title: "Lịch sử phiên bản"
status: active
updated: 2026-12-24
summary: "Khởi tạo ứng dụng độc lập với hai mẫu và quản lý kênh."
tags: [area/video, area/publish]
export: []
---

# Lịch sử phiên bản

## 2026-12-24 · Prompt cụ thể hơn

PH-UI-001 · Prompt phối tả rõ hình ảnh của từng phong cách, bằng tiếng Anh hoặc tiếng Việt. Trên [điện thoại](ux/workspace.md), menu tự gập sau khi chọn trang. Biểu tượng của giao diện chuyển sang Iconsax, trang đang mở dùng bản đậm. Nhãn chú thích ẩn khi bấm nút, không còn hiện chữ cũ.

## 2026-12-24 · TakeGrain

PH-UI-001 · Đổi tên hiển thị và biểu tượng trên thanh bên, tab trình duyệt và lối tắt macOS tạo mới. Giữ nguyên lệnh `ph.mjs`. Repo và địa chỉ trang đổi sang `takegrain`, địa chỉ cũ vẫn mở được. PH-DATA-001 · Người mới có kho ở `~/TakeGrain/Data`, kho cũ được giữ và dùng tiếp.

## 2026-12-24 · Sẵn sàng chia sẻ

PH-DATA-002 · README tiếng Anh cho người mới, [bản tiếng Việt đầy đủ](../../README.vi.md) và [trang nguồn bên ngoài](../THIRD-PARTY.md). Phát hành theo giấy phép [MIT](../../LICENSE). Bài kiểm tra gợi ý phong cách không còn đọc kho đã đồng bộ trên máy.

## 2026-12-23 · Giao diện tiếng Anh và thư viện gọn hơn

PH-UI-001 · [Giao diện](ux/workspace.md) mặc định tiếng Anh, có nút EN | VI. What’s inside xếp mỗi thư viện một hộp riêng với bốn ảnh, kể cả References, và Sound nghe thử tại chỗ. Bên dưới là các nhóm nhỏ của từng thư viện kèm số mục, bấm để mở thẳng. Sound có trình phát riêng với độ dài thật. Đầu mỗi trang thư viện chỉ còn một dòng. Chữ trong nút lọc không còn bị cắt. Khi cửa sổ thấp, thanh bên cuộn trọn và nút ngôn ngữ luôn trong tầm tay. Video chi tiết trên điện thoại không còn bị ép tiêu đề. Nút hành động có biểu tượng, hộp thoại đóng bằng dấu ×, nền sau mờ đi và thanh cuộn mảnh nằm gọn trong khung. Viền thẻ chọn trên nền xám đậm hơn. Mở, đóng, gập và tải có chuyển động ngắn, theo cài đặt giảm chuyển động của máy. Khi cuộn thư viện, bộ lọc và tên nhóm ghim thành một dải gọn, có cả ở Showcase.

## 2026-12-23 · Khám phá và Kho có gì

PH-UI-001 · [Khám phá](ux/workspace.md) là trang mở đầu, bắt đầu từ ý tưởng hoặc từ ảnh theo cảm xúc và chủ đề. Kho có gì giải thích từng thư viện. Mẫu dựng ngắn chuyển sang Kỹ thuật. Mỗi thẻ còn một nút Sao chép cho AI, mã mục và đường dẫn tệp nằm trong bản sao. Bài gốc của nguồn giữ nguyên văn nên có thể còn tên tệp. Trên điện thoại, bộ lọc gập sau một nút để kết quả hiện trước. Tất cả video không còn bị cắt mép, đủ nút Lưới và Dòng thời gian.

## 2026-12-22 · Tìm style theo ý tưởng

PH-UI-001 · [Phong cách](ux/workspace.md) hiểu ý tưởng gõ bằng lời thường. Mỗi gợi ý có lý do và mô tả tiếng Việt. Khi chưa có style khớp, trang đưa các hướng cảm xúc và chủ đề.

## 2026-12-22 · Lần đầu dùng đúng hơn

- PH-UI-001 · [Gợi ý phong cách](ux/workspace.md) khớp theo cụm từ và nói rõ khi chưa có thẻ phù hợp. Prompt góp ý và hướng dẫn chỉ nêu lệnh có trong ứng dụng. Số ở Có prompt mẫu đúng ngay từ đầu.
- PH-DATA-001 · Dự án mới là Phim ngắn, không bị chặn vì giọng đọc chưa khai. Danh sách công cụ chỉ gồm công cụ có thật. [Máy chủ cục bộ](logic/workspace.md) từ chối tên miền lạ ở mọi tuyến.

## 2026-12-22 · Ảnh bìa phỏng vấn

PH-UI-001 · Live Testimonial và công thức clip dùng chung ảnh minh họa ngoại tuyến. Thẻ tên và phụ đề mẫu co giãn theo khung hình. Các thẻ này không lấy khung hình từ video của người dùng.

## 2026-12-22 · Thư viện và logo Production House

PH-UI-001 · [Phong cách và kỹ thuật](ux/workspace.md) căn hàng ảnh, tiêu đề và thao tác. Tiêu đề nhóm theo sát thanh lọc khi cuộn. Chi tiết phim mẫu tách prompt, công thức và hướng dẫn. Thanh bên và tab trình duyệt dùng logo chữ P có nút phát.

## 2026-12-21 · Kỹ thuật và prompt theo nguồn

PH-UI-001 · [Thư viện GitHub](logic/workspace.md#nguon-github) nhận thêm 19 nguồn. Tìm, sao chép và phối prompt gốc từ DirectorSKILL, OpenAI Skills, OpenMontage và MG Styles. Mẫu MG gắn vào thẻ hiện có. Các mục xung đột với kho trên máy được lọc trước khi hiển thị.

## 2026-12-21 · Cập nhật phong cách từ GitHub

PH-UI-001 · [Phong cách](ux/workspace.md) có bộ lọc theo nguồn, poster, liên kết tới đúng phiên bản và cách phối bằng mã. Đồng bộ theo yêu cầu hoặc tự động khi đã bật. Ba nguồn đầu tiên là C++ 3D Styles, Lemo Opuscar và MG Styles.

## 2026-12-21 · Ảnh xem trước trong thư viện

PH-UI-001 · [Phong cách](ux/workspace.md) dùng poster gốc khi có và giữ trọn ảnh dọc. Kinh nghiệm có ảnh từ video đã lưu, ảnh dự án GitHub và sơ đồ minh họa dự phòng. Lệnh `node tools/capture-repo-covers.mjs` tạo lại ảnh GitHub trên máy. Trình phát căn giữa video theo đúng tỷ lệ và giữ thanh điều khiển trong khung. Kỹ thuật giữ video khi rê chuột, còn Tham khảo thu gọn ảnh gần như trống. Bản cài mới có thể dùng các minh họa mà không cần dữ liệu studio.

## 2026-12-21 · Phân cách nội dung thẻ

PH-UI-001 · Áp dụng WAVE Card 2.4.1 cho thẻ có nội dung chữ, kể cả gợi ý tải sau khi mở video.

## 2026-12-21 · Kiểm tra trước lần mở đầu tiên

PH-DATA-001 · AI có thể kiểm tra đường dẫn và công cụ bằng `doctor --check` trước khi tạo kho. PH-UI-001 · Bổ sung `npm run test:ui` để chạy lại kiểm tra giao diện với dữ liệu mẫu tạm.

## 2026-12-21 · Đồng bộ giao diện máy tính

PH-UI-001 · [Không gian làm việc](ux/workspace.md) dùng thẻ phẳng, nhãn điều hướng khi dùng bàn phím, bộ lọc thư viện và hộp thoại theo WAVE. Biểu đồ tự chừa chỗ cho số dài. [Quản lý kênh](ux/channels.md) chia nhóm trường theo mục đích và hướng dẫn theo kết nối.

## 2026-12-21 · Quản lý kênh và thẻ tổng quan

PH-COM-002 · [Giao diện](ux/channels.md) và [quy tắc dữ liệu](logic/channels.md) cho hồ sơ riêng, nhập CSV/JSON, so sánh cùng tuổi bài, lịch duyệt, YouTube và Buffer. Dùng WAVE Card 2.4 dạng phẳng cho tổng quan và số liệu. Đặt nhãn trạng thái video ở mép phải của đầu thẻ. Kế hoạch cũ chỉ đọc. Không di chuyển dữ liệu, không tự chạy thu thập hay gửi bài.

## 2026-12-21 · Giao diện WAVE

PH-UI-001 · Đóng gói WAVE Core cho máy mới, dùng màu và kích thước theo vai trò, chỉnh chữ tiếng Việt, thẻ mẫu, điều hướng, bảng số liệu và trạng thái lịch trống.

## 2026-12-21 · Ứng dụng

- PH-DATA-001 · Khởi tạo kho riêng, chọn hồ sơ studio, lối tắt máy tính, lưu nháp theo kho, kiểm tra định danh trước khi đọc hàng đợi phản hồi và giới hạn chạy mã.
- PH-DATA-002 · POP., BLOOM., 21 thẻ nguồn, phối vai trò, học từ đánh giá và báo cáo tệp trùng.
- PH-COM-001 · Hướng dẫn xây kênh, bộ YouTube MIT, rà lịch và số đo từ JSON. Chưa cung cấp kết nối tài khoản tự động cho máy mới.

Kiểm lại với `npm test`, `npm run privacy` trong bản Git và [hướng dẫn dùng thử](../../README.md).
