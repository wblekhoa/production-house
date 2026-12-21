---
id: production-house-communications
type: guide
product: production-house
title: "Xây kênh, lên lịch và đo hiệu quả"
status: active
updated: 2026-12-21
summary: "Đánh giá các kỹ năng hiện có, cách chạy ngoại tuyến và lộ trình tích hợp đa kênh."
tags: [area/video, area/publish]
export: []
---

# Xây kênh, lên lịch và đo hiệu quả

**Bắt đầu bằng mục tiêu của kênh.** Chọn người muốn tiếp cận, điều muốn họ làm sau khi xem và một chỉ số có thể kiểm tra. Nếu chưa có dữ liệu, hãy làm một thử nghiệm nhỏ và ghi rõ giả thuyết.

> Đọc docs/COMMUNICATIONS.md. Tôi xây kênh dạy làm đồ chơi cho người mới, mỗi tuần có 4 giờ. Hãy đề xuất 3 trụ cột, lên lịch thử hai tuần cho YouTube và Instagram, dùng một buổi quay cho cả hai. Dùng channels review để kiểm tra. Chỉ đưa bản nháp và cách đo, không đăng.

## Đã có gì và còn thiếu gì?

Đánh giá theo mã và hướng dẫn sẵn có. Một **kỹ năng** ở đây có thể là tài liệu để AI làm theo, một lệnh kiểm tra hoặc một kết nối đã cài. Tài liệu không tự chạy nền. Chạy `node ph.mjs doctor` để xác định chế độ.

| Nhu cầu | Studio đã kết nối và cấu hình | Bản clone mới |
|---|---|---|
| Sản xuất | Quy trình riêng cho nhiều dạng video, kiểm tra âm thanh và bàn giao | Bàn làm việc, style, prompt, mẫu 3D, công cụ kịch bản và quy trình duyệt |
| YouTube | `youtube-optimize` điều phối bộ kỹ năng, kèm quy tắc riêng của studio | 11 hướng dẫn và 6 chương trình Python chạy cục bộ bên dưới |
| Quản lý lịch | `social-publishing`, thiết lập kênh, kiểm tra sẵn sàng, đề xuất lịch, xác nhận từ hệ thống đăng | Mẫu JSON và [kiểm tra lịch](../tools/channels.mjs) theo tài khoản. Chưa tạo lịch ở nhà cung cấp |
| Số liệu | Trình đọc analytics, bộ thu và quy trình nhập file theo nền tảng, phụ thuộc quyền và phiên đăng nhập | `channels overview` đọc kho hiện tại. `review` phân tích tệp riêng, không ghi vào dashboard |
| Bình luận | Hướng dẫn phản hồi và hỗ trợ trình duyệt. Mức hỗ trợ tuỳ nền tảng và phiên | Soạn nháp theo ngữ cảnh, có bước chuyển cho người duyệt |
| Tăng trưởng đa kênh | Có hướng dẫn theo tác vụ. Cấu hình, lịch và giọng riêng gắn với studio | Có quy trình dưới đây. Còn thiếu hồ sơ kênh chuẩn, vòng thử nghiệm tự động và hướng dẫn chuyên sâu từng mạng |

Căn cứ kiểm tra trong bản cài có kết nối gồm `.agents/skills/social-publishing`, `.agents/skills/youtube-optimize`, `docs/SOCIAL-PUBLISHING-STUDIO-SETUP.md`, `docs/YOUTUBE-NATIVE-SETUP.md`, `docs/SOCIAL-REPLY-GUIDELINE.md`, `docs/SOCIAL-BROWSER-HELPERS.md` và các quy tắc `analytics`, `publish`, `social-browser` trong `docs/product/logic/` của studio đó. Trong bản clone, xem [bộ kết nối](../studio.mjs), [lệnh](../ph.mjs) và [kiểm thử](../test/channels.test.mjs). Chưa có bằng chứng thu tự động liên tục cho mọi mạng. Một lần đọc thành công chỉ xác nhận dữ liệu đang có.

## 1 · Người phụ trách chiến lược

Ghi brief ở thư mục dữ liệu mà `doctor` báo, ví dụ `channels/garden/brief.md`. Tạo thư mục này nếu cần. Mỗi kênh một tên nội bộ, tài khoản, ngôn ngữ, múi giờ, người duyệt, ngân sách thời gian và giới hạn thương hiệu. Không đưa khoá truy cập vào brief.

- Viết một câu hứa với một nhóm người cụ thể. Ví dụ “Mỗi cuối tuần bạn làm xong một món đồ chơi từ vật liệu ở nhà”.
- Chọn ba trụ cột. Mỗi trụ cần một nhu cầu, một định dạng lặp lại, ba đề tài và một tín hiệu thành công. Ví dụ hướng dẫn hoàn chỉnh, sửa lỗi thường gặp, thử cách làm của khán giả.
- Lập bảng chủ đề × kênh. Với mỗi ý tưởng, chỉ định bản gốc, phần quay dùng chung, câu mở đầu, bằng chứng thị giác, lời mời hành động và chỉ số riêng mỗi phiên bản.

| Kênh | Biến thể từ một lần quay | Tín hiệu thử nghiệm nếu có dữ liệu |
|---|---|---|
| YouTube dài | Đưa thành phẩm lên đầu, dạy từng bước, thêm chương và tập kế | Tỷ lệ nhấp theo nguồn hiển thị và đường giữ chân |
| Shorts, TikTok, Reels | Một lỗi, một cách sửa, một kết quả lặp được. Thử hai câu mở | Tỷ lệ xem tiếp hoặc xem hết theo từng nền tảng |
| Instagram, Facebook | Chuỗi ảnh các bước, kèm câu hỏi về vật liệu | Lượt lưu, chia sẻ, bình luận thực sự hỏi cách làm |
| LinkedIn | Phân tích một lựa chọn thiết kế có ảnh trước và sau | Phản hồi từ nhóm mục tiêu hoặc yêu cầu tư vấn |
| Threads, Pinterest | Một câu hỏi có ngữ cảnh hoặc một ảnh hướng dẫn gắn đường dẫn | Hội thoại có nội dung hoặc lượt nhấp đi tiếp |

## 2 · Biên tập YouTube

Đọc đúng tệp `tooling/vendor/youtube-agent-skill/skills/yt-<tên>/UPSTREAM-SKILL.md` theo việc cần làm. Các tệp này là tài liệu tham khảo, chưa cài thành agent tự chạy. Ưu tiên yêu cầu của chủ kênh và bằng chứng thật. [Nguồn](https://github.com/Jakeschincariol/youtube-agent-skill/tree/a2feb2104981a375ffd4f87ee04f4f5344ac43c6) · [MIT](../tooling/vendor/youtube-agent-skill/LICENSE) · [Mẫu giọng](../tooling/vendor/youtube-agent-skill/templates/voice.md).

| Công việc | Hướng dẫn | Đầu ra |
|---|---|---|
| Kênh và đề tài | [audit](../tooling/vendor/youtube-agent-skill/skills/yt-audit/UPSTREAM-SKILL.md), [plan](../tooling/vendor/youtube-agent-skill/skills/yt-plan/UPSTREAM-SKILL.md), [viral](../tooling/vendor/youtube-agent-skill/skills/yt-viral/UPSTREAM-SKILL.md) | Kiểm kê, giả thuyết, danh sách tập |
| Lời và hình | [script](../tooling/vendor/youtube-agent-skill/skills/yt-script/UPSTREAM-SKILL.md), [edit](../tooling/vendor/youtube-agent-skill/skills/yt-edit/UPSTREAM-SKILL.md), [shorts](../tooling/vendor/youtube-agent-skill/skills/yt-shorts/UPSTREAM-SKILL.md) | Câu mở, bản dựng, đoạn có thể tách |
| Đóng gói | [package](../tooling/vendor/youtube-agent-skill/skills/yt-package/UPSTREAM-SKILL.md), [seo](../tooling/vendor/youtube-agent-skill/skills/yt-seo/UPSTREAM-SKILL.md), [chapters](../tooling/vendor/youtube-agent-skill/skills/yt-chapters/UPSTREAM-SKILL.md) | Tiêu đề, ảnh bìa, mô tả, chương |
| Sau đăng | [retention](../tooling/vendor/youtube-agent-skill/skills/yt-retention/UPSTREAM-SKILL.md), [comment](../tooling/vendor/youtube-agent-skill/skills/yt-comment/UPSTREAM-SKILL.md) | Điểm tụt người xem, chủ đề phản hồi, thử nghiệm mới |

Thử ngoại tuyến với Python 3 từ thư mục ứng dụng.

```sh
python3 -I -B tooling/vendor/youtube-agent-skill/skills/yt-package/title.py --title "I made a paper robot in one hour" --thumb "ONE SHEET"
```

Năm công cụ còn lại là `hookscore.py` (câu mở), `deadair.py` (khoảng trống theo phụ đề), `chapters.py` (mốc chương), `swipe.py` (so sánh tập video tham khảo), `retention.py` (CSV giữ chân). Xem đầu mỗi tệp để chọn đầu vào. Phép chấm chữ của title và hookscore dựa trên tiếng Anh. Với tiếng Việt, đọc thành tiếng và đánh giá thủ công. Không dùng điểm này để loại ý tưởng hoặc dự báo lượt xem.

## 3 · Điều phối lịch

```sh
node ph.mjs channels example
node ph.mjs channels review
node ph.mjs channels overview
```

Dùng đầu ra `example` làm mẫu, lưu ngoài repo dưới dạng UTF-8 rồi chạy `node ph.mjs channels review "/đường/dẫn/lịch.json"`. Mẫu cố ý có hai bài cùng kênh cách nhau 60 phút và một bài khác mạng. Kết quả đúng là một cảnh báo. `minGapHours` là lựa chọn của chủ kênh. Đặt 0 vẫn cảnh báo trùng giờ. Chạy riêng từng nhóm nếu quy tắc khác nhau.

1. Chốt nền tảng `platform`, bí danh `account`, loại bài `surface`, mã `id` và giờ `at` dạng ISO có độ lệch UTC. Ghi múi giờ hiển thị `timeZone`. So cả nội dung giống nhau giữa các kênh bằng mắt.
2. Rà quyền sử dụng media, phụ đề, ảnh bìa, đường dẫn, nhãn, đúng người nhận và khung giờ địa phương. Trình người duyệt danh sách cuối. Bản nháp là `draft`.
3. Chỉ thao tác thật khi có quyền cho đúng tài khoản, bài và thời điểm. Trong studio tương thích, đọc hướng dẫn tại đó, có thể dùng `publish:agent-brief`, `publish:ready` và `publish:suggest-schedule` ở chế độ xem trước. Không tự chạy lệnh ghi.
4. Đã đặt lịch cần có xác nhận `scheduled` cùng mã từ nhà cung cấp. Chỉ chuyển sang `published` sau khi kiểm tra lại bài đã đăng, mã bài và giờ thực. Khi kết quả mơ hồ, dừng để đối soát trước khi thử lại.

## 4 · Phân tích và cộng đồng

Chốt kênh, khoảng ngày, múi giờ, chỉ số, nguồn và quyền đọc. Ưu tiên bản xuất được phép từ chủ kênh. Giữ bản gốc bên ngoài Git, loại thông tin cá nhân thừa. Xuất riêng từng kênh nếu cần. Ở bản cài mới, AI chuyển dữ liệu đã kiểm tra sang `observations` theo mẫu. Không có bộ đọc tự động mọi loại CSV.

- Ghép đúng `platform + account + surface + id`. Mỗi lần đo ghi `source` và `observedAt`, sau khi đăng. Để trống chỉ số thiếu. `0` là số đo thực. Lệnh trả lần đo gần nhất của từng bài, không cộng các ảnh chụp tích luỹ. Nó kiểm tra cấu trúc, không xác thực bài thật.
- Đề xuất so tại 24 giờ và 7 ngày, cùng kênh, định dạng và tuổi bài. Báo độ phủ trước khi kết luận. Phân biệt lượt xem với lượt hiển thị. Chỉ tính tỷ lệ khi có mẫu số phù hợp. Chọn một giả thuyết và một biến thay đổi cho vòng sau.
- Đọc cả bài và chuỗi trao đổi trước khi phản hồi. Phân biệt câu hỏi thật, chia sẻ, phản biện và khiếu nại. Viết một câu trả lời có ích theo giọng kênh. Chuyển trường hợp nhạy cảm hoặc chưa rõ sự thật cho người phụ trách. Bản nháp chưa được phép gửi.

> Từ tệp đã xuất, cho tôi biết bài nào có đủ dữ liệu để so sau 7 ngày. Tách riêng từng kênh. Đưa 2 nhận xét có số liệu, 1 giả thuyết chưa kiểm chứng và 1 đề bài cho video kế tiếp. Nếu thiếu bằng chứng thì nói rõ thiếu gì.

## Thứ tự nâng cấp đề xuất

| Ưu tiên | Phụ trách và việc cần làm | Điều kiện nghiệm thu |
|---|---|---|
| P0 · có trong bản này | Biên tập dùng hướng dẫn, mẫu và công cụ đọc cục bộ | Máy mới kiểm được một xung đột, phân biệt số 0 với thiếu, không cần đăng nhập |
| P1 · hồ sơ và nhập liệu | Kỹ thuật cùng chủ kênh xây trình tạo hồ sơ, nhập CSV YouTube trước, sau đó TikTok, Meta và LinkedIn. Tách bộ kết nối khỏi studio cũ | Hai người dùng không thấy dữ liệu nhau. Nhập lại cùng file không nhân đôi. Từng số đo truy được nguồn. Mất quyền phải báo rõ |
| P1 · lịch thật | Điều phối triển khai kết nối từng nhà cung cấp sau bước chỉ đọc. Thêm duyệt từng phiên bản và đối soát từ xa | Thử trên kênh được cho phép, lịch trùng bị chặn, thử lại không tạo bài thứ hai, phân biệt đặt lịch và đã đăng |
| P2 · phát triển kênh | Chiến lược và biên tập làm bộ riêng cho từng mạng, hiệu chỉnh tiếng Việt, báo cáo tuần gắn lại với brief và style | Từ một chiến dịch ra ba bản phù hợp kênh. Mỗi kết luận dẫn đến dữ liệu cùng kỳ và một thử nghiệm có người duyệt |
| P3 · truyền thông rộng hơn | Thương hiệu, cộng đồng và PR bổ sung thư viện thông điệp, email, báo chí, hợp tác, xử lý khủng hoảng và bàn giao | Diễn tập một chiến dịch và một sự cố bằng dữ liệu giả. Có người chịu trách nhiệm, nơi chuyển cấp và nhật ký phê duyệt |

Đo tiến bộ bằng thời gian tới bản nháp đầu, tỷ lệ bài có dữ liệu hợp lệ, lịch trùng, số lần phải sửa nhầm kênh và tỷ lệ thử nghiệm có kết luận. Chưa có đường cơ sở cho người dùng mới.
