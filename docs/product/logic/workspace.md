---
id: production-house-logic-workspace
type: logic
product: production-house
title: "Tách dữ liệu và tích hợp"
status: active
updated: 2026-12-24
summary: "Ranh giới dữ liệu, quyền chạy công cụ, nhận diện phim và bằng chứng lịch."
tags: [area/video, area/publish]
export: []
reqPrefix: PH-DATA
relations:
  specifiedBy: [production-house-ux-workspace]
  implements: [workspace.mjs, studio.mjs, tools/catalog.mjs, tools/channels.mjs, test/workspace.test.mjs, test/channels.test.mjs, test/first-run.test.mjs, test/idea-lookup.test.mjs, test/explore.test.mjs]
---

# Tách dữ liệu và tích hợp

### PH-DATA-001 · Vị trí và quyền

**Live** · `doctor --check` xác định kho mà không tạo thư mục, chép phim hoặc lưu hồ sơ. Kho chưa khởi tạo trả `uninitialized` với hai số đếm `null`. Kho hợp lệ trả `ready`. Sai cờ của `init` hay `doctor` và thư mục không được nhận diện đều báo lỗi. Giữ hành vi tạo mẫu của `doctor`. Kiểm tra bằng `test/onboarding.test.mjs`.

`PH_DATA_DIR` → hồ sơ theo đường dẫn tuyệt đối của app trong `~/.config/production-house/` → `~/TakeGrain/Data`, hoặc `~/Production House/Data` nếu kho cũ đã có và chưa có kho mới. Chỉ kho được đánh dấu mới được dùng lại ở chế độ mặc định. Từ chối đường dẫn lồng nhau và liên kết thay thế thư mục cốt lõi. Khởi tạo bằng đổi tên thư mục tạm. Hồ sơ studio có quyền nạp mã bên ngoài khi được chọn rõ ràng. Ở chế độ dữ liệu, registry, công cụ và giao diện đến từ ứng dụng. QA cần chạy mã dự án trả về unknown. Xem trước cảnh là lệnh riêng chạy mã, chỉ dành cho nguồn tin cậy.

`127.0.0.1` phục vụ trình duyệt cục bộ. Lối tắt nhận diện máy chủ bằng SHA-256 của hai đường dẫn. Bộ nhớ trình duyệt cho nội dung dùng cùng định danh, yêu cầu API mang định danh sai bị từ chối. Đây là tách dữ liệu theo cấu hình, không cung cấp xác thực nhiều người trên một máy chủ dùng chung.

**PH-DATA-001 · Live** · Mọi tuyến chỉ nhận Host `127.0.0.1:<cổng>`, Host khác nhận 403 `forbidden_host`. Mở trang bằng `localhost` được chuyển sang `127.0.0.1`. Kiểm tra bằng `test/first-run.test.mjs`.

**PH-DATA-001 · Live** · `new` khai `productionRecipe: short-film` (Phim ngắn) khi hợp đồng kiểm tra đang dùng có loại này. Loại này cần bản dựng, chỉ xét kịch bản và giọng đọc khi `video.json` có khai `script` hoặc `voiceStatus`. Dự án chưa khai loại vẫn được đoán như trước. Danh sách công cụ của video chỉ gồm tệp có thật trong ứng dụng hoặc studio đã kết nối. Kiểm tra bằng `test/first-run.test.mjs`.

### PH-DATA-002 · Tái sử dụng

Một bản xem thử cho mỗi mẫu trong Git. Khởi tạo sao chép sang kho để sửa độc lập. Đánh giá tốt đóng gói phim, poster, công thức và trường thiếu dưới `output/ph-style-<sha256>`. Khi mẫu trùng mã băm, thẻ gốc giữ vai trò và nhận ghi chú. Báo cáo trùng so kích thước, định danh ổ và inode rồi SHA-256. Mặc định giới hạn 2 GB dữ liệu đọc, `--deep` mở rộng phạm vi và `--all-bytes` gỡ hạn mức. Số byte lặp theo logic có thể khác dung lượng thật.

### PH-COM-001 · Lịch và số liệu

Xem [hợp đồng đầu vào](../../COMMUNICATIONS.md). So khoảng cách theo nền tảng, tài khoản và bề mặt đăng. Mỗi bài có ID duy nhất trong nhóm. Bản đo cần nguồn và thời điểm hợp lệ của một bài đã đăng. Giữ lần đo gần nhất, phân biệt thiếu với số không. Lệnh review chỉ phân tích, xem [kết nối và lịch mới](channels.md). `npm test` kiểm các luồng này và máy chủ mẫu.

### PH-UI-001 · WAVE trên máy

PH đóng gói WAVE Core 0.23.0 (nguồn sinh 8bfab1ff) và các mẫu Card, Toolbar, Sidebar Rail, Modal, Chip, Tooltip. Đã đối chiếu với WAVE 6d91b990. Trình duyệt tải Core, các mẫu, rồi mới tới CSS của PH. `smoke.test.mjs` kiểm tra các biến CSS bắt buộc có định nghĩa trong bộ tệp đóng gói. Không cần checkout WAVE cho chế độ độc lập. Dùng font hệ thống khi máy không có Google Sans Flex hoặc Plus Jakarta Sans. Bộ biểu tượng đầy đủ có thể đọc từ WAVE_ROOT.

Khi chưa có bài ở chế độ cục bộ, dựng lịch trống mà không đọc quy tắc đăng của studio. Nếu kho có quy tắc riêng, tệp phải hợp lệ. Kiểm bằng smoke.test.mjs, rà WAVE trên CSS và các tệp giao diện sản phẩm đã thay đổi, thử hai chế độ ở 1.100 và 1.440 px. Kiểm cả máy không có mạng, tên video dài và vai trò sau khi phục hồi công thức.

Nhãn nổi của thanh bên dùng chung một phần tử bên ngoài vùng cuộn. Khi trình duyệt hỗ trợ Popover, nhãn nằm trên lớp trên cùng. Biểu đồ dành chỗ cho số sau khi định dạng tiếng Việt, kể cả giá trị thập phân ở giữa trục. Màn hình không có kênh hướng dẫn nhập dữ liệu. Màn hình có kênh giữ riêng số liệu theo bài và theo ngày.

**PH-UI-001 · Live** · `tools/check-ui.mjs` chạy Chrome với kho mẫu tạm, kiểm tra hai độ rộng, khoảng cách trạng thái, nhãn khi dùng bàn phím, phối mẫu và các kiểu kết nối kênh. Chỉ cho phép yêu cầu đọc tới máy chủ thử nghiệm.

**PH-UI-001 · Live** · Trong thư viện, khung xem trước chung dùng tỷ lệ 16:9, căn giữa và giữ đủ ảnh. Nhóm dọc riêng và trình phát giữ tỷ lệ gốc. Vị trí ghim tiêu đề nhóm lấy từ chiều cao thực của thanh lọc, kể cả khi xuống dòng hoặc ẩn. Chi tiết phim mẫu giữ tiêu đề khi cuộn, tách prompt, công thức và hướng dẫn. Thanh bên và tab trình duyệt hiện tên TakeGrain, dùng chung biểu tượng SVG L4 C. Dải lụa chuyển nhẹ từ lam sang tím và để hở góc dưới trái. Liên kết lấy tên từ chữ cạnh logo. Kiểm tra bằng `tools/check-ui.mjs`.

**PH-UI-001 · Live** · WAVE Card 2.4.1 dùng viền trên 1 px ở thân thẻ khi có văn bản. Nhóm gợi ý có mô tả dùng `data-card-text`, thông báo chờ dùng `role="status"`. Kiểm tra bằng `tools/check-ui.mjs` trên gợi ý, thông tin phiên bản và video.

**PH-UI-001 · Live** · Biểu tượng của nút là thuộc tính `data-lead`, gắn bằng `leadIcon()` trong `projector/ui-states.mjs`, nên đổi chữ trên nút không làm mất biểu tượng. Hình lấy từ bộ miễn phí Iconsax, nằm sẵn trong `server/iconsax-glyphs.mjs`, nên máy nào cũng thấy giống nhau. `server/brand-icons.mjs` gắn mỗi việc với một hình. Menu dùng nét mảnh, trang đang mở dùng bản đậm. Hộp thoại đóng bằng `closeButton()`. Kiểm tra bằng `test/ui-icons.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · Quy tắc chuyển động nằm ở khối Motion trong `projector/styles.css`, dùng thời lượng và đường cong của WAVE. Đóng hộp thoại hoặc bảng chỉ dùng CSS (`@starting-style`, `allow-discrete`), nên trạng thái đổi ngay còn hình ảnh mờ dần. Việc CSS không làm được nằm trong `projector/ui-states.mjs`: `glideMenu`, `foldHeight`, `fadePictures` và `afterLeave` để dọn sau khi đóng. `data-motion` trên thẻ html giữ khung màn hình đầu tiên đứng yên, sau đó phần đang tải hiện vào một lần. Kiểm tra bằng phần motion trong `tools/check-ui.mjs`.

**PH-UI-001 · Live** · Dải ghim của mọi thư viện do `pinBar` trong `projector/ui-states.mjs` lo. Hàm này ghi chiều cao thanh lọc vào `--anchor-top` để tên nhóm dừng ngay bên dưới, và gắn `data-pinned` cho phần đang ghim. Kiểm tra bằng phần pinned strip trong `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tooling/production-house/server/thumbnail-art.mjs` khai báo minh họa theo loại và mã, trả danh sách qua `library-covers.json`. Khi bổ sung phong cách, kiểm tra chủ thể ở chiều rộng 300 px. Chỉ dùng minh họa khi thiếu ảnh phù hợp. Kiểm tra cả khung ngang và dọc. Tuyến `thumbnail.svg` chỉ chọn hình có sẵn, không đọc đường dẫn từ tham số. Ảnh thật của studio thuộc kho riêng.

`tooling/production-house/projector/knowledge-library.mjs` dùng chung thứ tự chọn ảnh cho thẻ, gợi ý phối và chi tiết. Ảnh gốc, poster phim hoặc demo và khung hình liên kết đứng trước minh họa. Khung mở đầu gần như đơn sắc của video liên kết có thể dùng minh họa thay thế. Prompt có độ lệch chuẩn độ sáng dưới 10 trên thang 255 ở cỡ 48 × 27 px chuyển sang tra cứu gọn khi ảnh tải xong. Phép đo này chỉ phát hiện ảnh gần như đồng màu. Kiểm tra bằng `npm test` và `npm run test:ui` trên kho mẫu.

**PH-UI-001 · Live** · Máy chủ dùng ảnh phỏng vấn do AI tạo trong `projector/live-testimonial.webp` cho các phiên bản Live Testimonial và công thức Live Testimonial Clip. Bỏ qua video liên kết khi chọn bìa, kể cả khi ảnh mẫu bị thiếu. Lớp minh họa gồm nhãn, thẻ tên và phụ đề theo tỷ lệ ảnh. Chỉ hiển thị khi ảnh phỏng vấn tải thành công. Kiểm tra vị trí chữ trong thẻ và hộp thoại bằng `tools/check-ui.mjs`. `smoke.test.mjs` kiểm tra nội dung ảnh trả về và việc không tạo bộ nhớ đệm khung hình. `tools/verify-repo.mjs` kiểm tra đúng mã SHA-256 của ảnh.

**PH-UI-001 · Live** · Tools & lessons lấy ba khung từ bảng ảnh 6 × 4 của video liên kết nếu đã chọn được khung phù hợp. Với tài liệu thiếu hình, dùng sơ đồ trong `tooling/production-house/server/lesson-art.mjs`. Trình phát chung giới hạn cả hai chiều theo vùng còn lại dưới tiêu đề, căn giữa và giữ nguyên tỷ lệ. Kiểm tra trong `smoke.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tools/capture-repo-covers.mjs` đọc danh sách nguồn và khung hình trong `shared/video/repo-covers.json` khi người dùng chạy lệnh. Với kho có ảnh trong README, ưu tiên khung mô tả rõ công cụ ở kích thước thẻ. Nếu chỉ có chữ, có thể dùng thẻ chia sẻ của GitHub. Mở Tools & lessons không tự tải ảnh bên ngoài. `tooling/production-house/server/repo-covers.mjs` chỉ phục vụ JPEG đã lưu trên máy theo mã nguồn đã khai báo. Giao diện so khớp mã tài nguyên và đường dẫn repo, chuyển về minh họa khi thiếu ảnh. Kiểm tra bằng `smoke.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tools/style-sources.mjs` đọc cây Git theo HEAD từng nguồn được hỗ trợ, tải các tệp theo cùng phiên bản và so mã Git từng tệp. Chỉ phân tích dữ liệu, kể cả mảng JSON của MG. Ghi nguyên tử theo từng nguồn sau khi kiểm tra mã, liên kết và ảnh. Nguồn lỗi giữ bản trước. Mặc định tắt, `sources enable` bật kiểm tra lúc mở máy chủ và mỗi giờ cho nguồn đã quá 24 giờ. `sources sync` chạy một lần. Kho có mã trùng được bảo toàn. Lemo ghép theo mã và đường dẫn repo. Kiểm chứng bằng `test/style-sources.test.mjs` và `npm run test:ui`.

**PH-UI-001 · Live** · Ý tưởng gõ vào Styles được đọc thành chủ đề, cảm xúc và mục đích trong `tooling/production-house/projector/style-intent.mjs`, rồi so với nhãn của từng style trong `shared/video/style-index.json`. Cụm dài nhất được đọc trước. Từ đứng sau “không”, “đừng”, “tránh” loại nhãn đó, kể cả khi cách vài từ đệm (“không muốn video buồn”). Hai ngoại lệ: “cách tránh lừa đảo” vẫn là chủ đề lừa đảo, và khi gõ không dấu, “dung” chỉ là lời từ chối trước “lam”, “qua”, “co”, “bi”, “nen”, còn “tranh” luôn được hiểu là bức tranh. Chủ đề và cảm xúc nặng hơn mục đích, nhãn hiếm nặng hơn nhãn phổ biến, và ba thẻ đầu tránh lặp cùng một nhãn. Cụm hiếm trùng với phần “hợp …” trong mô tả được cộng điểm. Khi ba thẻ đầu đều là cảnh cụ thể, thẻ thứ ba nhường cho một kiểu dùng được cho nhiều chủ đề (`broad`). Từ dễ nhầm khi gõ không dấu chỉ được đọc khi có dấu. Style mới đồng bộ chưa có nhãn được đọc từ tên và mô tả gốc. Chỉ khớp mục đích thì đánh dấu `partial`. `style suggest` trả thêm `about` và `why`. Kiểm tra bằng `test/idea-lookup.test.mjs`.

**PH-UI-001 · Live** · Gợi ý phong cách so theo cụm từ. Một âm tiết tiếng Việt đứng riêng trong mô tả thẻ không tính là khớp, từ khóa của thẻ thì có. Đề bài có dấu được so theo dấu, đề bài không dấu được so không dấu. Khi không có thẻ khớp, `style suggest` trả ba điểm bắt đầu chung kèm `reason` và `match: null`. Kiểm tra bằng `test/first-run.test.mjs`.

**PH-UI-001 · Live** · Prompt góp ý và hướng dẫn trên màn hình chỉ nêu lệnh có trong ứng dụng. Trên dữ liệu cục bộ, góp ý về bài đăng trỏ vào `publish/publish-plan.json` của video. AI chỉ sửa giờ của bài chưa duyệt và chưa gửi. Việc duyệt và đặt lịch là của chủ. Studio đã kết nối giữ nguyên prompt cũ. Trang nhận chế độ qua `data-studio`. Số ở Has a sample prompt không đổi sau khi đọc prompt. Kiểm tra bằng `test/first-run.test.mjs`.

**PH-UI-001 · Live** · Địa chỉ không có phần sau dấu # mở Explore, `#catalog` mở All videos. `tooling/production-house/projector/explore-view.mjs` vẽ Explore và What’s inside. Mỗi ảnh ở Explore là một phong cách mà chính nhãn đó tìm ra, không ảnh nào lặp lại. Ảnh nguồn đứng trước hình vẽ. Sáu nhãn có ảnh chọn bằng mắt, khai theo tên phong cách, thiếu thì lấy theo thứ tự tìm kiếm. What’s inside đếm từ dữ liệu đang tải. Showcase và Sound có tệp riêng, đọc lỗi thì không ghi số và không bị coi là trống. Nhóm ở By group lấy cùng danh sách và cách đếm với hàng lọc đầu trang của từng thư viện, nên tổng các nhóm bằng số của thư viện. Kiểm tra bằng `test/explore.test.mjs` và `tools/check-ui.mjs`.

**PH-UI-001 · Live** · Mẫu dựng ngắn (`editstyle`) nằm trong Techniques. Địa chỉ cũ `scope=styles` có `kind=editstyle` hoặc `job=template` được chuyển sang đó. Gợi ý theo ý tưởng vẫn xét cả các mẫu này. Trang bỏ phần tiêu đề viết bằng chữ Trung, Nhật, Hàn khi còn phần khác để đọc, dữ liệu gốc giữ nguyên. Trong lời giới thiệu và bản nháp phối, câu nào nhắc tới liên kết, tên tệp hoặc lệnh thì `splitText` chuyển trọn câu đó sang bản sao. Văn bản gốc của nguồn không bị cắt: phần có tên tệp được gập lại dưới nhãn Bản gốc, prompt gốc hiện nguyên văn. Ảnh ở Explore gắn `pick` vào địa chỉ để phong cách vừa chọn đứng đầu gợi ý, thứ tự còn lại giữ nguyên. Ô tìm chung đếm Showcase và Sound bằng chính bộ lọc của hai trang đó (`searchShowcase`, `searchSounds`). Địa chỉ cũ hỏi một loại thuộc hai thư viện đó, như `kind=still` hoặc `kind=music`, được chuyển sang đúng trang. Mỗi phong cách có một câu tả hình ảnh bằng hai thứ tiếng (`vi`, `en` trong `shared/video/style-index.json`), và prompt phối dùng câu đó. `composePrompt` trả `draft` để hiển thị, `sources` để ghép khi sao chép, và `text` đầy đủ cho dòng lệnh.

**PH-UI-001 · Live** · Câu tiếng Anh viết thẳng trong mã, qua `t`, `plural` và `dataText` của `tooling/production-house/projector/i18n.mjs`. Các bảng `vi-*.mjs` ghép từng câu với bản tiếng Việt, câu thiếu thì hiện tiếng Anh. Ngôn ngữ đọc một lần khi tải trang từ `ph-lang` trong bộ nhớ trình duyệt. Dữ liệu và thông báo máy chủ có thể tới bằng một trong hai ngôn ngữ, `dataText` đổi những câu có trong bảng và giữ nguyên phần còn lại. Giá trị lưu trong tệp, như trạng thái, chặng và vai trò, không đổi. Kiểm tra bằng `test/language.test.mjs` và hành trình đổi ngôn ngữ trong `tools/check-ui.mjs`.

**PH-UI-001 · Live** · `tooling/production-house/projector/sound-player.mjs` vẽ sóng âm từ chính tệp khi thẻ gần vào khung nhìn và chỉ tạo phần tử audio ở lần bấm nghe đầu tiên. Ảnh ở What’s inside lấy từ mẫu, ảnh nguồn, ảnh bìa liên kết hoặc poster của từng thư viện (`pictureOf`).

<a id="nguon-github"></a>

### GitHub source

**PH-UI-001 · Live** · `tools/repo-feeds.mjs` và `tools/style-sources.mjs` đọc các phần đã chọn từ những repo trong `shared/video/repo-covers.json`. Kiểm tra bằng `test/style-sources.test.mjs`, `node ph.mjs sources sync`, `node ph.mjs style list --sources --stats` và `npm run test:ui`. Dữ liệu mẫu dưới đây là phạm vi tích hợp, số lượng thực lấy theo phiên bản đang lưu.

| Kho | Dữ liệu nhận |
|---|---|
| C++ 3D Styles, Lemo Opuscar, MG Styles | Ba danh mục gốc, poster và liên kết. Prompt MG gắn vào chính thẻ phim. |
| DirectorSKILL | Phong cách đạo diễn từ chỉ mục và mẫu khung hình, chuyển động từ tệp mẫu. |
| OpenAI Skills, OpenMontage | Mẫu ảnh, brief sản xuất, ví dụ video và phong cách. Đọc một bản của hướng dẫn có nhiều bản sao. |
| Everything AI Filmmaking, REA Video | Quy trình đạo diễn và phân tích cảnh có storyboard. |
| Video Shotcraft, Open Design | Thẻ cú máy và phim motion mẫu. Dùng poster trong repo nếu có. |
| Three.js, Spark, ManimGL | Ví dụ WebGL, Gaussian splatting và cảnh toán học. Giữ liên kết tới mã nguồn. |
| Blender Skills, Taste Skill | Hình ảnh 3D, kỹ thuật, hiệu ứng và mở cảnh chọn từ chỉ mục. |
| iArt Motion Skills, LottieFiles, Motionmaxxing | Chuyển động, nhịp, chữ, phản hồi và chuyển cảnh. |
| Remotion, Snapcn, HyperFrames | Hướng dẫn dựng, thành phần UI có tệp công khai và danh mục khối HTML. |
| Earshot | Công thức âm thanh theo lớp, không tải mẫu âm thanh. |

**Bảy kho tiếp tục tra cứu tại nguồn** trong đợt rà soát 29 repo. Codex và OpenAI Plugins chủ yếu phục vụ vận hành hoặc đóng gói tích hợp có sẵn. Blender MCP và Sculta cần môi trường dựng hình. ComfyUI có workflow kèm yêu cầu model và node riêng. Motion và GSAP là thư viện chạy animation, các ví dụ rời chưa được ánh xạ thành thẻ hướng dẫn. Giữ liên kết gốc để tra cứu.

**Tránh lặp**. Kho hiện tại, phim đã học, registry, bộ art và ba danh mục gốc được xét trước 19 nguồn bổ sung. So mã, tên chuẩn hóa theo công dụng, liên kết GitHub bỏ phiên bản đối với tệp một mục, prompt và mô tả đủ dài. Các mục cùng tệp vẫn có thể là những công thức khác nhau. Tên hiệu ứng âm thanh có thể giống tên hiệu ứng hình. Phương pháp này không nhận ra mọi cách diễn đạt đồng nghĩa. Không ghi ngược vào kho riêng. Chỉ mục chính giới hạn 5.000 thẻ, trường `overLimit` báo phần chưa đưa vào. Xem `sources status` để biết số mục gốc trước khi lọc.

**Dữ liệu ngoài**. Mỗi lần đồng bộ đọc tệp theo phiên bản cụ thể. Không chạy JavaScript, Python, plugin hoặc lệnh trong prompt của repo. Bản lỗi không thay bản hợp lệ. Kiểm tra điều kiện sử dụng của từng dự án khi dùng tư liệu.
