// PH-UI-001. What a lay idea means, in the closed vocabulary that shared/video/style-index.json files styles under.
// Kept beside style-mix.mjs: this file knows words, that one ranks styles.
import { lang } from './i18n.mjs';

export const intents = {
  topics: {
    food: 'Ăn uống, quán xá',
    travel: 'Du lịch, địa điểm',
    nature: 'Thiên nhiên, cây cối, biển',
    animal: 'Động vật, thú cưng',
    kids: 'Trẻ em',
    family: 'Gia đình, tình thân',
    school: 'Học tập, giáo dục',
    science: 'Khoa học, vũ trụ',
    health: 'Sức khỏe, cơ thể',
    tech: 'Công nghệ, AI',
    app: 'Ứng dụng, phần mềm',
    work: 'Công ty, nghề nghiệp',
    money: 'Tài chính, số liệu',
    beauty: 'Thời trang, làm đẹp',
    product: 'Sản phẩm cầm được',
    vehicle: 'Xe cộ, máy móc',
    home: 'Nhà cửa, kiến trúc',
    sport: 'Thể thao, vận động',
    music: 'Âm nhạc, sân khấu',
    game: 'Trò chơi',
    history: 'Lịch sử, tư liệu',
    culture: 'Văn hóa, truyền thống',
    fantasy: 'Cổ tích, thế giới tưởng tượng',
    city: 'Thành phố, đường phố',
    news: 'Tin tức, thời sự',
    festive: 'Lễ Tết, tiệc, cưới',
    book: 'Sách, truyện, thơ',
    people: 'Chân dung, câu chuyện con người'
  },
  moods: {
    cozy: 'Ấm cúng',
    playful: 'Vui nhộn',
    cute: 'Dễ thương',
    energetic: 'Sôi động',
    calm: 'Nhẹ nhàng, thư giãn',
    luxury: 'Sang trọng',
    minimal: 'Tối giản',
    serious: 'Nghiêm túc, đáng tin',
    futuristic: 'Tương lai',
    nostalgic: 'Hoài niệm, xưa cũ',
    romantic: 'Lãng mạn',
    sad: 'Buồn, lắng đọng',
    scary: 'Rùng rợn',
    epic: 'Hoành tráng',
    mysterious: 'Bí ẩn',
    dreamy: 'Mơ màng',
    handmade: 'Mộc mạc, thủ công',
    bold: 'Mạnh, nổi bật',
    inspiring: 'Truyền cảm hứng'
  },
  uses: {
    brand: 'Giới thiệu thương hiệu, cửa hàng',
    ad: 'Quảng cáo, bán hàng',
    launch: 'Ra mắt cái mới',
    explain: 'Giải thích khái niệm',
    howto: 'Hướng dẫn từng bước',
    story: 'Kể chuyện',
    data: 'Trình bày số liệu, báo cáo',
    bulletin: 'Điểm tin',
    screen: 'Quay màn hình, giới thiệu ứng dụng',
    short: 'Clip ngắn gây chú ý',
    event: 'Mời sự kiện, thông báo',
    memory: 'Kỷ niệm, lời cảm ơn',
    musicvideo: 'Video nhạc, lời bài hát',
    talk: 'Người thật nói, phỏng vấn'
  }
};
export const facetOf = Object.fromEntries(Object.entries(intents).flatMap(([facet, ids]) => Object.keys(ids).map(id => [id, facet])));
const english = {
  food: 'Food & drink', travel: 'Travel & places', nature: 'Nature & plants', animal: 'Animals & pets', kids: 'Children', family: 'Family',
  school: 'Learning', science: 'Science & space', health: 'Health & body', tech: 'Technology & AI', app: 'Apps & software', work: 'Work & careers',
  money: 'Money & finance', beauty: 'Fashion & beauty', product: 'Physical products', vehicle: 'Cars & machines', home: 'Homes & architecture',
  sport: 'Sport & fitness', music: 'Music & stage', game: 'Games', history: 'History & archives', culture: 'Culture & tradition',
  fantasy: 'Fairy tales & fantasy', city: 'City & streets', news: 'News', festive: 'Holidays & weddings', book: 'Books & poetry', people: 'Portraits & people',
  cozy: 'Cozy', playful: 'Playful', cute: 'Cute', energetic: 'Energetic', calm: 'Calm & relaxing', luxury: 'Luxurious', minimal: 'Minimal',
  serious: 'Serious & trusted', futuristic: 'Futuristic', nostalgic: 'Nostalgic', romantic: 'Romantic', sad: 'Sad & reflective', scary: 'Scary', epic: 'Epic',
  mysterious: 'Mysterious', dreamy: 'Dreamy', handmade: 'Handmade', bold: 'Bold', inspiring: 'Inspiring',
  brand: 'Introduce a brand or shop', ad: 'Ads & sales', launch: 'Launch something new', explain: 'Explain an idea', howto: 'Step-by-step guide',
  story: 'Tell a story', data: 'Present data', bulletin: 'News roundup', screen: 'Show an app on screen', short: 'Short attention clip',
  event: 'Event invitation', memory: 'Memories & thanks', musicvideo: 'Music or lyric video', talk: 'Real person talking',
};
export const intentLabel = id => lang === 'en' && facetOf[id] ? english[id] : intents[facetOf[id]]?.[id];

// Each row: the ids it means ("~" marks one it only suggests), Vietnamese terms, English terms.
const words = [
  // topics
  ['food cozy~', 'quán cà phê|quán cafe|quán|cà phê|cafe|tiệm bánh|tiệm trà|trà sữa|nhà hàng|quán ăn|quán nhậu|quán phở', 'coffee|coffee shop|bakery|restaurant|tea house'],
  ['food', 'ăn uống|quán xá|món ăn|món|đồ ăn|nấu ăn|nấu|công thức|ẩm thực|đồ uống|bánh|bánh mì|bánh kem|phở|bún|cơm|trái cây|kem|trà|rượu|bia|đặc sản|ăn vặt|đầu bếp|bữa cơm|thực đơn|hải sản|lẩu|gia vị|sô cô la|nước ép|mật ong|nông sản', 'food|cooking|recipe|kitchen|drink|cake|chocolate|fruit|bread|tea|wine|beer|meal|noodle|menu'],
  ['travel', 'du lịch|địa điểm|chuyến đi|phượt|đi chơi|homestay|khách sạn|resort|đảo|cắm trại|bản đồ|sân bay|leo núi|tour|điểm đến|vé máy bay', 'travel|trip|journey|hotel|homestay|hostel|island|camping|destination|map|vacation|tourism|adventure'],
  ['nature', 'thiên nhiên|cây cối|cây cảnh|cây|hoa|rừng|biển|núi|sông|hồ|vườn|môi trường|trồng cây|trồng rau|bãi biển|đại dương|khí hậu|sen đá|nông trại|nông nghiệp|bảo vệ môi trường|mưa|mùa thu|mùa xuân|mùa hè|mùa đông|hoàng hôn|bình minh|rác thải|tái chế|tiệm hoa', 'nature|plant|plants|flower|flowers|forest|ocean|sea|mountain|river|garden|environment|climate|landscape|sunset|rain|farm|recycling'],
  ['animal', 'động vật|thú cưng|con vật|mèo|chó|chim|cá|thú|thú y|cún|ngựa|voi|côn trùng|chó mèo|khủng long', 'animal|animals|pet|pets|cat|dog|bird|fish|horse|wildlife|dinosaur'],
  ['kids playful~ cute~', 'trẻ em|trẻ con|em bé|bé|thiếu nhi|mầm non|mẫu giáo|các bé|trẻ nhỏ|học sinh tiểu học|cho con|con nít', 'kids|children|child|baby|toddler|kindergarten|preschool'],
  ['family cozy~', 'gia đình|bố mẹ|ba mẹ|cha mẹ|mẹ|bố|ba má|ông bà|bà ngoại|bà nội|ông nội|ông ngoại|con gái|con trai|tình thân|anh chị em|ngày của mẹ|ngày của cha|vợ chồng|vợ|chồng|cháu|người thân', 'family|mother|father|parents|grandmother|grandfather|mom|dad'],
  ['school', 'học tập|giáo dục|học|bài giảng|giáo viên|cô giáo|thầy cô|thầy giáo|học sinh|sinh viên|lớp học|trường học|khóa học|ôn thi|thi cử|dạy học|dạy|tiếng anh|ngoại ngữ|toán|môn toán|ngữ văn|du học|trường|trường đại học|tuyển sinh|lớp|trung tâm tiếng anh|gia sư|từ vựng|đại học', 'education|school|learning|lesson|teacher|student|students|classroom|course|university|exam|math|study'],
  ['science explain~', 'khoa học|vũ trụ|hành tinh|vật lý|hóa học|sinh học|thí nghiệm|không gian vũ trụ|hố đen|mặt trời|mặt trăng|trái đất|tế bào|thiên văn|núi lửa|tiến hóa|phản ứng hóa học|nguyên tử|hệ mặt trời', 'science|planet|physics|chemistry|biology|experiment|universe|black hole|galaxy|astronomy|cells|atom|scientific|solar system'],
  ['health', 'sức khỏe|sức khoẻ|cơ thể|bác sĩ|bệnh viện|phòng khám|nha khoa|răng|thuốc|bệnh|dinh dưỡng|giấc ngủ|mất ngủ|tâm lý|hiến máu|da|giảm cân|tim mạch|virus|y tế|nhà thuốc|ung thư|tiểu đường|trầm cảm|chăm sóc da', 'health|medical|doctor|hospital|clinic|dental|medicine|nutrition|sleep|mental health|body|wellness'],
  ['calm health~ nature~', 'thiền|spa|yoga|hít thở|dưỡng sinh|chữa lành|sức khỏe tinh thần|ngủ ngon|massage', 'meditation|spa|yoga|breathing|healing|mindfulness'],
  ['tech futuristic~', 'công nghệ|trí tuệ nhân tạo|máy tính|điện thoại|robot|lập trình|phần cứng|chip|dữ liệu|an ninh mạng|bảo mật|internet|kỹ thuật số|công nghệ thông tin|blockchain|thiết bị thông minh|nhà thông minh|startup công nghệ|ai', 'technology|tech|artificial intelligence|computer|robot|coding|programming|hardware|chip|cybersecurity|internet|digital|smartphone|ai|circuit'],
  ['app screen', 'ứng dụng|phần mềm|giao diện|app|website|trang web|màn hình|web|tính năng', 'app|software|interface|website|ui|dashboard|saas|screen|feature'],
  ['work', 'công ty|nghề nghiệp|doanh nghiệp|giới thiệu bản thân|tuyển dụng|tuyển nhân viên|nhân viên|đội ngũ|văn phòng|văn hóa công ty|phỏng vấn xin việc|việc làm|đồng nghiệp|kinh doanh|luật|luật sư|nghề|thợ|công việc|họp|nhân sự|xưởng|nhà máy|năng suất|quản lý thời gian|kỹ năng mềm|làm việc', 'company|business|recruitment|hiring|office|team|career|startup|corporate|job|law|factory|productivity|workplace'],
  ['work inspiring~ people~', 'khởi nghiệp|lập nghiệp|bỏ việc|chuyển nghề', 'startup|entrepreneur|founder|freelancer'],
  ['money data', 'tài chính|số liệu|thống kê|báo cáo|biểu đồ|doanh thu|doanh số|tăng trưởng|tổng kết năm|kết quả kinh doanh', 'finance|statistics|revenue|sales report|chart|charts|graph|data|numbers|growth'],
  ['money', 'tiền|tiết kiệm|chi tiêu|đầu tư|ngân hàng|chứng khoán|lãi suất|lạm phát|thuế|bảo hiểm|kinh tế|vay|vay mua nhà|vay tiền|trả góp|nợ|lương|tiền điện tử|quản lý chi tiêu', 'money|saving|budget|invest|investment|bank|stock|stocks|inflation|tax|insurance|economy|crypto'],
  ['beauty', 'thời trang|làm đẹp|mỹ phẩm|quần áo|váy|son|son môi|trang điểm|nước hoa|tiệm tóc|làm tóc|làm móng|tiệm nail|nail|trang sức|đồng hồ|túi xách|giày|áo dài|bộ sưu tập|thẩm mỹ|đồ si|quần áo cũ|áo thun|dầu gội|kem dưỡng', 'fashion|beauty|cosmetics|cosmetic|makeup|clothes|clothing|dress|lipstick|perfume|jewelry|bag|shoes|sneakers|skincare|hair|runway|fabric|nail|nails|salon'],
  ['product', 'sản phẩm|chai|hộp|gốm|gốm sứ|nến|nến thơm|đồ handmade|đồ thủ công|bao bì|đồ gia dụng|tai nghe|máy ảnh|quà tặng|hộp quà|đồ dùng|phụ kiện|giày|nước hoa|đồng hồ|đồ chơi|bình nước|loa|mỹ phẩm|túi xách|trang sức|cửa hàng online|shop online|shop', 'product|bottle|packaging|ceramic|pottery|candle|headphones|camera|gift|gadget|toy|toys|perfume|sneakers|shoes'],
  ['vehicle', 'xe|ô tô|xe hơi|xe máy|xe điện|xe đạp|tàu hỏa|máy bay|tàu|máy móc|động cơ|sửa xe|đua xe|gara', 'car|cars|vehicle|motorbike|motorcycle|bike|bicycle|airplane|plane|engine|machine|truck'],
  ['home', 'nhà cửa|nhà|căn hộ|nội thất|kiến trúc|chung cư|bất động sản|phòng ngủ|phòng khách|xây dựng|xây nhà|biệt thự|trang trí nhà|dọn nhà|nhà phố|cho thuê phòng|phòng trọ|thiết kế nội thất|sửa nhà', 'house|home|apartment|interior|architecture|real estate|building|room|furniture|construction|villa'],
  ['sport energetic~', 'thể thao|vận động|bóng đá|tập gym|gym|phòng gym|chạy bộ|marathon|bóng rổ|cầu lông|bơi lội|bơi|võ thuật|tập luyện|tập thể dục|đạp xe|trận đấu|thể hình|pickleball|tennis|leo núi|giải đấu', 'sport|sports|football|soccer|basketball|running|gym|workout|fitness|swimming|tennis|athlete|marathon|match|training'],
  ['music', 'âm nhạc|nhạc|bài hát|ca sĩ|sân khấu|ban nhạc|hòa nhạc|guitar|piano|lời bài hát|nhảy|khiêu vũ|lofi|dj|rap|ca khúc|đàn|nhạc cụ|concert|cover nhạc', 'music|singer|band|concert|guitar|piano|lyrics|dance|dancing|dj|rap|stage'],
  ['game playful~', 'trò chơi|game|gameshow|chơi game|game thủ|streamer|đố vui|câu đố|board game|esports', 'game|games|gaming|gamer|quiz|puzzle|arcade|esports|chess|pixel'],
  ['history nostalgic~', 'lịch sử|tư liệu|chiến tranh|cổ đại|triều đại|vua|vị vua|di tích|khảo cổ|bảo tàng|thời xưa|sài gòn xưa|hà nội xưa|danh nhân|kháng chiến', 'history|historical|archive|war|ancient|empire|museum|king|archaeology|documentary|medieval'],
  ['culture', 'văn hóa|truyền thống|dân gian|làng nghề|nghệ thuật truyền thống|áo dài|chùa|đền|múa rối|sơn mài|dân tộc|phong tục|tranh đông hồ|nón lá|việt nam|cải lương|di sản|lễ hội|thư pháp|đất nước', 'culture|traditional|tradition|folk|temple|heritage|craft village|asian|vietnamese|japanese|chinese|calligraphy'],
  ['fantasy', 'cổ tích|thần thoại|phép thuật|công chúa|rồng|thế giới tưởng tượng|tưởng tượng|phù thủy|truyền thuyết|siêu anh hùng|thần tiên', 'fantasy|fairy tale|myth|mythical|magic|princess|dragon|wizard|superhero|legend'],
  ['city', 'thành phố|đường phố|phố|đô thị|thành phố đêm|sài gòn|hà nội|phố đêm|giao thông', 'city|street|urban|neon|night city|traffic|downtown|skyline'],
  ['news', 'tin tức|thời sự|bản tin|điểm tin|tin công nghệ|tin trong tuần|báo chí|tin nóng|sự kiện trong tuần', 'news|headline|headlines|broadcast|journalism|newspaper|weekly roundup'],
  ['festive memory~', 'tết|lễ tết|năm mới|giáng sinh|noel|trung thu|tiệc|sinh nhật|đám cưới|cưới|ngày cưới|halloween|khai trương|lễ|tất niên|valentine|thôi nôi|kỷ niệm ngày cưới|thiệp cưới|liên hoan|chúc mừng', 'festival|new year|christmas|birthday|wedding|party|celebration|holiday|halloween|valentine|anniversary'],
  ['festive culture~', 'tết nguyên đán|tết cổ truyền|chúc tết|tết trung thu|tết quê|hội chợ', 'lunar new year|tet'],
  ['romantic', 'lãng mạn|tình yêu|đám cưới|cưới|ngày cưới|người yêu|cặp đôi|valentine|cầu hôn|thiệp cưới|hẹn hò|thất tình', 'romantic|love|wedding|couple|valentine|proposal|romance'],
  ['book', 'sách|truyện|thơ|đọc sách|review sách|tiểu thuyết|truyện tranh|bài thơ|văn học|cuốn sách|truyện ngắn', 'book|books|poem|poetry|novel|comic|comics|literature|picture book|reading'],
  ['people', 'chân dung|con người|câu chuyện con người|cuộc đời|người thật|nhân vật|tâm sự|cuộc sống|một ngày của|nhật ký|vlog|phụ nữ|người già|người lao động|tình bạn|bạn bè|bạn thân|chia tay|chụp ảnh|studio ảnh|nhiếp ảnh|tình nguyện', 'portrait|people|person|biography|life story|vlog|diary|friends|friendship|human'],
  // moods
  ['cozy', 'ấm cúng|ấm áp|ấm|thân thuộc|gần gũi|mộc mạc', 'cozy|cosy|warm|homely|wholesome'],
  ['playful', 'vui nhộn|vui|vui vẻ|hài|hài hước|nghịch|tinh nghịch|hóm hỉnh|gây cười|meme|dí dỏm|nhí nhảnh|vui tươi', 'playful|fun|funny|humor|comedy|meme|silly|whimsical'],
  ['calm culture~', 'trà đạo|phật giáo|phật|cầu nguyện|nhà thờ|ru ngủ', 'zen|lullaby|buddhist|prayer'],
  ['mysterious dreamy~', 'cung hoàng đạo|chiêm tinh|tử vi|tarot|tâm linh', 'astrology|zodiac|tarot'],
  ['serious explain', 'tuyên truyền|cảnh báo|lừa đảo|an toàn giao thông|phòng cháy|an toàn lao động|thuyết trình|chính sách', 'awareness|warning|safety|scam|presentation|policy'],
  ['cute', 'dễ thương|đáng yêu|xinh|xinh xắn|ngộ nghĩnh', 'cute|adorable|kawaii|sweet'],
  ['energetic', 'sôi động|năng động|mạnh mẽ|bùng nổ|nhanh|dồn dập|cháy|cuồng nhiệt|trẻ trung|tràn đầy năng lượng', 'energetic|dynamic|fast|hype|explosive|upbeat|lively|intense|high energy'],
  ['calm', 'nhẹ nhàng|thư giãn|yên tĩnh|bình yên|chậm rãi|êm dịu|dịu dàng|thanh bình|tĩnh lặng|dễ chịu|yên bình', 'calm|relaxing|peaceful|quiet|gentle|slow|soothing|serene|chill|soft'],
  ['luxury', 'sang trọng|cao cấp|quý phái|đẳng cấp|xa xỉ|tinh tế|sang chảnh', 'luxury|premium|elegant|high end|refined|sophisticated'],
  ['minimal', 'tối giản|đơn giản|gọn gàng|sạch sẽ|tinh gọn|gọn', 'minimal|minimalist|simple|clean'],
  ['serious', 'nghiêm túc|đáng tin|tin cậy|chuyên nghiệp|uy tín|trang trọng|chỉn chu|học thuật', 'serious|professional|trustworthy|formal|credible|academic'],
  ['futuristic', 'tương lai|viễn tưởng|khoa học viễn tưởng', 'futuristic|future|sci fi|cyberpunk|hologram|high tech'],
  ['nostalgic', 'hoài niệm|xưa cũ|ngày xưa|tuổi thơ|kỷ niệm|cổ điển|hoài cổ|xưa|thời bao cấp|ký ức|thập niên|tuổi học trò|thanh xuân|nhớ nhà|hồi nhỏ|quê hương|quê', 'nostalgic|nostalgia|retro|vintage|memories|childhood|classic|80s|90s'],
  ['sad', 'buồn|lắng đọng|cô đơn|chia ly|mất mát|sâu lắng|khóc|tâm trạng|chia tay|thất tình|nước mắt|tưởng nhớ', 'sad|melancholy|lonely|grief|loss|emotional|bittersweet|moody'],
  ['scary mysterious', 'rùng rợn|kinh dị|ma|ma quái|chuyện ma|truyện ma|đáng sợ|ám ảnh|rợn người|quỷ|ghê rợn|kinh hoàng|sợ', 'scary|horror|ghost|creepy|spooky|haunted|eerie|terrifying'],
  ['mysterious', 'bí ẩn|bí mật|vụ án|kỳ bí|trinh thám|hồi hộp|điều tra|huyền bí|tội phạm|giật gân|chưa có lời giải', 'mysterious|mystery|crime|detective|suspense|thriller|secret|noir|dark'],
  ['epic', 'hoành tráng|hùng vĩ|sử thi|đỉnh cao|bom tấn|ấn tượng', 'epic|grand|cinematic|majestic|blockbuster|trailer|heroic'],
  ['dreamy', 'mơ màng|mộng mơ|huyền ảo|thơ mộng|bay bổng|giấc mơ|kỳ ảo|mơ mộng', 'dreamy|dream|surreal|ethereal|magical|whimsy'],
  ['handmade', 'thủ công|đất sét|giấy|len|gỗ|vẽ tay|đan len|cắt giấy|màu nước|thêu|tự làm', 'handmade|craft|clay|paper|wood|wooden|yarn|knitted|hand drawn|watercolor|stop motion|felt'],
  ['bold', 'nổi bật|cá tính|phá cách|bắt mắt|màu sắc rực rỡ|rực rỡ|gây sốc|ngầu', 'bold|striking|vibrant|colorful|loud|edgy|cool'],
  ['inspiring', 'truyền cảm hứng|cảm hứng|động lực|vượt khó|ước mơ|cố gắng|cảm động|xúc động|thành công|thiện nguyện|từ thiện|quyên góp|hy vọng|ý nghĩa|biết ơn', 'inspiring|inspirational|motivation|motivational|hope|touching|uplifting|charity|donation'],
  // uses
  ['brand', 'giới thiệu|thương hiệu|cửa hàng|quảng bá', 'introduce|introduction|intro|brand|branding|store|about us'],
  ['ad', 'quảng cáo|bán hàng|khuyến mãi|giảm giá|bán|mua hàng|chốt đơn', 'ad|ads|advert|advertisement|commercial|promo|promotion|sale|sell|discount|flash sale|black friday'],
  ['launch', 'ra mắt|trình làng|sắp ra mắt|hàng mới', 'launch|teaser|reveal|release|unveil'],
  ['explain', 'giải thích|khái niệm|là gì|vì sao|tại sao|như thế nào|hoạt động ra sao|nguyên lý|tìm hiểu|kiến thức|phân tích|cách hoạt động|sự thật', 'explain|explainer|explaining|how it works|why|what is|concept|principle|facts'],
  ['howto', 'hướng dẫn|từng bước|cách làm|mẹo|các bước|bí quyết|thủ thuật|tự học|dạy làm|công thức|dạy nấu|quy trình|mẹo vặt', 'how to|tutorial|guide|step by step|tips|diy|instructions'],
  ['story', 'kể chuyện|câu chuyện|kể|kể lại|chuyện|phim ngắn|hoạt hình', 'story|storytelling|tale|short film|narrative|animation'],
  ['data', 'so sánh|xếp hạng', 'infographic|comparison|ranking|report|dataviz|top 10'],
  ['news', 'cập nhật|tổng hợp tuần', 'update'],
  ['short', 'clip ngắn|gây chú ý|xu hướng', 'tiktok|reels|shorts|short|viral|hook|trend'],
  ['event', 'mời|thư mời|sự kiện|thông báo|khai trương|hội thảo|lễ hội|triển lãm|đếm ngược|thiệp mời|thiệp cưới|khai giảng|lịch nghỉ', 'invite|invitation|event|announcement|workshop|conference|exhibition|countdown|opening'],
  ['memory', 'kỷ niệm|cảm ơn|lời cảm ơn|tri ân|kỷ yếu|tốt nghiệp|ra trường|chúc|lưu giữ|nhìn lại|tổng kết|nghỉ hưu|chia tay lớp', 'memory|memories|thank you|graduation|yearbook|tribute|farewell|slideshow|recap'],
  ['musicvideo', 'lời bài hát|video nhạc', 'music video|lyric video|lyrics|visualizer|mv'],
  ['talk', 'phỏng vấn|trò chuyện|phản hồi khách hàng|khách hàng nói|cảm nhận khách hàng|cảm nhận học viên|cảm nhận|chia sẻ|chia sẻ cảm nhận|đánh giá|review', 'interview|podcast|testimonial|talking head'],
  // second pass: phrases whose head word alone says too little
  ['bold luxury~ energetic~', 'xịn|xịn xò|xịn sò|trông xịn|nhìn xịn', ''],
  ['game energetic~', 'thể thao điện tử', ''],
  ['travel epic~ energetic~', 'phiêu lưu|cuộc phiêu lưu', ''],
  ['serious~ explain~', 'thận trọng|cân nhắc', 'careful'],
  ['romantic health~', 'trái tim', 'heart'],
  ['health science~ explain~', 'quả thận|thận khỏe|cấu tạo trái tim', 'heartbeat'],
  ['people serious~', 'tranh cãi|tranh chấp đất đai|gây tranh cãi', 'controversy|argument'],
  ['nature energetic~', 'nắng gắt|nắng vàng', ''],
  ['work playful~ energetic~', 'tin tuyển dụng|đăng tin tuyển dụng|thông báo tuyển dụng|video tuyển dụng|tuyển nhân viên bán hàng|tuyển nhân viên văn phòng|tuyển nhân viên phục vụ|tuyển nhân viên mới|tuyển nhân sự|tuyển đồng đội', 'recruitment video|recruiting|hiring now|now hiring|job opening'],
  ['ad bold energetic~', 'giảm giá sốc|giảm giá lớn|đại giảm giá|giảm giá cực sốc|khuyến mãi lớn|khuyến mãi khủng|khuyến mãi tết|khuyến mãi cuối năm|chương trình khuyến mãi', 'big discount|clearance sale'],
  ['money serious~', 'vay ngân hàng|khoản vay', 'bank loan|student loan'],
  // longer terms that contain a misleading word
  ['people~ calm~', 'vui lòng|hài lòng|lễ phép|lễ độ', 'satisfied'],
  ['people playful~', 'yêu đời|yêu thích|sở thích|vui chơi|giải trí|đam mê sưu tầm', 'hobby|entertainment'],
  ['work inspiring~', 'sự nghiệp|yêu nghề|học nghề|dạy nghề|thăng tiến|thăng chức', 'career path|promotion at work|vocational'],
  ['work~', 'yêu cầu|nhà cung cấp|nhà tài trợ|nhà sản xuất|bộ phận|cạnh tranh|cuộc họp', 'supplier|sponsor|competitor|meeting'],
  ['ad energetic~ bold~', 'cháy hàng|cháy vé|sắp hết hàng|còn hàng|nhanh tay', 'sold out|limited edition|hurry'],
  ['food nature~', 'hoa quả|nấm|quả cam|quả táo|đậu hũ|đậu phụ|tào phớ|tàu hũ|khoai lang|bắp nướng|đậu phộng', 'mushroom|tofu|peanut|sweet potato'],
  ['health explain~', 'hoa mắt|rối loạn tiền đình|hộp sọ|kem đánh răng|xe lăn|chụp x quang', 'wheelchair|x ray|toothpaste'],
  ['beauty', 'hoa tai|bông tai|dây chuyền|kem nền|thuốc nhuộm tóc|phấn mắt', 'earring|necklace|bracelet|foundation cream'],
  ['city vehicle~', 'nhà ga|cây xăng|trạm xăng|cây cầu|cầu vượt|bến xe', 'gas station|train station|bus station'],
  ['news serious~', 'nhà nước|đảo chính|biển đông|kinh tế xã hội', 'white house|coup'],
  ['serious~ people~', 'nhà tù|đi tù|tù nhân|bia mộ', 'prison|jail|prisoner'],
  ['history epic~', 'trường sa|hoàng sa|đấu tranh|thuốc súng|biển đảo quê hương', 'sovereignty'],
  ['school', 'nhà trường|lớp trưởng|học phí|học viên|học bạ|bảng điểm', 'tuition|school fee|report card'],
  ['school brand~', 'giới thiệu trường|thông báo tuyển sinh|ngày hội tuyển sinh|giới thiệu ngành học', 'admission|school open day|enrollment'],
  ['nature serious~ explain~', 'mưa axit|trái đất nóng lên|cháy rừng amazon|bán đảo|bán cầu', 'acid rain|melting ice|peninsula|hemisphere'],
  ['animal nature~', 'đàn chim|đàn gà|con cò|con cáo|con sóc|đàn bò', 'flock|herd'],
  ['animal epic~ nature~', 'con hổ|con trăn|chúa sơn lâm', 'king of the jungle'],
  ['playful~', 'cá tháng tư|nói đùa|trò đùa', 'april fools'],
  ['sad~ people~', 'bi kịch|cơm áo gạo tiền|nỗi đau', 'tragedy|pain'],
  ['scary~ health~', 'sợ độ cao|sợ hãi|nỗi sợ|sợ bóng tối', 'fear|phobia'],
  ['product memory~', 'món quà|gói quà|quà sinh nhật|quà cưới', 'present|gift box|gift idea'],
  ['home cozy~ calm~', 'không gian sống|giấy dán tường|nhà thông thoáng', 'living space|wallpaper'],
  ['explain~', 'trường hợp|bố cục|phương pháp|giải pháp', 'solution|method'],
  ['people news~', 'xã hội|dư luận', 'society'],
  ['people~ sad~ serious~', 'nhà nghèo|vô gia cư', 'poor'],
  ['festive family~ cozy~', 'không khí tết|hương vị tết', 'tet holiday'],
  ['travel culture~', 'nước pháp|hoa kỳ', 'french|american'],
  ['travel explain~', 'thủ tục hải quan', ''],
  ['product serious~', 'chế độ bảo hành|chính sách bảo hành', ''],
  ['home serious~ explain~', 'cháy nổ|phòng chống cháy nổ', 'explosion hazard'],
  ['music culture~', 'đánh trống|trống hội|tiếng trống', 'drumming'],
  ['health howto~ serious~', 'phòng tránh đuối nước|phòng tránh bệnh|phòng tránh đột quỵ|phòng tránh ung thư|phòng tránh sốt xuất huyết', ''],
  ['tech serious explain~', 'phòng tránh lừa đảo|cách phòng tránh lừa đảo', ''],
  ['serious explain~', 'phòng tránh tai nạn', ''],
  ['money ad~', 'tiền hoa hồng|hoa hồng bán hàng|hoa hồng đại lý', 'commission'],
  ['ad', 'giá rẻ|miễn phí|giá tốt|giá sốc', 'free|cheap|best price'],
  ['food playful~', 'ăn gì|tối nay ăn gì|trưa nay ăn gì|đói bụng', 'hungry|what to eat'],
  ['school calm~', 'học bài|ngồi học|góc học tập', 'studying'],
  // terms that need both subjects at once
  ['festive food culture~ family~ cozy~', 'bánh chưng|gói bánh chưng|bánh tét|mứt tết|mâm ngũ quả|mâm cỗ tết|mâm cỗ|nấu cỗ|bánh chưng xanh', 'feast'],
  ['festive food culture~ kids~', 'bánh trung thu|bánh nướng bánh dẻo', 'mooncake'],
  ['festive food playful~ memory~', 'bánh sinh nhật|bánh cưới', 'birthday cake|wedding cake'],
  ['festive romantic event~', 'đếm ngược ngày cưới', 'wedding countdown'],
  ['school event~ energetic~', 'đếm ngược ngày thi', 'exam countdown'],
  ['launch event~ energetic~', 'đếm ngược khai trương|đếm ngược ra mắt', 'launch countdown'],
  ['kids music~ playful~ cute~', 'bài hát thiếu nhi|nhạc thiếu nhi|múa hát thiếu nhi|đồng dao', 'nursery rhyme|kids song'],
  ['music calm~ dreamy~', 'nhạc ngủ|nhạc ru bé ngủ', 'sleep music'],
  ['nature calm~ dreamy~', 'tiếng mưa dễ ngủ|tiếng mưa|tiếng sóng biển', 'rain sound|nature sound'],
  ['music epic~', 'nhạc phim|nhạc phim bom tấn', 'soundtrack|film score'],
  ['history epic~ story~', 'phim cổ trang|phim lịch sử|phim chiến tranh', 'war movie|historical drama'],
  ['story dreamy~ nature~ cozy~', 'kiểu ghibli', 'studio ghibli|ghibli style|ghibli|totoro'],
  ['story fantasy~ energetic~', 'phim anime|kiểu anime|one piece|truyện tranh nhật', 'anime|otaku|manga|anime opening|naruto'],
  ['memory family cozy~', 'cảm ơn mẹ|cảm ơn bố mẹ|cảm ơn ba mẹ|cảm ơn bố|bất ngờ cho mẹ|quà cho bố mẹ|quà cho mẹ|xin lỗi mẹ', 'thank you mom|thank you dad|gift for mom'],
  ['memory school cozy~', 'cảm ơn thầy cô|cảm ơn cô giáo|cảm ơn thầy giáo', 'thank you teacher'],
  ['memory work people~', 'chia tay đồng nghiệp|tiễn đồng nghiệp|ngày cuối cùng đi làm|tiệc nghỉ hưu', 'retirement party|farewell party'],
  ['memory brand~ work~', 'tri ân khách hàng|cảm ơn khách hàng|cảm ơn đối tác', 'thank you customer|customer appreciation'],
  ['memory travel', 'tổng kết chuyến đi|kỷ niệm chuyến đi|nhật ký hành trình', 'travel recap|travel diary'],
  ['food brand cozy~', 'giới thiệu quán|giới thiệu quán cà phê|giới thiệu nhà hàng|giới thiệu quán ăn', ''],
  ['travel brand~', 'quảng bá du lịch|giới thiệu khách sạn|giới thiệu homestay', 'tourism ad'],
  // shops and services by trade
  ['work brand~ ad~', 'tạp hóa|tiệm tạp hóa|siêu thị|siêu thị mini|cửa hàng tiện lợi|đại lý|chợ đầu mối', 'grocery|grocery store|supermarket|convenience store'],
  ['food nature~ brand~', 'cửa hàng rau sạch|rau sạch|thực phẩm sạch|thực phẩm hữu cơ|sạp trái cây|tiệm trái cây', 'organic|organic food|fruit shop'],
  ['food cozy~ handmade~', 'lò bánh mì|tiệm bánh ngọt|tiệm bánh kem|xe bánh mì|quán chè|quán kem|quán ăn vặt|xe nước mía', 'dessert shop|ice cream shop|pastry shop'],
  ['food energetic~', 'quán bia|quán ốc|quán nướng|quán lẩu|nhà hàng nướng|quán bar', 'bbq|barbecue|bar|cocktail bar|buffet|pub'],
  ['food playful~ city~', 'xe đẩy đồ ăn|gánh hàng rong|hàng rong|quán vỉa hè|cà phê vỉa hè|đồ ăn đường phố|ẩm thực đường phố|đồ ăn nhanh|chợ đêm', 'street food|food truck|fast food|night market|food court'],
  ['beauty playful~ bold~', 'tiệm cắt tóc|cắt tóc|cắt tóc nam|tiệm hớt tóc|nhuộm tóc|uốn tóc|gội đầu|gội đầu dưỡng sinh|nối mi|phun xăm|xăm hình|tiệm xăm', 'barber|barbershop|hairdresser|haircut|tattoo|tattoo studio|lash extension'],
  ['beauty luxury~', 'tiệm vàng|vàng bạc đá quý|kim cương|nhẫn cưới|trang sức bạc|đá quý|thẩm mỹ viện|viện thẩm mỹ|spa cao cấp', 'gold|diamond|jewelry store|jewellery|ring|boutique'],
  ['beauty handmade~', 'tiệm may|thợ may|may đo|tiệm áo dài|may vá|vải vóc|vải lụa|lụa tơ tằm', 'tailor|sewing|silk|textile'],
  ['beauty brand~', 'shop quần áo|shop thời trang|cho thuê váy cưới|cho thuê trang phục|tiệm giày|shop giày|shop mỹ phẩm|tiệm kính|kính mắt|kính râm', 'clothing store|shoe store|eyewear|sunglasses|glasses'],
  ['home work~ calm~', 'tiệm giặt|giặt ủi|giặt là|tiệm giặt sấy|giúp việc nhà|dịch vụ vệ sinh|dọn dẹp|dọn dẹp nhà cửa|dọn phòng|tổng vệ sinh', 'laundry|dry cleaning|cleaning service|housekeeping|decluttering'],
  ['home work~', 'sửa điện nước|sửa điều hòa|sửa máy lạnh|thợ điện|thợ nước|chống thấm|sơn nhà|chuyển nhà|chuyển văn phòng|sửa khóa|cửa cuốn|lắp camera', 'plumber|electrician|renovation|moving house|repair|handyman'],
  ['home product~ cozy~', 'cửa hàng nội thất|tiệm đồ gỗ|đồ gỗ|bàn ghế|rèm cửa|chăn ga gối|chăn ga gối nệm|nệm|đèn trang trí|đồ decor|đồ trang trí', 'decor|home decor|bedding|mattress|lamp|chair|curtain|sofa'],
  ['vehicle work~', 'tiệm sửa xe|rửa xe|thay nhớt|cứu hộ giao thông|cho thuê xe|thuê xe tự lái|showroom ô tô|đăng kiểm|phụ tùng|lốp xe|bánh xe', 'car wash|garage|mechanic|car rental|car dealer|tire'],
  ['tech work~', 'sửa điện thoại|tiệm điện thoại|sửa máy tính|sửa laptop|cửa hàng điện máy|điện máy|laptop cũ|tiệm net|quán net', 'phone repair|electronics store|computer repair'],
  ['animal cute~ cozy~', 'cửa hàng thú cưng|tiệm thú cưng|cắt tỉa lông chó|spa thú cưng|khách sạn thú cưng|cà phê mèo|phòng khám thú y|bệnh viện thú y', 'pet shop|pet grooming|cat cafe|veterinarian'],
  ['book cozy~', 'hiệu sách|nhà sách|tiệm sách|tiệm sách cũ|thư viện|cà phê sách|phố sách|hội sách', 'bookstore|bookshop|library|book fair'],
  ['product playful~', 'văn phòng phẩm|tiệm đồ chơi|cửa hàng đồ chơi|tiệm quà lưu niệm|quà lưu niệm|móc khóa|tượng tô màu|mô hình đồ chơi|blind box|hộp mù', 'stationery|souvenir|keychain|sticker|figurine'],
  ['people memory~', 'tiệm ảnh|tiệm chụp ảnh|chụp ảnh thẻ|chụp ảnh gia đình|chụp kỷ yếu|quay phim|thợ chụp ảnh|nhiếp ảnh gia|album ảnh', 'photo studio|photographer|photography|photo album|videographer'],
  ['work serious~', 'văn phòng luật|công chứng|văn phòng công chứng|dịch thuật|dịch vụ kế toán|công ty bảo vệ|in ấn|tiệm photocopy|tiệm in', 'notary|translation|printing|consulting|agency'],
  ['work vehicle~', 'giao hàng|ship hàng|chuyển phát nhanh|vận chuyển|kho hàng|kho bãi|xuất nhập khẩu|chành xe', 'delivery|shipping|warehouse|courier|import export|supply chain|logistics|container'],
  ['kids cozy~ family~', 'nhà trẻ|trông trẻ|giữ trẻ|cửa hàng mẹ và bé|đồ sơ sinh|quần áo trẻ em|khu vui chơi trẻ em|nhà banh', 'daycare|babysitting|nursery|playground|baby clothes'],
  ['ad brand~', 'đồng giá|hàng tồn kho|thanh lý|xả kho|xả hàng|gian hàng|bán buôn|bán sỉ|bán lẻ|bán hàng online|livestream bán hàng', 'wholesale|retail|clearance|online store|ecommerce'],
  // selling and shopping
  ['ad bold energetic~', 'siêu sale|đại hạ giá|sale sập sàn|giảm sốc|săn sale|ưu đãi lớn|siêu ưu đãi|giờ vàng|ngày hội mua sắm|giảm nửa giá|sale cuối năm', 'mega sale|big sale|super sale|hot deal|cyber monday|year end sale'],
  ['ad', 'ưu đãi|mã giảm giá|mua một tặng một|tặng quà|quà tặng kèm|đặt hàng|đặt trước|miễn phí vận chuyển|tích điểm|thẻ thành viên|chào hàng|tiếp thị|chạy quảng cáo', 'voucher|coupon|deal|combo|free shipping|loyalty card|special offer|marketing|pre order|gift card|freeship'],
  ['ad short~', 'video bán hàng|video quảng cáo|quảng cáo ngắn|quảng cáo facebook|quảng cáo tiktok|tiếp thị liên kết', 'product ad|social ad|affiliate|promo video|commercial video|tvc'],
  ['product ad~', 'đập hộp|mở hộp|chụp sản phẩm|hàng chính hãng|hàng xách tay|hàng nhập khẩu|hàng thủ công|hàng việt nam|dùng thử', 'unboxing|product demo|product shot|packshot|warranty|merch'],
  ['launch event~', 'khai trương chi nhánh|chi nhánh mới|mở bán|món mới|thực đơn mới|sản phẩm mới|phiên bản mới|bộ sưu tập mới|ra mắt sản phẩm|ra mắt sách|cơ sở mới', 'grand opening|new menu|new product|product launch|new collection|new arrival|coming soon'],
  // jobs
  ['work people~', 'kế toán|thư ký|lễ tân|nhân viên bán hàng|thu ngân|phục vụ bàn|bồi bàn|nhân viên phục vụ|tạp vụ|lao công|trợ lý|giám đốc|quản lý|sếp|chủ tiệm|chủ quán', 'accountant|receptionist|secretary|cashier|waiter|manager|boss|ceo|assistant|employee'],
  ['work people~ serious~', 'công nhân|cô lao công|công nhân vệ sinh|người giao hàng|thợ xây|thợ hồ|thợ mộc|thợ hàn|kỹ sư|kỹ sư xây dựng|đốc công|lao động tự do', 'worker|engineer|carpenter|welder|security guard|builder|janitor'],
  ['people serious~ inspiring~', 'công an|cảnh sát|bộ đội|người lính|quân đội|lính cứu hỏa|cứu hỏa|cứu hộ|hải quân|biên phòng|cảnh sát giao thông|nghĩa vụ quân sự', 'police|soldier|army|firefighter|navy|military|rescue'],
  ['health people~ inspiring~', 'y tá|điều dưỡng|dược sĩ|nha sĩ|hộ lý|nữ hộ sinh|bác sĩ gia đình|nhân viên y tế|chuyên gia tâm lý|bác sĩ tâm lý', 'nurse|pharmacist|dentist|surgeon|therapist|psychologist|midwife'],
  ['vehicle people~', 'tài xế|tài xế xe tải|lái xe|xe ôm|xe ôm công nghệ|tài xế công nghệ|bác tài|lái tàu|thủy thủ', 'driver|truck driver|sailor|taxi driver|ride hailing'],
  ['travel people~', 'tiếp viên hàng không|phi công|hướng dẫn viên du lịch|hướng dẫn viên|công ty du lịch|đại lý du lịch', 'flight attendant|pilot|tour guide|travel agency'],
  ['food people~', 'bếp trưởng|phụ bếp|thợ làm bánh|người pha chế|pha chế|pha cà phê', 'chef|baker|cook|latte art|barista|bartender'],
  ['people book~', 'nhà văn|nhà thơ|nhà báo|phóng viên|biên tập viên|tác giả|biên kịch|dịch giả', 'writer|poet|journalist|reporter|author|editor|screenwriter'],
  ['people music~', 'nghệ sĩ|nhạc sĩ|diễn viên|đạo diễn|diễn viên múa|nghệ sĩ hài|người nổi tiếng|thần tượng|người hâm mộ|fan hâm mộ', 'artist|musician|composer|actor|actress|dancer|celebrity|idol|fan|comedian'],
  ['beauty people~', 'người mẫu|nhà thiết kế thời trang|chuyên gia trang điểm|hoa hậu|á hậu|thi hoa hậu', 'fashion designer|makeup artist|beauty pageant|beauty queen|stylist'],
  ['work bold~', 'nhà thiết kế|thiết kế đồ họa|thiết kế|thiết kế logo|họa sĩ minh họa|công ty thiết kế|nhận diện thương hiệu|bộ nhận diện', 'designer|graphic design|design|logo|illustrator|creative studio|brand identity|rebrand'],
  ['tech people~ work~', 'lập trình viên|dân it|kỹ sư phần mềm|nhà khoa học dữ liệu|kiểm thử phần mềm|chuyên viên công nghệ', 'developer|programmer|software engineer|data scientist|hacker'],
  ['science people~', 'nhà khoa học|nhà nghiên cứu|nhà phát minh|phi hành gia|nhà bác học|phòng thí nghiệm', 'scientist|researcher|inventor|astronaut|laboratory|lab'],
  ['people work~ short~', 'người sáng tạo nội dung|nhà sáng tạo nội dung|làm youtube|kênh youtube|kênh tiktok|người có ảnh hưởng|dẫn chương trình', 'content creator|youtuber|influencer|blogger|kol|youtube channel|host|mc'],
  // work life, hiring, business
  ['work playful~ energetic~', 'tuyển người|đang tuyển|cần tuyển|tuyển gấp|tuyển cộng tác viên|tuyển thực tập sinh|tuyển thực tập|gia nhập đội ngũ|về đội của tụi mình|đồng đội mới|ngày hội việc làm', 'we are hiring|join our team|internship|intern|job fair|open position|vacancy|teammate'],
  ['work serious~ explain~', 'hồ sơ xin việc|sơ yếu lý lịch|viết cv|phỏng vấn việc làm|đàm phán lương|thử việc|hợp đồng lao động|quy trình làm việc|nội quy công ty|đào tạo nhân viên|đào tạo nội bộ', 'resume|job interview|onboarding|contract|training video|employee training|portfolio|cv'],
  ['work people~ serious~', 'nghỉ việc|thất nghiệp|bị sa thải|sa thải|cắt giảm nhân sự|tăng ca|làm thêm giờ|áp lực công việc|kiệt sức|mệt mỏi vì công việc', 'layoff|unemployment|quit job|overtime|burnout|deadline'],
  ['work playful~ people~', 'dân văn phòng|đời sống công sở|công sở|drama công sở|chuyện công sở|thứ hai đầu tuần|giờ nghỉ trưa|nhảy việc|gen z đi làm', 'office life|coworker|monday|lunch break|nine to five'],
  ['health calm~', 'ngủ|ngủ ngon|khó ngủ|ngủ không ngon|không ngủ được|ngủ sâu', 'insomnia|sleep better'],
  ['family kids~ memory~', 'mới sinh|lúc mới sinh', 'newborn'],
  ['work festive', 'tiệc công ty|sinh nhật công ty|kỷ niệm thành lập|kỷ niệm thành lập công ty|tiệc tất niên công ty|tất niên công ty', 'company party|company anniversary|year end party'],
  ['work energetic~ memory~', 'gắn kết đội ngũ|du lịch công ty|họp mặt nhân viên|vinh danh nhân viên|nhân viên xuất sắc', 'team building|company trip|employee of the month'],
  ['work home~ calm~', 'làm việc tại nhà|làm việc từ xa|làm tự do|làm online|làm thêm|việc làm thêm|góc làm việc|bàn làm việc', 'remote work|work from home|freelance|side hustle|part time|workspace|desk setup|digital nomad'],
  ['work explain~ data~', 'mô hình kinh doanh|kế hoạch kinh doanh|chiến lược|chiến lược kinh doanh|quản trị|quản lý dự án|dự án|quản lý nhân sự|khách hàng|chăm sóc khách hàng|đối tác|bán hàng b2b', 'business plan|strategy|project management|project|management|customer|customer service|partner|b2b|kpi|roadmap'],
  ['work inspiring~', 'lãnh đạo|kỹ năng lãnh đạo|làm việc nhóm|kỹ năng giao tiếp|giao tiếp|kỹ năng thuyết trình|đàm phán|phát triển bản thân|thói quen tốt|đặt mục tiêu|mục tiêu|kỷ luật bản thân|kỷ luật|thói quen', 'leadership|teamwork|communication|public speaking|negotiation|self improvement|habit|goal|discipline|mindset|soft skills'],
  ['work people~ data~', 'hồ sơ năng lực|giới thiệu công ty|lịch sử công ty|tầm nhìn sứ mệnh|sứ mệnh|giá trị cốt lõi|năng lực sản xuất|gọi vốn|nhà đầu tư', 'company profile|mission|vision|core values|pitch deck|pitch|fundraising round|investor|case study'],
  ['people inspiring~ work~', 'cá nhân|thương hiệu cá nhân|câu chuyện khởi nghiệp|câu chuyện thành công|thất bại|làm giàu|phụ nữ khởi nghiệp|doanh nhân', 'personal brand|success story|failure|businesswoman|businessman|small business'],
  // school by level, school life
  ['school kids~ playful~', 'tiểu học|cấp 1|lớp 1|lớp 2|lớp 3|lớp 4|lớp 5|vào lớp 1|bé vào lớp một|tập đọc|tập viết|luyện chữ|luyện chữ đẹp|bảng chữ cái|học đếm|bảng cửu chương|ghép vần|đánh vần', 'elementary school|primary school|alphabet|abc|counting|phonics|multiplication table|handwriting|preschool lesson'],
  ['school', 'cấp 2|cấp 3|trung học|trung học cơ sở|trung học phổ thông|lớp 6|lớp 7|lớp 8|lớp 9|lớp 10|lớp 11|lớp 12|giáo án|sách giáo khoa|bài tập|bài tập về nhà|bài học|tiết học|môn học|giảng viên|giáo sư|học kỳ|năm học|lớp học thêm|học thêm', 'high school|middle school|secondary school|homework|textbook|professor|semester|lecture|curriculum|tutor|tutoring|worksheet'],
  ['school energetic~ serious~', 'thi đại học|thi tốt nghiệp|thi thpt quốc gia|kỳ thi|mùa thi|thi học kỳ|thi giữa kỳ|thi cuối kỳ|thi vào lớp 10|thi chuyển cấp|luyện thi|đề thi|điểm thi|điểm số|điểm chuẩn|nguyện vọng|chọn ngành|chọn trường|hướng nghiệp', 'final exam|entrance exam|exam season|exam prep|grade|gpa|career guidance|choosing a major'],
  ['school inspiring~', 'học bổng|săn học bổng|học giỏi|thủ khoa|học sinh giỏi|đỗ đại học|đậu đại học|trượt đại học|thi trượt|rớt đại học|vượt qua kỳ thi', 'scholarship|valedictorian|study abroad|honor student|top student'],
  ['school explain~ howto~', 'cách học|phương pháp học|học thuộc lòng|ghi nhớ|ghi nhớ lâu|sơ đồ tư duy|ghi chú|ghi chép|đọc nhanh|mất tập trung|trì hoãn|lập thời gian biểu|thời gian biểu|học nhóm|kỹ năng học tập', 'study tips|mind map|note taking|memorize|flashcard|procrastination|pomodoro|study with me|study plan|revision'],
  ['school nostalgic~ memory~', 'bạn cùng lớp|bạn cùng bàn|họp lớp|sân trường|phượng vĩ|hoa phượng|áo dài trắng|đồng phục|mái trường|ngày tựu trường|tựu trường|bế giảng|lễ bế giảng|lưu bút|chia tay tuổi học trò|năm cuối cấp', 'class reunion|classmate|school days|back to school|school uniform|last day of school|school memories'],
  ['school festive~ memory~', 'lễ tốt nghiệp|lễ khai giảng|lễ trưởng thành|lễ trao bằng|bằng tốt nghiệp|hội trại|hội khỏe phù đổng|trại hè|hoạt động ngoại khóa|dã ngoại', 'graduation ceremony|prom|diploma|summer camp|field trip|extracurricular|school festival'],
  ['school people~', 'ký túc xá|ở trọ|tân sinh viên|sinh viên năm nhất|đời sinh viên|đời sống sinh viên|thực tập|luận văn|khóa luận|bảo vệ luận văn|nghiên cứu sinh|thạc sĩ|tiến sĩ', 'dormitory|dorm|freshman|college|college life|campus|thesis|dissertation|phd|master degree'],
  ['school family~', 'họp phụ huynh|phụ huynh|đưa con đi học|dạy con học|học cùng con|ngày đầu đi học|ngày đầu tiên đi học|học tại nhà', 'parent teacher meeting|homeschool|first day of school'],
  ['school app~', 'học trực tuyến|học online|lớp học online|bài giảng điện tử|khóa học online|học từ xa|slide bài giảng|chữa bài|giải đề|giải bài tập', 'online course|online class|elearning|webinar|online learning|slides'],
  ['school serious~ sad~', 'bạo lực học đường|bắt nạt|bắt nạt học đường|áp lực học tập|áp lực điểm số|áp lực thi cử|bỏ học|gian lận thi cử', 'bullying|school violence|exam stress|peer pressure'],
  // school subjects and typical lessons
  ['school science~ explain~', 'hình học|đại số|phương trình|phương trình bậc hai|phân số|số thập phân|phép cộng|phép trừ|phép nhân|phép chia|đạo hàm|tích phân|lượng giác|xác suất|hàm số|số nguyên tố|tam giác|hình tròn|đường tròn|bán kính|diện tích|chu vi|định lý|định lý pytago|số pi|đồ thị hàm số|ma trận', 'algebra|geometry|equation|fraction|calculus|derivative|integral|trigonometry|probability|theorem|pythagoras|triangle|mathematics|prime number|matrix|percentage|logic|vector'],
  ['science school~ explain~', 'trọng lực|lực hấp dẫn|lực ma sát|ma sát|định luật newton|quán tính|điện học|dòng điện|mạch điện|điện trở|nam châm|từ trường|khúc xạ|quang học|sóng âm|nhiệt độ|áp suất|vận tốc|gia tốc|thuyết tương đối|lượng tử|vật lý lượng tử|điện từ', 'gravity|newton|electricity|magnet|magnetism|sound wave|friction|relativity|quantum|quantum physics|thermodynamics|optics'],
  ['science school~ explain~', 'bảng tuần hoàn|bazơ|muối ăn|phân tử|liên kết hóa học|nguyên tố|nguyên tố hóa học|kim loại|chất rắn|chất lỏng|chất khí|kết tủa|dung dịch|oxi hóa|cân bằng phương trình', 'periodic table|molecule|acid|chemical|chemical reaction|metal|oxygen|hydrogen|carbon|axit|oxy|hydro|cacbon'],
  ['science nature~ explain~', 'quang hợp|chuỗi thức ăn|hệ sinh thái|đa dạng sinh học|vòng tuần hoàn của nước|vòng đời của bướm|vòng đời|nảy mầm|hạt giống|thụ phấn|vi khuẩn|vi sinh vật|kính hiển vi|chọn lọc tự nhiên|rễ cây|lá cây', 'photosynthesis|food chain|ecosystem|biodiversity|water cycle|life cycle|butterfly life cycle|bacteria|microscope|natural selection|evolution|pollination|seed|fungi'],
  ['science health~ explain~', 'hệ tuần hoàn|hệ tiêu hóa|hệ hô hấp|hệ thần kinh|bộ não|não bộ|phổi|dạ dày|bộ xương|cơ bắp|hệ miễn dịch|miễn dịch|gen|di truyền|nhiễm sắc thể|nội tiết|tế bào gốc', 'brain|liver|kidney|stomach|blood|skeleton|bone|muscle|immune system|dna|gene|genetics|digestion|digestive system|nervous system|anatomy|adn|hormone'],
  ['science explain~ travel~', 'địa lý|môn địa|châu lục|châu á|châu âu|châu phi|châu mỹ|châu đại dương|nam cực|bắc cực|xích đạo|kinh độ vĩ độ|múi giờ|mảng kiến tạo|kiến tạo mảng|địa chất|khoáng sản|sa mạc|đồng bằng', 'geography|continent|asia|europe|africa|antarctica|arctic|equator|time zone|plate tectonics|geology|desert'],
  ['history school~ explain~', 'môn sử|lịch sử việt nam|lịch sử thế giới|cách mạng|cách mạng tháng tám|cách mạng công nghiệp|điện biên phủ|chiến thắng điện biên phủ|thế chiến|chiến tranh thế giới|chiến tranh lạnh|phong kiến|thời tiền sử|tiền sử|nền văn minh|dòng thời gian|mốc lịch sử|người nguyên thủy', 'world war|world history|cold war|industrial revolution|revolution|civilization|prehistoric|stone age|timeline|colonial'],
  ['history epic~ culture~', 'hai bà trưng|bà triệu|trần hưng đạo|lê lợi|quang trung|nguyễn huệ|ngô quyền|lý thường kiệt|nhà trần|nhà lý|nhà nguyễn|nhà lê|vua hùng|anh hùng dân tộc|khởi nghĩa|trận chiến|trận đánh|chiến thắng|ai cập cổ đại|la mã|hy lạp cổ đại|kim tự tháp|tam quốc', 'ancient egypt|egypt|pyramid|pharaoh|roman|roman empire|ancient greece|viking|knight|battle|warrior|mongol|samurai'],
  ['history culture~ people~', 'hồ chí minh|bác hồ|võ nguyên giáp|đại tướng|văn miếu|hoàng thành thăng long|địa đạo củ chi|nhà tù côn đảo|dinh độc lập|cố đô|cung đình|cung đình huế|ngôi làng cổ|phố cổ', 'royal court|palace|citadel|old quarter|old town|ruins|monument'],
  ['school book~', 'môn văn|phân tích tác phẩm|nghị luận|nghị luận xã hội|bài văn|tập làm văn|viết văn|ngữ pháp|chính tả|tiếng việt|ca dao|tục ngữ|thành ngữ|biện pháp tu từ|đọc hiểu|viết luận', 'grammar|essay|spelling|idiom|proverb|writing|creative writing|punctuation|metaphor'],
  ['school talk~', 'luyện nói tiếng anh|phát âm|giao tiếp tiếng anh|tiếng nhật|tiếng hàn|tiếng trung|tiếng pháp|tiếng đức|học ngoại ngữ|thì hiện tại đơn|các thì tiếng anh|mất gốc tiếng anh|nghe tiếng anh', 'english|vocabulary|pronunciation|learn english|speaking|listening|japanese language|korean language|language|verb|esl|ielts|toeic|toefl'],
  ['school serious~', 'giáo dục công dân|đạo đức|triết học|kinh tế học|cung cầu|kinh tế vĩ mô|xã hội học|quản trị kinh doanh|môn luật|quốc phòng|nghiên cứu khoa học|phương pháp nghiên cứu', 'philosophy|ethics|economics|supply and demand|sociology|research|psychology|stoicism|political science'],
  ['school tech~ science~', 'tin học|môn tin|lập trình cho trẻ em|thuật toán|hệ nhị phân|cấu trúc dữ liệu|học lập trình', 'algorithm|binary|computer science|coding for kids|learn to code|javascript|data structure|stem|robotics|python'],
  ['school handmade~ playful~', 'mỹ thuật|môn mỹ thuật|lớp vẽ|học vẽ|tô màu|tập vẽ|xé dán|thủ công mầm non|đồ dùng học tập|bảng màu|vòng tròn màu sắc', 'art class|drawing|coloring|color theory|sketch|learn to draw|art lesson'],
  ['school sport~ energetic~', 'thể dục|môn thể dục|giờ ra chơi|kéo co|nhảy dây|chạy tiếp sức|ngày hội thể thao', 'physical education|sports day|recess|jump rope|relay race|tug of war'],
  // science and space
  ['science futuristic~ epic~', 'tên lửa|tàu vũ trụ|trạm vũ trụ|vệ tinh|sao hỏa|sao thổ|sao mộc|sao kim|dải ngân hà|thiên hà|ngôi sao|sao băng|sao chổi|thiên thạch|người ngoài hành tinh|du hành vũ trụ|du hành thời gian|vụ nổ lớn|big bang|đa vũ trụ|đổ bộ mặt trăng', 'rocket|spaceship|spacecraft|satellite|mars|saturn|jupiter|milky way|comet|asteroid|alien|ufo|time travel|moon landing|nasa|multiverse|cosmos|telescope|supernova'],
  ['science nature~ dreamy~', 'nhật thực|nguyệt thực|cực quang|trăng máu|mưa sao băng|cầu vồng|bầu trời đêm|kính thiên văn|trăng tròn|chòm sao', 'eclipse|aurora|northern lights|meteor shower|rainbow|night sky|full moon|constellation|moon|sun'],
  ['science explain~', 'phát minh|sáng chế|khám phá khoa học|nghiên cứu|giả thuyết|vì sao bầu trời xanh|vì sao trời xanh|nghịch lý|đo lường|công nghệ sinh học|năng lượng hạt nhân|điện hạt nhân|hạt nhân|vì sao có mưa|vì sao có động đất|thí nghiệm vui', 'invention|discovery|theory|hypothesis|paradox|biotech|nuclear|nuclear energy|fun fact|did you know|curiosity'],
  ['science nature~ futuristic~', 'năng lượng tái tạo|năng lượng mặt trời|điện mặt trời|điện gió|pin mặt trời|năng lượng sạch|thủy điện|tua bin gió|công nghệ xanh', 'solar panel|solar power|renewable energy|wind turbine|green energy|clean energy|hydropower|battery'],
  // weather and environment
  ['nature calm~', 'gió|nắng|mây|sương mù|sương sớm|tuyết|tuyết rơi|mưa phùn|cơn mưa|mưa đêm|gió mùa|trời thu|nắng sớm|nắng chiều|lá rụng|lá vàng rơi|bốn mùa|mùa lá rụng', 'snow|wind|fog|mist|cloud|autumn|spring|winter|summer|season|falling leaves|breeze|rainy day|sunny day'],
  ['news nature~ serious~', 'thời tiết|dự báo thời tiết|nắng nóng|rét đậm|không khí lạnh|bão|cơn bão|áp thấp nhiệt đới|lũ lụt|ngập lụt|lũ quét|sạt lở|sạt lở đất|động đất|sóng thần|hạn hán|thiên tai|cháy rừng|triều cường|xâm nhập mặn|giông lốc', 'weather|weather forecast|storm|typhoon|hurricane|flood|earthquake|tsunami|drought|landslide|wildfire|heatwave|natural disaster|tornado'],
  ['nature serious~ explain~', 'biến đổi khí hậu|nóng lên toàn cầu|hiệu ứng nhà kính|ô nhiễm|ô nhiễm không khí|ô nhiễm môi trường|ô nhiễm nguồn nước|bụi mịn|rác nhựa|rác thải nhựa|túi ni lông|phá rừng|băng tan|nước biển dâng|khí thải|tầng ozon|cạn kiệt tài nguyên', 'climate change|global warming|greenhouse effect|pollution|air pollution|plastic|plastic waste|deforestation|carbon footprint|emission|ozone'],
  ['nature inspiring~ howto~', 'sống xanh|phân loại rác|tiết kiệm nước|tiết kiệm điện|giảm rác thải|không rác thải|ngày trái đất|giờ trái đất|tái sử dụng|nhặt rác|dọn rác bãi biển|gây rừng|phủ xanh|lối sống bền vững|phát triển bền vững|ủ phân hữu cơ', 'sustainability|sustainable|zero waste|earth day|eco friendly|reuse|compost|save water|save energy|tree planting|earth hour|green living'],
  // nature and plants
  ['nature calm~ dreamy~', 'cánh đồng|đồng lúa|cánh đồng hoa|thác nước|dòng suối|con suối|vịnh|hang động|san hô|rạn san hô|rừng nhiệt đới|rừng thông|đồi chè|đồi thông|ruộng bậc thang|cồn cát|bầu trời|biển đêm|sóng biển', 'waterfall|stream|cave|coral reef|rainforest|jungle|meadow|valley|cliff|wave|sky|rice terrace|lake|beach|sunrise'],
  ['nature cute~ romantic~', 'hoa hồng|hoa hướng dương|hoa cúc|hoa sen|hoa lan|hoa ly|hoa tulip|hoa oải hương|hoa anh đào|hoa giấy|bó hoa|cắm hoa|hoa khô|hoa tươi|giỏ hoa|hoa dại', 'rose|sunflower|lotus|orchid|lavender|cherry blossom|bouquet|floral|flower arrangement|florist|daisy'],
  ['nature home~ calm~', 'cây trong nhà|cây để bàn|vườn ban công|vườn sân thượng|chăm cây|chăm sóc cây|tưới cây|xương rồng|cây cảnh mini|hồ cá|tiểu cảnh|làm vườn|vườn rau|vườn nhà', 'houseplant|indoor plant|succulent|cactus|gardening|balcony garden|terrarium|greenhouse|vegetable garden|bonsai'],
  // farming
  ['nature people~ work~', 'nông dân|ruộng lúa|trồng lúa|gặt lúa|mùa gặt|cấy lúa|cày ruộng|chăn nuôi|trang trại|nuôi gà|nuôi heo|nuôi lợn|nuôi bò|nuôi tôm|nuôi cá|nuôi ong|thu hoạch|phân bón|thuốc trừ sâu|vườn cây ăn trái|trồng cà phê|vườn cà phê|hợp tác xã|được mùa mất giá', 'farmer|agriculture|harvest|rice field|livestock|poultry|beekeeping|orchard|fertilizer|cattle|plantation|cooperative|farm to table'],
  ['nature tech~ futuristic~', 'nông nghiệp công nghệ cao|nông nghiệp thông minh|trồng rau thủy canh|thủy canh|nhà kính trồng rau|máy bay phun thuốc|tưới tự động', 'smart farming|hydroponics|agritech|vertical farm'],
  ['nature people~', 'ngư dân|làng chài|đánh cá|đánh bắt cá|câu cá|ra khơi|đi biển|thuyền thúng|ghe thuyền|diêm dân|ruộng muối', 'fisherman|fishing|fishing village|boat'],
  // animals
  ['animal cute~ playful~', 'thỏ|chuột hamster|vịt|vịt con|gà con|heo con|lợn con|gấu trúc|chim cánh cụt|nhím|rùa|vẹt|gấu|gấu bông|mèo con|chó corgi|chó poodle|mèo anh lông ngắn|mèo mướp|cá vàng|chuột lang|cá heo', 'rabbit|bunny|duck|panda|penguin|squirrel|turtle|parrot|bear|teddy bear|kitten|puppy|goldfish|otter|dolphin|hedgehog|koala|corgi|hamster|capybara'],
  ['animal nature~', 'gà|gà trống|lợn|heo|trâu|con bò|bò sữa|con dê|cừu|con ong|bướm|chuồn chuồn|con kiến|đom đóm|ếch|cánh cò|chim sẻ|bồ câu|hạc|hươu|hươu cao cổ|khỉ|con nai', 'chicken|pig|cow|buffalo|goat|sheep|bee|butterfly|ant|insect|firefly|frog|deer|giraffe|monkey|fox|dove|owl|zebra|hippo'],
  ['animal epic~ nature~', 'sư tử|con cọp|báo đốm|đại bàng|cá mập|cá voi|cá sấu|chó sói|tê giác|rắn độc|bạch tuộc|sinh vật biển|sinh vật biển sâu|thú ăn thịt', 'lion|tiger|leopard|eagle|shark|whale|crocodile|wolf|rhino|snake|octopus|predator|jellyfish|gorilla|deep sea creature'],
  ['animal serious~ inspiring~', 'động vật hoang dã|động vật quý hiếm|động vật tuyệt chủng|tuyệt chủng|bảo tồn động vật|cứu hộ động vật|cứu hộ chó mèo|nhận nuôi chó mèo|nhận nuôi thú cưng|chó hoang|mèo hoang|ngược đãi động vật|sừng tê giác', 'endangered|endangered species|extinction|conservation|animal rescue|adopt a pet|stray dog|stray cat|animal shelter'],
  ['animal howto~ cozy~', 'nuôi mèo|nuôi chó|huấn luyện chó|chăm sóc thú cưng|thức ăn cho mèo|thức ăn cho chó|tắm cho chó|tiêm phòng cho chó|dắt chó đi dạo|cát mèo|boss mèo', 'pet care|dog training|pet food|cat food|dog walking|pet owner'],
  ['animal sad~ memory~', 'thú cưng qua đời|mất chó|mất mèo|chó mèo đi lạc|tìm chó lạc|tưởng nhớ thú cưng', 'lost pet|lost dog|lost cat|pet loss|pet memorial'],
  ['animal kids~ playful~', 'sở thú|vườn thú|thủy cung|các con vật|tiếng kêu con vật|con vật nuôi trong nhà|thế giới động vật', 'zoo|aquarium|animal sounds|farm animals|safari'],
  // food and drinks
  ['food culture~ cozy~', 'bún chả|bún bò|bún bò huế|bún riêu|bún đậu mắm tôm|bún thịt nướng|bún mắm|phở bò|phở gà|phở cuốn|hủ tiếu|mì quảng|cao lầu|bánh canh|bánh cuốn|bánh xèo|bánh khọt|bánh bèo|bánh bột lọc|bánh ướt|bánh tráng|cơm tấm|cơm gà|cơm hến|cơm lam|cơm niêu|nem rán|chả giò|gỏi cuốn|nem chua|chả cá|bò kho|thịt kho|thịt kho tàu|canh chua|cá kho|cà pháo|nước mắm|mắm tôm|rau muống|giò chả|xôi|cháo|bánh giò|bánh đúc|gà luộc|thắng cố', 'banh mi|spring roll|fish sauce|rice noodle|broken rice|vietnamese food|sticky rice|noodle soup|home cooking'],
  ['food cute~ playful~', 'chè|bánh flan|bánh su kem|bánh quy|bánh ngọt|bánh bông lan|bánh cupcake|bánh donut|bánh crepe|bánh tiramisu|bánh mousse|kem que|kem ốc quế|kẹo|kẹo dẻo|kẹo bông|rau câu|sữa chua|bánh tráng trộn|khoai tây chiên|bắp rang bơ|bỏng ngô|xoài lắc|chân gà|cá viên chiên|trứng', 'dessert|ice cream|candy|cookie|cupcake|donut|pancake|yogurt|popcorn|snack|macaron|pudding|jelly|egg|french fries|pastry|waffle'],
  ['food', 'mì gói|mì tôm|mì cay|mì ý|gà rán|gà nướng|thịt nướng|đồ nướng|bò bít tết|đồ nhật|đồ hàn|đồ thái|đồ trung|tôm|cua|tôm hùm|lẩu thái|kim chi|súp|xúc xích|phô mai|hộp cơm|cơm trưa|cơm văn phòng|bữa sáng|ăn sáng|bữa trưa|bữa tối|ăn đêm|sầu riêng|xoài|dưa hấu|dâu tây|bưởi|chuối|dừa|thanh long|bơ|vải thiều|măng cụt', 'burger|pasta|spaghetti|steak|ramen|kimchi|soup|cheese|fried chicken|seafood|shrimp|lobster|breakfast|lunch|dinner|brunch|durian|mango|watermelon|strawberry|banana|orange|apple|coconut|avocado|sandwich|hotpot|curry|rice|meat|vegetable|pizza|hamburger|sushi|tokbokki|salad'],
  ['food calm~', 'trà chanh|trà đá|trà hoa cúc|trà sen|trà xanh|trà ô long|cà phê sữa đá|cà phê muối|cà phê trứng|cà phê đen|cà phê phin|cà phê rang xay|hạt cà phê|nước mía|nước dừa|sinh tố|nước chanh|nước cam|sữa|sữa hạt|ca cao|cacao nóng|nước khoáng|nước ngọt|nước tăng lực', 'bubble tea|milk tea|green tea|herbal tea|latte|cappuccino|espresso|coffee bean|smoothie|juice|lemonade|milk|cocoa|soda|energy drink|sparkling water|matcha'],
  ['food luxury~', 'rượu vang|rượu mạnh|hầm rượu|ẩm thực cao cấp|nhà hàng sang trọng|fine dining|tổ yến|yến sào|nhân sâm|trứng cá muối', 'champagne|whiskey|wine tasting|gourmet|omakase|michelin|caviar|truffle|sommelier|whisky|cocktail'],
  ['food health~', 'ăn chay|món chay|đồ chay|cơm chay|quán chay|thuần chay|ăn sạch|thực dưỡng|ăn kiêng|ăn uống lành mạnh|ăn uống khoa học|đồ ăn healthy|ngũ cốc|yến mạch|nước detox', 'vegan|vegetarian|healthy food|healthy eating|salad bowl|detox|superfood|keto|oatmeal|plant based|granola'],
  ['food howto~ family~', 'nấu cơm|vào bếp|nấu ăn cho gia đình|mâm cơm|mâm cơm gia đình|món ngon mỗi ngày|làm bánh|học làm bánh|muối dưa|kho cá|chiên trứng|nồi chiên không dầu|mẹo nấu ăn|đi chợ|đi chợ nấu ăn|cơm nhà|cơm mẹ nấu', 'baking|meal prep|family dinner|family meal|air fryer|home cook|cooking show|easy recipe'],
  ['food playful~ talk~', 'review đồ ăn|review quán ăn|ăn thử|ăn sập sài gòn|ăn hết hà nội|thử thách ăn cay|ăn gì hôm nay|hôm nay ăn gì|tín đồ ăn uống|food tour', 'food review|mukbang|foodie|taste test|food vlog|food blogger|spicy challenge'],
  ['food serious~ health~', 'an toàn thực phẩm|vệ sinh an toàn thực phẩm|thực phẩm bẩn|hàn the|chất bảo quản|hạn sử dụng|dị ứng thực phẩm', 'food safety|expired food|preservative|food allergy|food waste'],
  // body, illness, first aid
  ['health serious explain~', 'dấu hiệu bệnh|dấu hiệu ung thư|dấu hiệu đột quỵ|đột quỵ|đau tim|nhồi máu cơ tim|huyết áp cao|cao huyết áp|huyết áp|mỡ máu|tai biến|suy thận|xơ gan|viêm gan|viêm phổi|hen suyễn|lao phổi|loãng xương|thoái hóa khớp|gút|sa sút trí tuệ|sốt xuất huyết|tay chân miệng|cúm|cúm mùa|thủy đậu|sởi|dịch bệnh|đại dịch|bệnh truyền nhiễm|bệnh dại|u xơ|khối u|béo phì|suy dinh dưỡng|thiếu máu|bệnh hiếm', 'stroke|heart attack|heart disease|high blood pressure|blood pressure|cholesterol|asthma|hepatitis|pneumonia|dementia|dengue|flu|influenza|measles|epidemic|pandemic|infection|disease|illness|symptom|obesity|cancer|diabetes|tumor|alzheimer|covid|hiv'],
  ['health explain~', 'đau đầu|đau lưng|đau bụng|đau dạ dày|đau vai gáy|đau khớp|đau họng|ho|sổ mũi|cảm lạnh|cảm cúm|sốt cao|bị sốt|hạ sốt|chóng mặt|buồn nôn|tiêu chảy|táo bón|ợ chua|trào ngược dạ dày|dị ứng|mẩn ngứa|viêm xoang|say xe|tê tay|chuột rút|cận thị|mỏi mắt|khô mắt|ù tai|sâu răng|đau răng|viêm da|triệu chứng|mệt mỏi', 'headache|back pain|stomach ache|neck pain|cough|fever|allergy|dizziness|nausea|acid reflux|sore throat|joint pain|cold and flu|myopia|eye strain|fatigue|toothache|cavity|migraine'],
  ['health howto serious~', 'sơ cứu|cấp cứu|xe cấp cứu|sơ cứu bỏng|bị bỏng|hóc dị vật|hô hấp nhân tạo|ép tim|đuối nước|phòng chống đuối nước|cầm máu|bong gân|gãy xương|rắn cắn|điện giật|ngộ độc|ngộ độc thực phẩm|say nắng|sốc nhiệt|côn trùng cắn|băng bó|sốc phản vệ', 'first aid|cpr|emergency|choking|burn|drowning|bleeding|sprain|food poisoning|heatstroke|ambulance|poisoning|fracture'],
  ['health serious~', 'khám bệnh|khám sức khỏe|khám sức khỏe định kỳ|xét nghiệm|phẫu thuật|mổ|tiêm phòng|tiêm chủng|vắc xin|uống thuốc|thuốc kháng sinh|kháng sinh|kháng thuốc|bảo hiểm y tế|đặt lịch khám|bệnh nhân|người bệnh|phục hồi chức năng|vật lý trị liệu|tầm soát ung thư|siêu âm|hiến tạng|chạy thận', 'vaccine|vaccination|surgery|checkup|health check|patient|antibiotic|screening|physiotherapy|rehabilitation|telemedicine|pharmacy|pill|organ donation|treatment'],
  ['health culture~ calm~', 'đông y|thuốc nam|thuốc bắc|châm cứu|bấm huyệt|xông hơi|thảo dược|y học cổ truyền|ngâm chân|cạo gió|lá thuốc|bài thuốc dân gian|xoa bóp', 'acupuncture|herbal medicine|traditional medicine|herb|reflexology|aromatherapy|sauna'],
  ['health calm~ explain~', 'rửa tay|uống đủ nước|uống nước|tắm nắng|tư thế ngồi|ngồi đúng tư thế|đánh răng|chăm sóc răng miệng|vệ sinh cá nhân|sống khỏe|lối sống lành mạnh|thói quen lành mạnh|thực phẩm chức năng|tăng sức đề kháng|sống thọ|niềng răng|bọc răng sứ|trồng răng', 'wash hands|hand washing|hydration|posture|brush teeth|oral care|healthy lifestyle|healthy habit|supplement|longevity|braces|hygiene|protein|vitamin'],
  ['health calm~ dreamy~', 'ngủ sớm|ngủ trưa|ngủ đủ giấc|buồn ngủ|ngủ gật|khó ngủ|ngủ ngáy|thức khuya|giờ đi ngủ|dậy sớm|đồng hồ sinh học', 'insomnia|bedtime|sleepy|sleep better|white noise|early bird|circadian rhythm|snoring|sleep hygiene'],
  ['health serious~ calm~ people~', 'lo âu|rối loạn lo âu|giảm căng thẳng|áp lực|khủng hoảng tuổi trẻ|khủng hoảng hiện sinh|trị liệu tâm lý|tham vấn tâm lý|tự kỷ|tăng động|hội chứng sợ|sang chấn tâm lý|tự tử|phòng chống tự tử|chăm sóc bản thân|yêu bản thân|tổn thương|kiểm soát cảm xúc|quản lý cảm xúc', 'anxiety|depression|stress relief|therapy|autism|adhd|trauma|self care|self love|suicide prevention|panic attack|emotional intelligence|loneliness|overthinking|stress'],
  ['health serious~ bold~', 'thuốc lá|bỏ thuốc lá|cai thuốc lá|hút thuốc|tác hại của thuốc lá|thuốc lá điện tử|rượu bia|tác hại của rượu bia|cai rượu|cai nghiện|ma túy|phòng chống ma túy', 'quit smoking|smoking|vape|vaping|alcohol|addiction|drug abuse|drug prevention'],
  ['health people~ family~', 'mang thai|bà bầu|mẹ bầu|sinh con|sau sinh|trầm cảm sau sinh|cho con bú|sữa mẹ|kinh nguyệt|kỳ kinh nguyệt|mãn kinh|dậy thì|tuổi dậy thì|giáo dục giới tính|vô sinh|hiếm muộn|sức khỏe sinh sản|tránh thai', 'pregnancy|pregnant|childbirth|postpartum|breastfeeding|menstruation|menopause|puberty|sex education|fertility|contraception'],
  ['health family~ cozy~', 'chăm sóc người già|chăm sóc người cao tuổi|người cao tuổi|viện dưỡng lão|chăm người bệnh|sức khỏe người già|chăm sóc ông bà', 'elderly care|elderly|senior|nursing home|caregiver|aging'],
  // fitness and sport
  ['sport health~ energetic~', 'hít đất|chống đẩy|gập bụng|tập bụng|tập mông|tập chân|tập tay|tập vai|bụng sáu múi|giảm mỡ|giảm mỡ bụng|tăng cơ|đốt mỡ|bài tập tại nhà|tập tại nhà|tập thể hình|huấn luyện viên cá nhân|huấn luyện viên|tạ tay|đốt calo', 'push up|sit up|abs|burpee|deadlift|bodybuilding|weight loss|fat loss|home workout|personal trainer|coach|warm up|crossfit|lunge|dumbbell|calorie|weightlifting|plank|squat|cardio|zumba|aerobic|hiit'],
  ['sport calm~ health~', 'giãn cơ|đi bộ|tập thái cực quyền|thái cực quyền|dưỡng sinh cho người già|đi bộ buổi sáng|thể dục buổi sáng', 'stretching|walking|tai chi|morning exercise|barre|flexibility|pilates'],
  ['sport energetic~', 'bóng chuyền|bóng bàn|đá cầu|điền kinh|cầu thủ|đội bóng|đội tuyển|đội tuyển việt nam|đội tuyển quốc gia|bàn thắng|ghi bàn|thủ môn|tiền đạo|tiền vệ|hậu vệ|trọng tài|sân bóng|sân vận động|bán kết|chung kết|tứ kết|vòng loại|world cup|sea games|vô địch|huy chương|cổ động viên|cổ vũ|đá phủi|lịch thi đấu|tỷ số|trượt ván|trượt patin|bóng ném', 'volleyball|table tennis|badminton|baseball|golf club|billiard|championship|final|semifinal|champion|medal|stadium|league|tournament|skateboard|skating|ski|surfing|cycling|player|national team|olympics|formula 1|athletics|rugby|cheerleader|olympic|golf|bida|futsal'],
  ['sport epic~ bold~', 'quyền anh|đấm bốc|muay thái|võ cổ truyền|kiếm đạo|đấu kiếm|đấu vật|vật cổ truyền|nhảy dù|leo núi nhân tạo|thể thao mạo hiểm', 'martial arts|kickboxing|mma|kung fu|wrestling|fencing|fighter|skydiving|extreme sports|rock climbing|climbing|bungee|motocross|boxing|karate|taekwondo|judo|vovinam|sumo|parkour'],
  ['sport nature~', 'lướt sóng|chèo thuyền|chèo sup|lặn biển|bơi lặn|chạy trail|chạy địa hình|đi bộ đường dài|cưỡi ngựa', 'diving|scuba|kayak|hiking|trail running|horse riding|sailing|trekking|snorkeling'],
  // parenting and milestones
  ['family memory~ cozy~ cute~', 'bé tập đi|những bước đi đầu tiên|bước đi đầu tiên|bé biết đi|bé tập nói|tiếng gọi mẹ đầu tiên|đầy tháng|tiệc đầy tháng|tròn một tuổi|bé tròn 1 tuổi|sinh nhật đầu tiên|chào đón em bé|đón con chào đời|con chào đời|em bé chào đời|con lớn lên từng ngày|chiếc răng đầu tiên|thay răng sữa|đặt tên cho con', 'first steps|first word|first birthday|newborn|baby shower|gender reveal|baby milestone|growing up|welcome baby|one year old|baby announcement'],
  ['family kids~ explain~', 'nuôi dạy con|nuôi con|dạy con|làm mẹ|làm bố|làm cha|làm cha mẹ|mẹ bỉm|mẹ bỉm sữa|mẹ đơn thân|bố đơn thân|ăn dặm|biếng ăn|bé biếng ăn|con không chịu ăn|dỗ bé ngủ|cho bé ngủ|bỏ bỉm|bé khóc đêm|thay tã|khủng hoảng tuổi lên 2|tuổi nổi loạn|tuổi dậy thì của con|con cái|kỷ luật tích cực|dạy con tự lập|nói chuyện với con', 'parenting|motherhood|fatherhood|new mom|single mom|single dad|weaning|potty training|positive parenting|tantrum|raising kids|stay at home mom|montessori'],
  ['kids serious~ explain~', 'xâm hại trẻ em|phòng chống xâm hại|bảo vệ trẻ em|an toàn cho trẻ|trẻ xem điện thoại|trẻ nghiện điện thoại|nghiện điện thoại|bạo hành trẻ em|bắt cóc|lạc đường|đi lạc|quy tắc năm ngón tay', 'child safety|child abuse|screen time|stranger danger|child protection|online safety for kids'],
  ['kids playful~ story~', 'truyện kể cho bé|kể chuyện cho bé nghe|truyện trước giờ ngủ|chuyện kể bé nghe|trò chơi cho bé|học màu sắc|học hình khối|dạy bé học|đồ chơi cho bé|xếp hình|búp bê|siêu nhân|bong bóng|thả diều|con diều', 'bedtime story|toy story|building blocks|doll|balloon|kite|learning colors|shapes for kids|children book|lego'],
  // family, ages, memorials
  ['family memory~ cozy~', 'anh em|chị em|em gái|em trai|anh trai|chị gái|em út|họ hàng|cháu gái|cháu trai|cháu nội|cháu ngoại|ba con|mẹ con|hai mẹ con|bố con|hai bố con|mẹ chồng|nàng dâu|con dâu|con rể|sum họp|sum họp gia đình|đoàn tụ|đoàn viên|gia đình nhỏ|ảnh gia đình|về thăm nhà|về quê|tổ ấm|mái ấm|bữa cơm gia đình|gia đình ba thế hệ', 'sister|brother|sibling|grandparent|grandma|grandpa|aunt|uncle|cousin|twins|daughter|family reunion|family photo|homecoming|home sweet home|family gathering|generation'],
  ['family festive memory~', 'mừng thọ|lễ mừng thọ|thượng thọ|sinh nhật mẹ|sinh nhật bố|sinh nhật ba|sinh nhật bà|sinh nhật ông|sinh nhật con|sinh nhật con gái|sinh nhật con trai|sinh nhật vợ|sinh nhật chồng|tròn 60 tuổi|tròn 70 tuổi|tròn 80 tuổi|mừng nhà mới|tân gia|ngày gia đình việt nam', 'mothers day|fathers day|60th birthday|70th birthday|80th birthday|housewarming|mom birthday|dad birthday|family day'],
  ['festive people~ memory~', 'tuổi 18|tròn 18 tuổi|tuổi 20|tuổi 30|tuổi 40|tuổi trung niên|bước sang tuổi mới|tuổi mới|thêm tuổi mới|sinh nhật bạn thân|sinh nhật người yêu|sinh nhật sếp|tiệc sinh nhật|chúc mừng sinh nhật', 'happy birthday|18th birthday|sweet sixteen|turning 30|birthday party|birthday wish'],
  ['memory sad~ family~ calm~', 'giỗ|ngày giỗ|đám giỗ|đám tang|tang lễ|cáo phó|người đã khuất|người đã mất|qua đời|tiễn đưa|tiễn biệt|vĩnh biệt|di ảnh|nhớ mẹ|nhớ bố|nhớ ba|nhớ bà|nhớ ông|49 ngày|thăm mộ|viếng mộ|nghĩa trang', 'funeral|memorial|in loving memory|obituary|remembrance|cemetery|rest in peace|passed away|condolence|celebration of life'],
  ['family sad~ serious~', 'ly hôn|ly thân|gia đình tan vỡ|bạo lực gia đình|ngoại tình|cãi nhau|mâu thuẫn gia đình|khoảng cách thế hệ|mồ côi|trẻ mồ côi|con nuôi|xa nhà|xa quê|xa gia đình', 'divorce|domestic violence|orphan|adoption|generation gap|cheating|broken home|homesick'],
  // love and weddings
  ['festive romantic memory~', 'đám hỏi|lễ ăn hỏi|ăn hỏi|dạm ngõ|lễ dạm ngõ|rước dâu|lễ cưới|tiệc cưới|cô dâu|chú rể|cô dâu chú rể|váy cưới|ảnh cưới|album cưới|chụp ảnh cưới|save the date|nhà hàng tiệc cưới|phù dâu|phù rể|lễ vu quy|lễ thành hôn|lời thề|bó hoa cưới|phóng sự cưới|đính hôn|thiệp cưới online', 'bride|groom|wedding invitation|wedding dress|wedding photo|wedding video|bridesmaid|vow|wedding ring|wedding planner|just married|pre wedding|honeymoon'],
  ['romantic memory~', 'kỷ niệm ngày yêu|yêu xa|tỏ tình|mối tình đầu|thầm thương|đơn phương|yêu đơn phương|nhớ người yêu|nắm tay|nụ hôn|hẹn ước|ngày 14 2|thư tình|lời yêu|tình già|bên nhau trọn đời|tuần trăng mật|chuyện tình|chuyện tình yêu|tình nhân|ngày đầu gặp nhau|chuyện hai đứa', 'first love|boyfriend|girlfriend|long distance|love story|love letter|confession|date night|soulmate|kiss|relationship|dating|our story|i love you|crush'],
  ['romantic playful~', 'hội độc thân|độc thân|độc thân vui tính|ngày độc thân|người yêu cũ|thả thính|mai mối|hẹn hò qua mạng|tán gái|xem mắt', 'single life|blind date|flirting|matchmaking|tinder|pick up line'],
  ['sad romantic~', 'tan vỡ|đổ vỡ|tình cũ|quên người cũ|lụy tình|nhớ ai đó|bị phản bội|phản bội|người thứ ba|buông tay', 'breakup|heartbreak|heartbroken|ex boyfriend|ex girlfriend|moving on|betrayal'],
  // holidays and ceremonies
  ['festive culture~ family~ cozy~', 'giao thừa|đêm giao thừa|mùng 1 tết|mùng một tết|lì xì|bao lì xì|hoa mai|hoa đào|đào quất|cây nêu|câu đối đỏ|câu đối|xông đất|tất niên gia đình|ông công ông táo|cúng ông táo|táo quân|chợ tết|sắm tết|dọn nhà đón tết|về quê ăn tết|đón tết|du xuân|đón xuân|chúc xuân|xuân về|năm con ngựa|tết bính ngọ|rằm tháng giêng', 'lunar new year eve|lucky money|red envelope|chinese new year|spring festival|new year wish|zodiac year'],
  ['festive energetic~', 'pháo hoa|bắn pháo hoa|tết dương lịch|năm mới dương lịch|đón năm mới|đếm ngược năm mới|chào năm mới|đêm nhạc năm mới', 'fireworks|new year eve|new year countdown|happy new year'],
  ['festive cozy~ playful~', 'ông già noel|cây thông noel|cây thông|đêm giáng sinh|quà giáng sinh|người tuyết|tuần lộc|vòng nguyệt quế', 'santa|santa claus|christmas tree|snowman|reindeer|merry christmas|christmas eve|advent|thanksgiving|easter'],
  ['festive kids~ culture~', 'rước đèn|đèn ông sao|đèn lồng|chị hằng|chú cuội|phá cỗ|đêm trung thu|múa lân|quốc tế thiếu nhi|1 6|tết thiếu nhi', 'lantern|mid autumn|mid autumn festival|lion dance|children day|lantern festival'],
  ['festive kids~ playful~ scary~', 'hóa trang|đêm halloween|bí ngô|kẹo hay bị ghẹo|tiệc hóa trang|cosplay halloween', 'pumpkin|trick or treat|costume|costume party'],
  ['festive people~ romantic~', '8 3|ngày 8 3|quốc tế phụ nữ|ngày quốc tế phụ nữ|20 10|ngày 20 10|ngày phụ nữ việt nam|tặng hoa|chúc chị em', 'womens day|international womens day'],
  ['school memory~ people~', '20 11|ngày 20 11|ngày nhà giáo|ngày nhà giáo việt nam|tri ân thầy cô|thầy cô cũ|cô giáo cũ|thầy giáo cũ|người lái đò|nhớ ơn thầy cô', 'teachers day|dear teacher'],
  ['history serious~ inspiring~', 'quốc khánh|2 9|ngày quốc khánh|30 4|giải phóng miền nam|ngày thống nhất|thống nhất đất nước|27 7|thương binh liệt sĩ|liệt sĩ|tri ân liệt sĩ|cựu chiến binh|diễu binh|duyệt binh|22 12|ngày thành lập quân đội|yêu nước|lòng yêu nước|cờ đỏ sao vàng|quốc ca|chào cờ|tổ quốc|mẹ việt nam anh hùng', 'independence day|national day|veteran|patriotic|patriotism|parade|national flag|martyr'],
  ['culture festive~ nostalgic~', 'giỗ tổ hùng vương|giỗ tổ|10 3|đền hùng|vu lan|lễ vu lan|bông hồng cài áo|tết đoan ngọ|thanh minh|tảo mộ|rằm tháng bảy|tháng cô hồn|cúng rằm|thắp hương|bàn thờ|bàn thờ gia tiên|thờ cúng tổ tiên|tổ tiên|lễ chùa|đi chùa|đi lễ đầu năm|hội làng|đình làng|lễ hội chùa hương|hội lim|đua thuyền|chọi trâu|đâm trâu|cúng khai trương|động thổ|lễ động thổ', 'ancestor|ancestor worship|altar|incense|ghost festival|pilgrimage|village festival|ritual|ceremony|dragon boat'],
  ['work festive~', 'ngày doanh nhân|ngày thầy thuốc|ngày thầy thuốc việt nam|ngày nhà báo|quốc tế lao động|1 5|ngày của nghề', 'labor day|doctors day|nurses day|international workers day'],
  // religion and spirit
  ['calm culture~', 'tụng kinh|kinh phật|ngồi thiền|khóa tu|đức phật|quan âm|lời phật dạy|nhân quả|ăn chay ngày rằm|sư thầy|tu viện|công giáo|đức mẹ|chúa giêsu|thánh lễ|kinh thánh|tin lành|đạo hồi|đi nhà thờ', 'buddha|buddhism|karma|monk|monastery|church|bible|jesus|christian|catholic|islam|ramadan|gospel|god|faith|religion'],
  ['mysterious culture~', 'phong thủy|xem bói|bói toán|coi ngày|xem ngày tốt|con giáp|12 con giáp|thần số học|nhân tướng học|giải mã giấc mơ|hầu đồng|lên đồng|đạo mẫu|bùa ngải|tâm linh việt nam|cung bọ cạp|cung song ngư|luật hấp dẫn', 'feng shui|numerology|horoscope|fortune telling|crystal|palmistry|manifestation|spiritual'],
  // places and regions
  ['travel nature~ dreamy~', 'đà lạt|sa pa|hà giang|mộc châu|ninh bình|tràng an|vịnh hạ long|hạ long|phong nha|quảng bình|tây bắc|đông bắc|tây nguyên|măng đen|cao bằng|thác bản giốc|mù cang chải|y tý|tà xùa|săn mây|ba vì|tam đảo|vườn quốc gia', 'ha long bay|mountain view|national park|road trip|hidden gem|sapa|fansipan'],
  ['travel nature~ energetic~', 'đà nẵng|nha trang|phú quốc|vũng tàu|quy nhơn|phú yên|mũi né|côn đảo|lý sơn|cát bà|sầm sơn|cửa lò|cô tô|hồ tràm|phan thiết|kỳ nghỉ hè|nghỉ hè|du lịch biển|nghỉ dưỡng|du thuyền', 'summer vacation|beach trip|cruise|tropical|summer holiday|getaway|yacht|pool party'],
  ['culture travel~ nostalgic~', 'hội an|cố đô huế|xứ huế|đường lâm|bát tràng|miền tây|miền tây sông nước|đồng bằng sông cửu long|cần thơ|chợ nổi|chợ nổi cái răng|miền trung|miền bắc|miền nam|bắc trung nam|an giang|châu đốc|bến tre|cà mau|kinh bắc|tháp chàm|mỹ sơn|chợ phiên|chợ phiên vùng cao|bản làng|vùng cao|người h mông|người chăm|người thái|người khmer|cồng chiêng|nhà rông|nhà sàn', 'mekong delta|floating market|ethnic minority|vietnam'],
  ['city travel~', 'hồ gươm|hồ tây|phố cổ hà nội|bến thành|chợ bến thành|phố đi bộ|nhà thờ đức bà|landmark 81|hải phòng|bình dương|biên hòa|tp hcm|thành phố hồ chí minh|sài thành|thủ đô', 'saigon|hanoi|ho chi minh city|new york|city tour|times square'],
  ['city', 'cao ốc|tòa nhà|nhà cao tầng|hẻm nhỏ|con hẻm|ngõ nhỏ|vỉa hè|đèn neon|đèn đường|biển hiệu|tàu điện ngầm|xe buýt|trạm xe buýt|nhịp sống thành phố|cuộc sống thành thị|đô thị thông minh|quy hoạch đô thị|sân thượng|quán cóc|chợ|khu phố', 'skyscraper|alley|rooftop|subway|bus|bus stop|city life|city light|billboard|smart city|urban planning|neighborhood|bridge|market|metro'],
  ['city serious~', 'kẹt xe|tắc đường|kẹt xe giờ cao điểm|ngập nước|giá thuê nhà|bụi bặm|ồn ào phố thị|khói bụi|trộm cắp|móc túi', 'traffic jam|rush hour|commute|overcrowding|pickpocket'],
  ['city calm~ nostalgic~', 'sài gòn sáng sớm|hà nội mùa thu|hà nội mùa đông|sài gòn mưa|cà phê bệt|chung cư cũ|tàu điện cũ|sài gòn về đêm|một mình giữa thành phố', 'rainy city|city at night|lonely city|city morning'],
  ['travel culture~', 'nhật bản|hàn quốc|trung quốc|thái lan|đài loan|nước mỹ|nước úc|nước anh|nước đức|ấn độ|lào|du lịch nước ngoài|du lịch châu âu|vòng quanh thế giới|kỳ quan thế giới|văn hóa các nước', 'japan|korea|china|thailand|france|italy|london|india|usa|america|australia|germany|spain|around the world|world wonder|abroad|overseas|landmark|singapore|paris|dubai|bali|campuchia|tokyo|seoul'],
  ['travel', 'khách du lịch|du khách|đặt phòng|đặt phòng khách sạn|xách vali lên và đi|hành lý|lịch trình|lịch trình du lịch|du lịch bụi|du lịch tự túc|du lịch một mình|check in|điểm check in|săn vé rẻ|địa điểm vui chơi|công viên|khu nghỉ dưỡng|nhà nghỉ|cẩm nang du lịch|ba lô|la bàn', 'traveler|backpacking|backpacker|solo travel|itinerary|luggage|suitcase|passport|airport|flight|booking|tourist|travel guide|travel vlog|compass|sightseeing|staycation|bucket list|theme park|vali|bungalow|glamping'],
  ['travel serious~ explain~', 'xin visa|hộ chiếu|làm hộ chiếu|định cư|định cư nước ngoài|xuất khẩu lao động|nhập cư|giấy phép lao động|thẻ xanh|nhập quốc tịch|du học sinh|người việt xa xứ', 'immigration|work permit|green card|customs|expat|citizenship|border|refugee|visa'],
  // transport and machines
  ['vehicle', 'xe tải|xe khách|xe buýt điện|tàu thủy|phà|thuyền|trực thăng|khinh khí cầu|tàu cao tốc|đường sắt cao tốc|đường sắt|xe container|xe cứu hỏa|máy xúc|cần cẩu|máy cày|xe phân khối lớn|mô tô|siêu xe|xe sang|xe cổ|độ xe|xe địa hình|tàu ngầm|xe tăng|bằng lái xe|học lái xe', 'taxi|helicopter|hot air balloon|high speed rail|railway|tractor|excavator|crane|scooter|supercar|sports car|classic car|suv|submarine|electric car|ev|driving|racing|driving license|road|highway|ferry|vespa'],
  ['vehicle serious~ explain~', 'biển báo|biển báo giao thông|luật giao thông|tai nạn giao thông|đội mũ bảo hiểm|mũ bảo hiểm|nồng độ cồn|uống rượu lái xe|vượt đèn đỏ|đèn giao thông|biển số xe|phạt nguội|thắt dây an toàn', 'road safety|traffic law|traffic sign|traffic light|drunk driving|helmet|seat belt|car accident|accident|speeding'],
  ['work vehicle~ explain~', 'dây chuyền sản xuất|sản xuất|gia công|cơ khí|máy cnc|tự động hóa|nhà máy thông minh|công nghiệp|khu công nghiệp|thép|xi măng|dệt may|da giày|bản vẽ kỹ thuật|kiểm tra chất lượng|chất lượng sản phẩm|bảo trì', 'manufacturing|assembly line|automation|industry|industrial|steel|cement|engineering|mechanical|blueprint|quality control|cnc|maintenance|production line|oil and gas|mining|gear'],
  // technology and digital life
  ['tech futuristic~ explain~', 'ai tạo sinh|trợ lý ảo|mô hình ngôn ngữ|học máy|học sâu|mạng nơ ron|ai thay thế con người|ai cướp việc|ai vẽ tranh|dùng ai|viết prompt|câu lệnh ai|xe tự lái|thực tế ảo|thực tế tăng cường|kính thực tế ảo|vũ trụ ảo|máy tính lượng tử|in 3d|internet vạn vật|điện toán đám mây|đám mây dữ liệu|dữ liệu lớn|chất bán dẫn|bán dẫn|vi mạch|chuyển đổi số|thành phố thông minh|robot hút bụi|robot hình người', 'chatgpt|chat gpt|claude|gemini|generative ai|machine learning|deep learning|neural network|llm|prompt|ai agent|ai tool|virtual reality|vr|ar|augmented reality|metaverse|self driving car|iot|cloud computing|big data|semiconductor|3d printing|nft|web3|quantum computer|digital transformation|humanoid robot|drone|automation tool|data center|server|api|chatbot|deepfake|5g'],
  ['tech product~', 'máy tính bảng|điện thoại mới|tai nghe không dây|đồng hồ thông minh|bàn phím|bàn phím cơ|chuột máy tính|tivi thông minh|sạc dự phòng|pin điện thoại|máy ảnh cũ|máy in|loa bluetooth|loa thông minh|card đồ họa|build pc', 'tablet|smartwatch|earbuds|keyboard|mechanical keyboard|monitor|speaker|charger|gaming pc|tv|ipad|macbook|android|gpu|tech review|wearable|router|laptop|iphone|tivi|flycam|wifi'],
  ['app screen howto~', 'cài đặt ứng dụng|cách dùng ứng dụng|hướng dẫn sử dụng phần mềm|đăng ký tài khoản|đăng nhập|quét mã qr|mã qr|quay màn hình|tải ứng dụng|google sheets|google drive|chỉnh ảnh|chỉnh sửa ảnh|chỉnh sửa video|dựng phim|cắt ghép', 'screen recording|walkthrough|product tour|app demo|software demo|app tutorial|qr code|sign up|login|spreadsheet|photo editing|video editing|capcut|user guide|feature update|changelog|web design|landing page|app store|plugin|extension|automation workflow|excel|powerpoint|canva|photoshop|figma|notion'],
  ['app work~', 'phần mềm quản lý|phần mềm kế toán|phần mềm bán hàng|ứng dụng giao đồ ăn|ứng dụng đặt xe|ứng dụng ngân hàng|ví điện tử|thanh toán online|thanh toán không tiền mặt|ứng dụng học tiếng anh|ứng dụng hẹn hò|sàn thương mại điện tử|thương mại điện tử|ứng dụng sức khỏe|chính phủ điện tử|dịch vụ công trực tuyến', 'mobile app|crm|erp|e wallet|online payment|cashless|delivery app|banking app|fintech|platform|online banking|edtech|no code|open source|marketplace'],
  ['tech people~ short~', 'mạng xã hội|sống ảo|nghiện mạng xã hội|cai mạng xã hội|cai điện thoại|thời đại số|lướt điện thoại|câu view|thuật toán tiktok|cư dân mạng|bình luận ác ý', 'social media|digital detox|doomscrolling|screen addiction|netizen|hashtag|follower|algorithm feed|live stream|online life|facebook|zalo|instagram|youtube|livestream'],
  ['tech serious explain~', 'lừa đảo qua mạng|lừa đảo trực tuyến|lừa đảo qua điện thoại|lừa đảo online|chiêu trò lừa đảo|giả danh công an|cuộc gọi lừa đảo|cuộc gọi rác|link lạ|bấm vào link lạ|mã otp|bị hack|mất tài khoản|hack facebook|đánh cắp thông tin|lộ thông tin cá nhân|bảo vệ thông tin cá nhân|dữ liệu cá nhân|quyền riêng tư|mật khẩu|đặt mật khẩu mạnh|xác thực hai lớp|mã độc|virus máy tính|tin giả|an toàn trên mạng|bạo lực mạng|bắt cóc online|việc nhẹ lương cao', 'online scam|phishing|fake news|password|privacy|data privacy|hacked|malware|two factor authentication|cyberbullying|identity theft|fraud|spam|data breach|online safety|misinformation|ransomware|encryption'],
  // money
  ['money explain~ serious~', 'tài chính cá nhân|quản lý tiền|quản lý tài chính|quản lý tài chính cá nhân|lãi kép|quỹ dự phòng|quỹ khẩn cấp|lập ngân sách|ngân sách|cổ phiếu|trái phiếu|chứng chỉ quỹ|vàng miếng|giá vàng|gửi tiết kiệm|sổ tiết kiệm|tỷ giá|ngoại tệ|lương hưu|nghỉ hưu sớm|tự do tài chính|thu nhập thụ động|thẻ tín dụng|nợ xấu|điểm tín dụng|vay tiêu dùng|thị trường chứng khoán|thị trường|cung ứng tiền|suy thoái|khủng hoảng kinh tế', 'personal finance|compound interest|emergency fund|bond|credit card|credit score|debt|exchange rate|passive income|financial freedom|retirement|pension|recession|interest rate|stock market|etf|mortgage|financial literacy|gold price|asset|wealth|trading|forex|cash flow|mutual fund|gdp'],
  ['money serious~', 'lừa đảo đầu tư|đa cấp|tín dụng đen|vay nặng lãi|cho vay nặng lãi|app vay tiền|đòi nợ|vỡ nợ|phá sản|cờ bạc|cá độ|cá độ bóng đá|đánh bạc|lô đề|sập sàn chứng khoán|bong bóng bất động sản', 'ponzi|loan shark|bankruptcy|gambling|betting|pyramid scheme|investment scam|market crash'],
  ['money people~ playful~', 'hết tiền|cuối tháng hết tiền|lương về|nhận lương|tiêu tiền|mua sắm|nghiện mua sắm|cháy túi|viêm màng túi|tiền lẻ|heo đất|bỏ ống heo|săn đồ rẻ|sống tiết kiệm|tiền tiêu vặt|xổ số|vé số|trúng số', 'payday|broke|shopping|shopping haul|piggy bank|frugal|pocket money|lottery|salary|spending'],
  ['money tech~ futuristic~', 'tiền ảo|tiền số|tiền điện tử là gì|sàn giao dịch|ví tiền điện tử|đào coin|tài sản số', 'cryptocurrency|ethereum|token|defi|crypto wallet|digital currency|bitcoin'],
  ['data money~ serious~', 'báo cáo tài chính|báo cáo năm|báo cáo quý|báo cáo thường niên|báo cáo tháng|kết quả khảo sát|khảo sát|phân tích số liệu|số liệu bán hàng|bảng số liệu|tỷ lệ|phần trăm|dân số|kế hoạch năm|lợi nhuận|chi phí|dòng tiền', 'annual report|quarterly report|survey|survey result|data analysis|analytics|profit|cost|metric|population|financial report|benchmark|pie chart|bar chart|forecast|data visualization'],
  // housing
  ['home money~', 'mua nhà|bán nhà|thuê nhà|cho thuê nhà|cho thuê căn hộ|nhà ở xã hội|đất nền|bán đất|mua đất|sổ đỏ|sổ hồng|dự án bất động sản|căn hộ cao cấp|nhà mẫu|mua chung cư|môi giới nhà đất|môi giới bất động sản|mặt bằng|cho thuê mặt bằng|khu đô thị', 'property|rent|rental|landlord|tenant|condo|realtor|house for sale|open house|real estate agent|house tour|room tour|studio apartment|penthouse'],
  ['home cozy~', 'góc nhà|góc phòng|phòng bếp|nhà bếp|phòng tắm|phòng làm việc|phòng trẻ em|ban công|sân vườn|nhà cấp 4|nhà nhỏ|nhà nhỏ xinh|nhà gỗ|nhà vườn|cải tạo nhà|cải tạo phòng|decor phòng|phòng ngủ nhỏ|sắp xếp nhà cửa|sắp xếp tủ đồ|nhà mới|dọn về nhà mới|kiến trúc sư|bếp lửa|căn phòng', 'kitchen makeover|bathroom|living room|bedroom|balcony|tiny house|cabin|cottage|room makeover|organizing|new home|architect|interior design|home renovation|farmhouse|loft|fireplace|smart home'],
  ['home serious~ explain~', 'phòng cháy chữa cháy|cháy nhà|cháy chung cư|thoát hiểm|kỹ năng thoát hiểm|bình chữa cháy|chập điện|an toàn điện|rò rỉ gas|bình gas|chống trộm', 'fire safety|fire drill|evacuation|fire extinguisher|smoke alarm|electrical safety|gas leak|home security'],
  // law, tax, papers
  ['work serious explain~', 'luật lao động|luật đất đai|luật hôn nhân|luật dân sự|tư vấn luật|tư vấn pháp luật|pháp luật|bộ luật|quyền lợi người lao động|thủ tục|thủ tục hành chính|giấy tờ|giấy phép|giấy phép kinh doanh|đăng ký kinh doanh|đăng ký kết hôn|giấy khai sinh|căn cước|căn cước công dân|định danh điện tử|hộ khẩu|tạm trú|di chúc|thừa kế|tranh chấp|kiện tụng|tòa án|thẩm phán|bản quyền|sở hữu trí tuệ|quyền tác giả|hợp đồng|hồ sơ', 'legal|lawyer|court|judge|justice|copyright|intellectual property|inheritance|regulation|compliance|legal advice|paperwork|license|human rights|constitution|labor law|trademark|patent|vneid'],
  ['money serious explain~', 'thuế thu nhập cá nhân|quyết toán thuế|khai thuế|hoàn thuế|thuế hộ kinh doanh|hộ kinh doanh|hóa đơn điện tử|hóa đơn|thuế giá trị gia tăng|vat|bảo hiểm xã hội|bảo hiểm nhân thọ|bảo hiểm thất nghiệp|rút bảo hiểm xã hội|bảo hiểm xe|bồi thường|lương tối thiểu', 'income tax|tax return|invoice|vat refund|social insurance|life insurance|health insurance|tax season|accounting|audit|bookkeeping'],
  // clubs, volunteering, fundraising
  ['event playful~ energetic~ people~', 'tuyển thành viên|tuyển thành viên câu lạc bộ|câu lạc bộ|giới thiệu câu lạc bộ|đoàn trường|hội sinh viên|đoàn thanh niên|ban truyền thông|ban nhân sự|gen mới|nhóm sinh viên|hội nhóm|cộng đồng', 'club|join us|join our club|student club|membership|community|recruit member|student union|meetup|volunteer recruitment|clb'],
  ['inspiring people~', 'tình nguyện viên|mùa hè xanh|áo xanh tình nguyện|làm từ thiện|gây quỹ|kêu gọi quyên góp|quyên góp quần áo|quyên góp sách|ủng hộ đồng bào|ủng hộ miền trung|cứu trợ|cứu trợ lũ lụt|hoàn cảnh khó khăn|trẻ em nghèo|trẻ em vùng cao|xây trường vùng cao|áo ấm cho em|bữa cơm từ thiện|quỹ từ thiện|quỹ học bổng|người khuyết tật|người vô gia cư|lá lành đùm lá rách|chung tay|tử tế|việc tử tế|lòng tốt|người tốt việc tốt|nhà tình thương|giúp đỡ người khác|sẻ chia|yêu thương', 'volunteer|volunteering|fundraiser|fundraising|nonprofit|relief|kindness|crowdfunding|disability|homeless|community service|giving back|social impact|blood donation|helping hand|donate'],
  // events and contests
  ['event', 'giấy mời|thư ngỏ|lễ ra mắt|họp báo|buổi ra mắt|đêm gala|đại hội|hội nghị|hội nghị khách hàng|tọa đàm|hội chợ triển lãm|đăng ký tham gia|vé sự kiện|mở bán vé|lịch trình sự kiện|sắp diễn ra|ngày hội|thông báo nghỉ lễ|thông báo nghỉ tết|dời lịch|giao lưu|buổi giao lưu|gặp gỡ|tổ chức sự kiện|đổi địa chỉ|chuyển địa điểm|hội thao', 'seminar|summit|expo|ticket|registration|save the seat|rsvp|event recap|event planner|open day|press conference|trade show|fair|schedule|notice|festival lineup|fan meeting|gala|talkshow'],
  ['event energetic~ bold~', 'cuộc thi|cuộc thi ảnh|thi vẽ|thi hát|thi hùng biện|hùng biện|tranh biện|thể lệ|thể lệ cuộc thi|giải thưởng|trao giải|lễ trao giải|công bố kết quả|công bố người thắng|bình chọn|ban giám khảo|thí sinh|tìm kiếm tài năng|gameshow truyền hình|bốc thăm trúng thưởng|quay số trúng thưởng|quà khủng|phát động', 'contest|competition|award|award ceremony|prize|winner|giveaway|hackathon|lucky draw|vote|talent show|debate|challenge|nominee|trophy|minigame'],
  ['event energetic~ short~', 'còn 3 ngày|còn 7 ngày|còn 1 ngày|sắp đến rồi|ngày cuối cùng|hạn chót|hôm nay là ngày|chờ đón|đón chờ', 'days left|last chance|last call|stay tuned|final countdown|tomorrow|save your spot'],
  // arts, crafts, craft villages
  ['handmade', 'móc len|len sợi|thêu tay|thêu thùa|làm gốm|nặn đất sét|đất nặn|làm nến|làm xà phòng|xà phòng thủ công|gấp giấy|xếp giấy|cắt dán|làm thiệp|làm đồ handmade|làm đồ da|đồ da|mộc thủ công|khắc gỗ|điêu khắc|in lụa|đan móc|kết cườm|vòng tay handmade|tranh ghép vải|tranh cát|tranh đính đá|sổ tay|bút chì màu', 'crochet|knitting|embroidery|origami|paper craft|papercut|soap making|candle making|woodworking|wood carving|leather|sculpture|screen printing|macrame|beading|quilting|patchwork|pottery class|paper cutout|claymation|plasticine|collage|linocut|sculpting|scrapbook'],
  ['handmade culture~', 'tranh|vẽ tranh|bức tranh|tranh sơn dầu|sơn dầu|tranh lụa|tranh màu nước|tranh dân gian|họa sĩ|hội họa|nghệ thuật|nghệ thuật đương đại|phòng trưng bày|triển lãm tranh|tác phẩm nghệ thuật|vẽ chân dung|vẽ chì|ký họa|tranh tường|nghệ thuật đường phố', 'painting|oil painting|art|gallery|art gallery|art exhibition|artwork|street art|mural|illustration|sketchbook|fine art|contemporary art|abstract|impressionism|brush|ink|graffiti'],
  ['culture handmade~ nostalgic~', 'làng gốm|làng gốm bát tràng|làng lụa|làng lụa vạn phúc|làng nón|làng hương|làng đèn lồng|làng tranh đông hồ|làng tranh|làng đúc đồng|làng mây tre đan|mây tre đan|đan lát|chiếu cói|dệt vải|dệt thổ cẩm|thổ cẩm|khung cửi|đúc đồng|chạm bạc|khảm trai|tò he|làm nón|quạt giấy|giấy dó|tranh hàng trống|tranh thủy mặc|nghệ nhân|nghề truyền thống|nghề xưa|giữ nghề|gốm chu đậu|hoa văn|họa tiết cổ|cổ phục|việt phục|áo tứ thân|áo bà ba|khăn rằn|áo nhật bình', 'artisan|weaving|brocade|lacquer|lacquerware|bamboo|woodblock print|traditional costume|kimono|hanbok|hanfu|ao dai|folk art|ornament|pattern|bronze casting'],
  ['culture music~ nostalgic~', 'chèo|hát chèo|tuồng|hát tuồng|hát bội|quan họ|dân ca|dân ca quan họ|dân ca nam bộ|ca trù|hát xẩm|xẩm|chầu văn|hát ru|đờn ca tài tử|vọng cổ|nhã nhạc|nhã nhạc cung đình huế|ca huế|hò huế|đàn bầu|đàn tranh|đàn nguyệt|đàn tỳ bà|đàn t rưng|sáo trúc|trống đồng|múa sạp|múa dân gian|rối nước|múa rối nước|hát then', 'folk song|folk music|water puppet|opera|traditional music|bamboo flute|folk dance|puppet|puppet show|geisha|kabuki|beijing opera'],
  // music and stage
  ['music energetic~', 'nhạc trẻ|nhạc pop|nhạc rap|nhạc remix|nhạc điện tử|nhạc dance|nhạc rock|nhạc quẩy|đêm nhạc|lễ hội âm nhạc|nhóm nhạc|nhóm nhạc hàn|nhảy hiện đại|vũ đạo|nhảy đường phố|dàn trống|hát karaoke|hát live|thi nhảy|nhảy cover|quẩy', 'pop|pop music|rock|hip hop|edm|kpop|k pop|remix|techno|house music|punk|drum|music festival|choreography|street dance|breakdance|karaoke night|dance cover|vpop|girl group|boy band|beat|disco|jpop|nightclub|rock band|trap music|vinahouse|karaoke|rapper'],
  ['music calm~ romantic~', 'nhạc nhẹ|nhạc acoustic|nhạc không lời|nhạc trịnh|trịnh công sơn|nhạc tình|tình ca|nhạc thư giãn|nhạc chill|nhạc học bài|nhạc jazz|nhạc cổ điển|giao hưởng|dàn nhạc|đàn piano|đàn guitar|đệm hát|dạ cổ hoài lang|đêm nhạc acoustic|múa ba lê|ba lê|kèn', 'jazz|acoustic|classical music|orchestra|symphony|instrumental|ballet|love song|bossa nova|soul|r b|blues|ambient|cello|indie|indie music|flute|study music|unplugged|waltz|mozart|beethoven|ballad|violin|saxophone'],
  ['music nostalgic~ sad~', 'nhạc vàng|nhạc bolero|nhạc xưa|nhạc tiền chiến|nhạc buồn|bài hát cũ|nhạc 8x 9x|nhạc 9x|băng cassette|đĩa than|đĩa nhạc|máy hát|radio cũ', 'vinyl|cassette|oldies|country music|sad song|record player|radio|bolero'],
  ['music history~ inspiring~', 'nhạc đỏ|nhạc cách mạng|hành khúc|hợp ca|hợp xướng|đồng ca', 'choir|anthem|march|marching band'],
  ['musicvideo music~', 'mv ca nhạc|video ca nhạc|làm mv|video lyrics|video lời bài hát|chữ chạy theo nhạc|sóng nhạc|bìa album|album mới|bài hát mới|video karaoke|lời nhạc|sáng tác nhạc|viết nhạc', 'official video|official mv|album cover|new song|new single|new album|audio visualizer|songwriting|playlist|karaoke video|lyric|music production|concert visual'],
  ['music people~ playful~', 'kịch|kịch nói|nhà hát|vở kịch|nhạc kịch|xiếc|ảo thuật|ảo thuật gia|hài kịch|tiểu phẩm|tiểu phẩm hài|văn nghệ|tiết mục văn nghệ|biểu diễn|trình diễn|múa|hậu trường|hát|tập hát|học đàn|học hát|lồng tiếng', 'theater|theatre|musical|circus|magic trick|magician|stand up comedy|performance|drama club|backstage|sing|singing|music lesson|clown|voice over'],
  // stories, classics, films, anime
  ['book culture~ nostalgic~', 'truyện kiều|nguyễn du|chí phèo|nam cao|lão hạc|tắt đèn|vợ nhặt|vợ chồng a phủ|dế mèn phiêu lưu ký|đất rừng phương nam|hồ xuân hương|xuân diệu|hàn mặc tử|xuân quỳnh|tố hữu|huy cận|thơ mới|thơ tình|tây tiến|chiếc thuyền ngoài xa|hai đứa trẻ|thạch lam|nguyễn nhật ánh|mắt biếc|lục vân tiên|văn học việt nam|bình ngô đại cáo|người lái đò sông đà|rừng xà nu|những ngôi sao xa xôi|lặng lẽ sa pa', 'tale of kieu|vietnamese literature|classic literature|haiku|classic novel'],
  ['book story~', 'nhà giả kim|hoàng tử bé|đắc nhân tâm|tóm tắt sách|tóm tắt truyện|sách hay|sách nói|audio truyện|truyện audio|ngôn tình|truyện chữ|trích dẫn|trích dẫn sách|câu nói hay|danh ngôn|ngâm thơ|đọc thơ|làm thơ|viết sách|xuất bản|mọt sách|tản văn|hồi ký|tự truyện|văn học nước ngoài|sách thiếu nhi|sách tranh|nhà xuất bản', 'little prince|the alchemist|book summary|book review|audiobook|quote|shakespeare|memoir|autobiography|book trailer|bookworm|publishing|ebook|magazine|sherlock holmes|short story|book club|spoken word|manhwa|webtoon|zine'],
  ['fantasy story~ culture~', 'tấm cám|thánh gióng|sơn tinh thủy tinh|thạch sanh|lạc long quân âu cơ|con rồng cháu tiên|sự tích|sự tích trầu cau|sự tích bánh chưng bánh dày|cây khế|cây tre trăm đốt|mỵ châu trọng thủy|sự tích hồ gươm|sọ dừa|thằng bờm|trạng quỳnh|chuyện cổ tích|truyện cổ tích|truyện cổ|truyện dân gian|truyện ngụ ngôn|rùa và thỏ|tây du ký|tôn ngộ không|sự tích chú cuội', 'fable|folktale|folklore|aesop|legendary creature|monkey king|parable|tortoise and hare'],
  ['fantasy dreamy~ playful~', 'cô bé lọ lem|bạch tuyết|cô bé quàng khăn đỏ|nàng tiên cá|công chúa và hoàng tử|hoàng tử|lâu đài|kỳ lân|bà tiên|nàng tiên|đũa thần|thần đèn|người đẹp và quái vật|xứ sở thần tiên|rừng phép thuật|phép màu|cây thần|ông bụt', 'cinderella|snow white|little mermaid|mermaid|unicorn|fairy|castle|prince|enchanted|wonderland|alice in wonderland|genie|elf|once upon a time|magic forest'],
  ['fantasy epic~', 'thần thoại hy lạp|thần thoại bắc âu|thần zeus|chiến binh|kiếm hiệp|tiên hiệp|tu tiên|quái vật|quái vật khổng lồ|phượng hoàng|người khổng lồ|tận thế|hậu tận thế|xuyên không|dị giới|thế giới khác|trung cổ|thế giới giả tưởng|giả tưởng', 'greek mythology|norse mythology|mythology|zeus|monster|phoenix|giant|apocalypse|post apocalyptic|zombie apocalypse|sword|hero|villain|harry potter|lord of the rings|marvel|avengers|dungeon|isekai|wuxia|parallel world|kaiju|godzilla'],
  ['story people~', 'phim tài liệu|phim tâm lý|phim tình cảm|phim truyền hình|phim bộ|phim việt|phim điện ảnh|điện ảnh|review phim|tóm tắt phim|đoạn phim ngắn|kịch bản|chiếu phim|rạp phim|rạp chiếu phim|liên hoan phim|vở diễn|cốt truyện|phim câm|phim đen trắng', 'movie|film|cinema|drama|tv series|series|movie review|film review|documentary film|filmmaking|film festival|screenplay|character|plot|scene|director|box office|netflix|sitcom|rom com|silent film|vignette'],
  ['epic energetic~ story~', 'phim hành động|phim siêu anh hùng|phim phiêu lưu|phim bom tấn|giới thiệu phim|cảnh hành động|hành động', 'action movie|action|superhero movie|movie trailer|adventure movie|spy|heist|western|explosion'],
  ['scary mysterious~ story~', 'phim kinh dị|phim ma|xác sống|ma cà rồng|nhà ma|ngôi nhà ma ám|chuyện tâm linh|kể chuyện ma|chuyện rùng rợn|ma sói|sát nhân|kẻ giết người|ác mộng|bóng đêm|nghĩa địa|búp bê ma|ma trơi|lời nguyền', 'horror movie|zombie|vampire|serial killer|nightmare|haunted house|ghost story|werewolf|demon|curse|true crime|witch|urban legend|paranormal|possessed'],
  ['mysterious story~', 'truyện trinh thám|phim trinh thám|thám tử|mất tích|vụ mất tích|kỳ án|án mạng|hồ sơ vụ án|tam giác quỷ bermuda|thuyết âm mưu|giải mã|manh mối|kho báu|mật mã|sự thật chưa kể|thế giới ngầm|điều chưa biết', 'mystery case|cold case|conspiracy|conspiracy theory|bermuda triangle|treasure|clue|murder|murder mystery|unsolved|disappearance|enigma|code breaker|whodunit|investigation'],
  ['story playful~ cute~', 'hoạt hình thiếu nhi|phim hoạt hình|hoạt hình 2d|hoạt hình 3d|nhân vật hoạt hình|vẽ hoạt hình|tom và jerry|truyện tranh việt|linh vật', 'cartoon|animated|2d animation|3d animation|animated short|pixar|disney|pokemon|mascot|character design|comic strip|tom and jerry|hello kitty|cel animation|motion comic|cosplay|doraemon|pikachu|conan|chibi'],
  // games
  ['game playful~ energetic~', 'game mobile|liên quân|free fire|liên minh huyền thoại|tốc chiến|game online|leo rank|chơi game cùng bạn|giải đấu game|máy chơi game|ra mắt game|trailer game|game indie|làm game|lập trình game|review game|game nhập vai|game sinh tồn|game bắn súng|game đua xe', 'video game|mobile game|league of legends|valorant|fortnite|genshin|console|playstation|xbox|nintendo|mario|twitch|gameplay|game trailer|game dev|game design|rpg|fps|speedrun|game review|roguelike|battle royale|gamepad|multiplayer|esports team|pubg|minecraft|roblox'],
  ['game nostalgic~', 'game xưa|điện tử bốn nút|điện tử băng|game tuổi thơ|xếp gạch|rắn săn mồi|trò chơi dân gian|ô ăn quan|bịt mắt bắt dê|trốn tìm|nhảy lò cò|bắn bi|chơi chuyền|nhảy bao bố|đánh đu|trò chơi tuổi thơ|rồng rắn lên mây', 'retro game|tetris|snake game|pixel art|8 bit|arcade game|hide and seek|hopscotch|marbles|pacman|gameboy|folk game|childhood game'],
  ['game mysterious~', 'cờ vua|cờ tướng|cờ vây|cờ tỷ phú|bài tây|mật thất|giải đố|câu hỏi mẹo|ô chữ|trò chơi trí tuệ|đố vui có thưởng|ai là triệu phú|đoán xem|đoán hình', 'escape room|riddle|crossword|brain teaser|rubik cube|card game|board game night|trivia|dungeons and dragons|monopoly|poker|guess the word|iq test|logic puzzle|tabletop|sudoku|rubik'],
  ['game kids~', 'nhà phao|công viên nước|công viên giải trí|vòng quay mặt trời|đu quay|tàu lượn|tàu lượn siêu tốc|cầu trượt|xích đu|gắp thú|máy gắp thú', 'roller coaster|ferris wheel|carousel|water park|amusement park|claw machine|trampoline'],
  // news and social issues
  ['news serious~', 'tin nhanh|tin sáng|tin tối|tin thế giới|tin trong nước|tin thể thao|tin giải trí|bản tin sáng|bản tin tối|bản tin tuần|bản tin nội bộ|tin vắn|chính trị|bầu cử|quốc hội|chính phủ|nghị quyết|chiến sự|xung đột|xung đột thế giới|biểu tình|khủng bố|trưng cầu dân ý|đảng|thủ tướng|chủ tịch nước|phóng sự|tường thuật|nóng nhất hôm nay|sáp nhập tỉnh|giá xăng|giá xăng hôm nay|tin kinh tế|tin tức công nghệ|điểm báo|ngoại giao|liên hợp quốc', 'breaking news|daily news|politics|election|government|president|parliament|protest|terrorism|world news|newsletter|news recap|tech news|sports news|news report|weekly news|diplomacy|united nations|geopolitics|press|this week in|editorial|democracy|conflict|gas price'],
  ['people serious~ explain~', 'bình đẳng giới|bất bình đẳng|phân biệt đối xử|phân biệt chủng tộc|quyền trẻ em|quyền phụ nữ|nữ quyền|giàu nghèo|khoảng cách giàu nghèo|nghèo đói|vấn đề xã hội|bạo lực|bạo hành|quấy rối|quấy rối tình dục|người đồng tính|già hóa dân số|tệ nạn|tệ nạn xã hội|mua bán người|buôn người|tham nhũng|định kiến|áp lực đồng trang lứa|body shaming|miệt thị ngoại hình|chuẩn mực cái đẹp|văn hóa ứng xử|bạo lực ngôn từ', 'gender equality|equality|inequality|racism|feminism|poverty|harassment|discrimination|social issue|pride|human trafficking|corruption|diversity|inclusion|violence|stereotype|body positivity|aging population|women rights|child labor|lgbt'],
  ['work serious~ howto~', 'nội quy|quy định|quy tắc|tiêu chuẩn|đồ bảo hộ|bảo hộ lao động|tai nạn lao động|an toàn hóa chất|quy trình an toàn|cảnh báo nguy hiểm', 'workplace safety|safety training|rule|guideline|standard|protocol|safety video|sop|hazard'],
  // people and everyday life
  ['people cozy~', 'một ngày bình thường|một ngày của tôi|một ngày làm việc|cuộc sống thường ngày|đời thường|sống một mình|hàng xóm|tình làng nghĩa xóm|hội bạn thân|tri kỷ|bạn cũ|tình bạn đẹp|chị em bạn dì|cà phê cuối tuần|cuối tuần|buổi sáng|chào buổi sáng|chúc ngủ ngon|chào ngày mới|buổi tối|chăm sóc nhau|sống chậm', 'day in the life|daily life|daily routine|morning routine|night routine|lifestyle|neighbor|best friend|good morning|good night|weekend|living alone|routine|slow living|slice of life|everyday life|coffee date'],
  ['people inspiring~', 'nghị lực|nghị lực sống|tấm gương|tấm gương vượt khó|hành trình của tôi|câu chuyện của tôi|câu chuyện cuộc đời|bài học cuộc sống|triết lý sống|giá trị sống|người truyền cảm hứng|phụ nữ hiện đại|đàn ông|tuổi trẻ|người trẻ|giới trẻ|thế hệ trẻ|thanh niên|thiếu niên|người việt|cụ già|bà cụ|ông cụ|gương mặt|gen z', 'my story|my journey|life lesson|role model|youth|young people|teenager|teen|woman|women|old man|old woman|millennial|turning point|resilience|true story|face|self portrait|profile'],
  ['people nostalgic~ sad~', 'người xa quê|người con xa xứ|người bán hàng rong|bà bán vé số|xóm trọ|xóm trọ nghèo|đời công nhân|phận đời|mưu sinh|những phận người|nhớ quê|nỗi nhớ|tuổi già', 'nostalgic portrait|old age|hard life|making a living|far from home|street vendor'],
  ['nostalgic memory~', 'làng quê|miền quê|thôn quê|đồng quê|đường làng|cây đa giếng nước|giếng làng|lũy tre|bếp củi|bếp rơm|mái tranh|xóm nhỏ|con đò|ảnh cũ|album ảnh cũ|phục chế ảnh cũ|thư tay|bưu thiếp|tem thư|xe đạp cũ|ti vi đen trắng|máy đánh chữ|thời ông bà|ngày ấy bây giờ|xưa và nay|tuổi thơ dữ dội|thế hệ 8x|thế hệ 9x|đồ cổ|đồ cũ', 'countryside|village|old photo|photo restoration|postcard|then and now|throwback|antique|polaroid|film camera|typewriter|good old days|y2k|1990s|1980s|70s|60s|letter|stamp|flea market|time capsule|old school|8x|9x'],
  ['beauty calm~', 'dưỡng da|chống nắng|kem chống nắng|mặt nạ|mặt nạ dưỡng da|trị mụn|mụn|da dầu|da khô|tẩy trang|sữa rửa mặt|sữa tắm|chống lão hóa|nếp nhăn|quy trình dưỡng da|dưỡng tóc|rụng tóc|dưỡng thể|mùi hương|tinh dầu|mỹ phẩm thiên nhiên', 'sunscreen|face mask|acne|moisturizer|anti aging|shampoo|natural cosmetics|fragrance|scent|essential oil|body care|beauty routine|skin|lotion|hair care|serum'],
  ['beauty bold~', 'phối đồ|mặc đẹp|phong cách thời trang|sàn diễn|sàn diễn thời trang|trình diễn thời trang|tuần lễ thời trang|thời trang đường phố|thời trang công sở|thời trang bền vững|thời trang nam|thời trang nữ|quần jean|áo khoác|áo sơ mi|đầm dạ hội|đồ thể thao|mũ nón|khăn choàng|nước hoa nam|nước hoa nữ|bảng màu trang điểm|son đỏ|màu son', 'outfit|ootd|streetwear|fashion show|fashion week|catwalk|lookbook|denim|jacket|suit|handbag|style guide|t shirt|accessory|eyeshadow|nail art|hairstyle|vogue|glow up|haute couture|swimwear|lingerie|vest'],
  // feelings and tone, casual ones too
  ['calm cozy~', 'nhẹ nhàng thôi|nhẹ nhàng tình cảm|êm êm|êm ái|nhè nhẹ|dịu nhẹ|thong thả|an yên|an nhiên|bình thản|thảnh thơi|không vội|tĩnh tâm|xả stress|thanh thản|chậm chậm|nhẹ tênh', 'laid back|easy going|tranquil|mellow|unhurried|comforting|low key|breathe|tender'],
  ['playful', 'đỡ chán|cho đỡ chán|buồn cười|tấu hài|hài hài|vui vui|lầy lội|lầy|bựa|mặn mòi|xàm xí|nhây|cà khịa|cười xỉu|cười bể bụng|vui tính|tếu táo|nhắng nhít|bất ngờ thú vị|thú vị|vui là chính|không nhàm chán|chế ảnh|tưng tửng|quậy', 'quirky|goofy|witty|cheeky|joke|parody|prank|lol|hilarious|comic relief|not boring|satire|sarcastic|lighthearted|entertaining|interesting|happy|joyful|cheerful|troll'],
  ['cute playful~', 'cute xỉu|cưng xỉu|cưng|cưng quá|yêu quá|xinh xẻo|nhỏ xinh|bé xinh|bánh bèo dễ thương|đáng yêu xỉu|tròn tròn|mũm mĩm|bụ bẫm|kẹo ngọt|hồng hồng|màu pastel|màu kẹo ngọt|nữ tính', 'cutesy|pastel|lovely|chubby|tiny|girly|candy color|soft pastel|bubbly|pink'],
  ['bold energetic~', 'chất lừ|chất chơi|cực chất|đỉnh của chóp|cháy phố|ngầu lòi|độc lạ|độc đáo|khác biệt|không đụng hàng|lạ mắt|gây ấn tượng|cool ngầu|táo bạo|nổi loạn|bá đạo|đã mắt|mãn nhãn|sáng tạo', 'badass|swag|dope|rebellious|daring|fierce|unique|one of a kind|attention grabbing|eye catching|high contrast|awesome|stunning|creative|unconventional|grunge|brutalist|maximalist|savage|slay'],
  ['luxury minimal~', 'sang xịn mịn|đắt tiền|nhìn cho sang|nhìn đắt tiền|quý tộc|thượng lưu|thanh lịch|lịch lãm|trang nhã|hạng sang|chuẩn sang|cao sang|quý cô|quý ông|thời thượng|ánh vàng|vàng đen', 'classy|chic|high class|expensive|glamorous|glamour|exclusive|quiet luxury|old money|sleek|opulent|black and gold|gold foil|high fashion|gentleman|vip'],
  ['minimal', 'tối giản thôi|ít chữ|nhiều khoảng trắng|nền trắng|nền trơn|không rườm rà|không màu mè|không cầu kỳ|đừng rườm rà|đơn sắc|một màu|thoáng|thoáng đãng|tinh khôi|ngắn gọn|súc tích|gọn nhẹ|dễ nhìn|đỡ rối', 'clean look|white space|white background|plain background|less is more|uncluttered|monochrome|flat design|simple shape|neat|one color|swiss style|scandinavian'],
  ['energetic', 'sôi nổi|hừng hực|máu lửa|bốc lửa|cháy hết mình|nhiệt huyết|phấn khích|hào hứng|tưng bừng|náo nhiệt|rộn ràng|rộn rã|nhộn nhịp|giật giật|nhịp nhanh|chuyển cảnh nhanh|bắt trend|đầy sức sống|phấn chấn|quyết liệt|tốc độ', 'fast paced|fast cut|quick cut|exciting|thrilling|pumped|vivid motion|powerful|adrenaline|party vibe|youthful|glitch|speed|rhythm|high tempo|vigorous|kinetic|bouncy'],
  ['sad calm~', 'man mác buồn|buồn man mác|buồn bã|buồn nhẹ|hơi buồn|nỗi buồn|đượm buồn|đau lòng|đau khổ|nghẹn ngào|tiếc nuối|hối tiếc|trống rỗng|lạc lõng|bơ vơ|day dứt|u buồn|ảm đạm|tuyệt vọng|thất vọng|mệt mỏi rã rời|muốn khóc|lấy nước mắt|nặng lòng|suy tư|trầm lắng|trầm buồn|lắng lại', 'sadness|tearjerker|gloomy|sorrow|regret|heartache|despair|crying|tear|somber|wistful|hopeless|alone|mourning|melancholic|disappointed|miss you'],
  ['inspiring', 'tích cực|năng lượng tích cực|lạc quan|tin vào bản thân|không bỏ cuộc|đừng bỏ cuộc|cố lên|tiến lên|vươn lên|theo đuổi đam mê|đam mê|khát vọng|niềm tin|tự hào|dám nghĩ dám làm|bứt phá|vượt qua giới hạn|vượt qua chính mình|chạm đến trái tim|ấm lòng|đầy cảm hứng|sống có ý nghĩa|hạnh phúc|thắp lửa|tạo động lực', 'never give up|keep going|positive|positivity|optimistic|passion|believe in yourself|proud|courage|perseverance|empowering|empowerment|dream big|heartwarming|aspiration|gratitude|happiness|determination|motivate|be yourself'],
  ['serious', 'trang nghiêm|đứng đắn|chính thống|đáng tin cậy|rõ ràng|dễ hiểu|mạch lạc|nghiêm trang|trịnh trọng|chuẩn mực|chính thức|bài bản|chuyên môn|không đùa', 'official|authoritative|expert|reliable|trusted|solemn|respectful|corporate style|factual|sober|informative|polite|journalistic'],
  ['scary mysterious~', 'rợn tóc gáy|lạnh sống lưng|nổi da gà|ghê ghê|sởn gai ốc|hãi hùng|u ám|đen tối|tăm tối|kỳ dị|quái dị', 'chilling|goosebumps|sinister|gore|dark mood|disturbing|uncanny|frightening|gothic|macabre|ominous|blood splatter|weirdcore|unsettling'],
  ['epic inspiring~', 'hào hùng|hùng tráng|oai hùng|choáng ngợp|kỳ vĩ|tráng lệ|nguy nga|đồ sộ|vĩ đại|như phim|như phim điện ảnh|chất điện ảnh|như phim hollywood|quy mô lớn|mở màn hoành tráng|kịch tính|gay cấn|cao trào', 'movie like|dramatic|hollywood|monumental|glorious|triumphant|massive|spectacular|breathtaking|larger than life|cinematic look|grandiose|legendary|slow motion'],
  ['dreamy calm~', 'lung linh|lấp lánh|long lanh|ảo diệu|huyền diệu|như mơ|như trong mơ|như cổ tích|bồng bềnh|lơ lửng|phiêu du|siêu thực|trừu tượng|sương khói|mờ ảo|trong veo|mộng mị', 'sparkle|glitter|floating|fairy light|fantasy world|otherworldly|hazy|bokeh|glow|dreamlike|vaporwave|psychedelic|trippy|pastel sky|soft focus|iridescent|dreamcore|cloudy sky'],
  ['cozy', 'ấm lòng người|như ở nhà|thân thương|thân mật|thân thiện|chân thành|chân thật|tự nhiên|giản dị|bình dị|dân dã|tình cảm|ấm êm', 'friendly|heartfelt|sincere|rustic|authentic|down to earth|intimate|humble|hygge|candlelight|warm tone|cottagecore|snug'],
  ['futuristic bold~', 'tương lai xa|công nghệ cao|kiểu tương lai|phát sáng|dạ quang|đèn led|ánh neon|kiểu hacker|giao diện tương lai|robot tương lai|thành phố tương lai|kiểu khoa học viễn tưởng|chất công nghệ', 'neon light|synthwave|hud|holographic|laser|led|chrome|cyber|space age|glowing|techy|sci fi interface|innovation|innovative|next gen|glassmorphism|digital art|wireframe'],
  // how it should look
  ['bold minimal~', 'chữ to|chữ lớn|chữ to rõ|chữ nổi bật|chữ chạy|chữ động|chữ đậm|chỉ có chữ|toàn chữ|chữ nhảy|kiểu chữ|phông chữ|chữ nghệ thuật|chữ theo giọng nói', 'big text|bold text|large text|kinetic typography|typography|text only|text animation|animated text|font|lettering|moving text|word by word|caption|subtitle'],
  ['nostalgic minimal~', 'đen trắng|trắng đen|màu phim|màu phim cũ|phim nhựa|phim cũ|hạt phim|màu cũ|ngả vàng|màu nâu trầm|giấy cũ|ố vàng|kiểu cũ|phong cách retro|băng video cũ|nhiễu băng', 'black and white|film grain|sepia|vhs|super 8|old film|old paper|aged paper|faded|16mm|grainy|analog|halftone|risograph|newsprint'],
  ['handmade cute~', 'vẽ màu nước|kiểu màu nước|vẽ bằng tay|nét vẽ tay|vẽ bút chì|nét chì|bút sáp|sáp màu|kiểu trẻ con vẽ|như trẻ con vẽ|vẽ phấn|bảng đen|bảng đen phấn trắng|viết tay|chữ viết tay|tranh vẽ|hình vẽ|vẽ nguệch ngoạc|kiểu đất sét|cắt giấy nổi|như đồ chơi|vẽ trên bảng|vẽ trên giấy|đồ len', 'crayon|chalk|chalkboard|doodle|pencil|pencil drawing|handwritten|gouache|hand painted|scribble|sketchy|line art|paper texture|colored pencil|childlike drawing|brush stroke|ink drawing|whiteboard|cutout|puppet animation|miniature|diorama'],
  ['mysterious~ serious~', 'nền tối|tông tối|màu tối|màu trầm|tông trầm|nền đen|ánh sáng yếu|bóng tối|ánh đèn mờ', 'dark mode|dark background|black background|low light|shadow|silhouette|dimly lit|dark tone|chiaroscuro|spotlight|moody lighting'],
  ['playful~ calm~ minimal~', 'sáng sủa|tươi sáng|tông sáng|màu sáng|trong sáng|tươi tắn|tươi mát|mát mẻ|màu tươi|nhiều nắng', 'bright|light background|fresh|airy|sunny|crisp|bright color|sunlit|refreshing'],
  ['bold playful~', 'nhiều màu|nhiều màu sắc|sặc sỡ|màu mè|màu nổi|màu neon|đủ màu|bảy sắc cầu vồng|loang màu|màu chuyển|màu đỏ|màu vàng|màu cam|hình khối|dán nhãn|cắt dán tạp chí', 'multicolor|rainbow color|saturated|color block|pop art|memphis|gradient|geometric|red|yellow|duotone|graphic|poster|poster style|sticker style|neon color|vivid|comic style|geometric shape'],
  ['calm~ nature~ minimal~', 'màu xanh lá|màu xanh dương|màu xanh|tông đất|màu be|màu kem|màu trung tính|màu nhạt|màu lạnh|xanh mát|tông xanh', 'green|blue|beige|earth tone|neutral color|earthy|muted color|cream color|organic shape|cool tone|sage green'],
  ['futuristic product~', 'hình 3d|mô hình 3d|quay 360|xoay sản phẩm|đồ họa 3d|dựng 3d|mặt cắt|tách lớp|trong suốt', '3d render|3d model|cgi|exploded view|isometric|low poly|3d product|turntable|glass effect|cross section|360 view|voxel|render|3d'],
  ['people talk~', 'người thật việc thật|quay bằng điện thoại|quay người thật|cảnh quay thật|ảnh thật|dùng ảnh chụp|ghép ảnh|video từ ảnh|đứng trước máy quay|quay cảnh thật', 'real people|real footage|live action|handheld|selfie|photo real|photo montage|photorealistic|behind the scenes|street interview|raw footage|on camera'],
  // what the video is for
  ['explain', 'giới thiệu khái niệm|định nghĩa|nghĩa là gì|ý nghĩa của|có nghĩa là gì|bao nhiêu|điều gì xảy ra nếu|chuyện gì xảy ra nếu|nguyên nhân|hậu quả|lợi ích|tác hại|tác dụng|công dụng|ưu nhược điểm|sai lầm|sai lầm thường gặp|lầm tưởng|hiểu lầm|có thể bạn chưa biết|bạn có biết|hiểu trong 1 phút|giải thích đơn giản|giải thích dễ hiểu|nguồn gốc|bản chất|phân biệt|tổng quan|sơ đồ|hỏi đáp|câu hỏi thường gặp|đặc điểm|cấu tạo|quá trình hình thành|vai trò', 'what if|meaning|definition|explained|how does it work|reason|cause and effect|cause|effect|benefit|myths and facts|overview|diagram|faq|question|q a|origin|difference between|pros and cons|mistake|common mistake|introduction to|101|in 60 seconds|learn|understand|beginner|crash course|how it is made|breakdown|insight'],
  ['serious explain~', 'dấu hiệu|dấu hiệu nhận biết|cách nhận biết|nhận biết|phòng tránh|phòng ngừa|cách phòng tránh|lưu ý|những điều cần biết|cần biết|nguy cơ|nguy hiểm|cẩn thận|cảnh giác|nâng cao nhận thức|truyền thông cộng đồng', 'warning sign|prevention|prevent|danger|risk|beware|alert|public service announcement|psa|need to know|caution|raise awareness|red flag'],
  ['howto', 'bí kíp|kinh nghiệm|chia sẻ kinh nghiệm|mách nhỏ|chỉ cách|bày cách|học cách|cách sử dụng|hướng dẫn sử dụng|cách lắp ráp|lắp ráp|cách sửa|cách chọn|chuẩn bị gì|chuẩn bị|danh sách việc cần làm|3 bước|5 bước|trong 5 phút|mẹo hay|mẹo nhà bếp|cho người mới bắt đầu|người mới bắt đầu|cẩm nang|sổ tay hướng dẫn|làm sao để|làm thế nào để|cách để', 'tip|trick|hack|life hack|how do i|manual|checklist|instruction|setup|assembly|getting started|step|for beginners|instructional|walk through|demo|demonstration|do it yourself|easy way|beginner guide|masterclass'],
  ['data explain~', 'so sánh giá|so sánh sản phẩm|so sánh hai|khác nhau|khác nhau thế nào|giống và khác|bảng xếp hạng|top 5|top 3|nên mua gì|nên chọn cái nào|trước và sau|trước sau|danh sách|số 1|kỷ lục|nhiều nhất thế giới|lớn nhất thế giới', 'compare|versus|vs|before and after|list|leaderboard|tier list|world record|biggest|rank|which is better|listicle'],
  ['short bold~', 'mở bài|mở đầu|mở đầu video|đoạn mở đầu|câu mở đầu|3 giây đầu|giật tít|lên xu hướng|thịnh hành|clip viral|gây tò mò|kết thúc video|đoạn kết|màn hình kết|clip 15 giây|clip 30 giây|video ngắn|video dọc|story instagram', 'opener|opening scene|title card|title sequence|outro|end screen|bumper|channel intro|youtube intro|trending|clickbait|vertical video|short form|teaser clip|tiktok trend|youtube short|instagram story|instagram reel|stinger|transition|lower third'],
  ['event bold~ inspiring~', 'kêu gọi|kêu gọi hành động|lời kêu gọi|chiến dịch|chiến dịch truyền thông|hưởng ứng|cùng tham gia|hãy tham gia|đăng ký ngay|tham gia ngay', 'call to action|campaign|take action|petition|sign up now|movement|join now|pledge|rally'],
  ['memory cozy~', 'thư cảm ơn|cảm ơn mọi người|cảm ơn bạn|xin lỗi|lời xin lỗi|lời chúc|gửi lời chúc|tạm biệt|nhìn lại một năm|nhìn lại năm cũ|một năm nhìn lại|khoảnh khắc|khoảnh khắc đáng nhớ|lưu giữ kỷ niệm|hành trình 10 năm|chặng đường đã qua|cột mốc|ghép ảnh kỷ niệm', 'thank you video|appreciation|thanks|goodbye|year in review|look back|throwback video|moment|milestone|apology|sorry|wish|greeting|greeting card|highlight|highlight reel|photo slideshow|keepsake|10 year anniversary|surprise video|good luck|congratulations|scrapbook video'],
  ['data work~ memory~', 'tổng kết quý|tổng kết tháng|tổng kết dự án|tổng kết hoạt động|tổng kết sự kiện|tổng kết công ty|thành tích|thành tựu|tổng kết năm học', 'annual recap|project recap|monthly recap|achievement|year end review|quarterly review|results'],
  ['brand people~', 'câu chuyện thương hiệu|chúng tôi là ai|về chúng tôi|giới thiệu cửa hàng|giới thiệu shop|giới thiệu dịch vụ|dịch vụ|giới thiệu kênh|quảng bá thương hiệu|xây dựng thương hiệu|hình ảnh thương hiệu', 'brand story|brand film|who we are|our service|service|our team|company introduction|brand video|business intro|local business|promotional video|showcase|brand awareness|storefront|our mission'],
  ['talk people~', 'khách hàng đánh giá|đánh giá sản phẩm|review sản phẩm|review chân thật|review có tâm|phản hồi|phản hồi học viên|ý kiến khách hàng|lời khen của khách|phỏng vấn đường phố|phỏng vấn nhân vật|người nói trước camera|thuyết minh|lồng tiếng thuyết minh|bình luận|tranh luận|bàn luận|đối thoại|diễn thuyết|bài phát biểu|phát biểu|góc nhìn|quan điểm|radio tâm sự|tâm sự đêm khuya|tập podcast', 'customer review|product review|honest review|feedback|customer story|speech|ted talk|conversation|discussion|opinion|audiogram|podcast clip|commentary|reaction|reaction video|monologue|panel|fireside chat|narration|voiceover|ask me anything'],
  ['story', 'truyện ngắn kể lại|chuyện có thật|chuyện thật|chuyện đời|chuyện đời tôi|kể bằng hình|kể chuyện bằng tranh|chuyện vui|chuyện cười|truyện cười|ngày xửa ngày xưa|chuyện hài|hồi kết|phần 1|phần 2|tập 1|lời kể|người kể chuyện', 'storyboard|storyteller|storybook|visual story|episode|chapter|based on a true story|narrator|plot twist|sequel|anecdote|animated story|mini series'],
];

// Read as one unit: the words inside mean something else on their own ("thanh toán" is not maths).
const whole = [
  ['bold~', 'đẹp mắt|hút mắt|vui mắt'], ['beauty brand~', 'mắt kính'], ['luxury', 'nhìn sang|trông sang|quán sang|sang xịn'],
  ['event~ news~', 'công bố|tuyên bố'], ['data~', 'phân bố'], ['money app~', 'thanh toán'], ['work~ data~', 'tính toán'],
  ['school', 'đồ án|đồ án tốt nghiệp|khóa học tiếng anh|khóa học online|môi trường học tập|bài kiểm tra|kiểm tra 15 phút'], ['food howto', 'khóa học làm bánh|khóa học nấu ăn'],
  ['work', 'công ty truyền thông|truyền thông nội bộ|môi trường làm việc|công trường|đồng phục công ty'], ['work home~', 'sửa chữa'],
  ['food', 'đồ ăn vặt|bán đồ ăn|đồ ăn nhanh|đồ ăn ngon'], ['howto', 'cách nấu|cách dùng|cách pha|cách chăm sóc'], ['energetic~ science~', 'năng lượng'], ['energetic', 'đầy năng lượng', 'good energy|full of energy'],
  ['work people~', 'nhân viên bảo vệ|chú bảo vệ'], ['ad', 'nhận quà'], ['health calm~', 'bị mất ngủ'], ['sad~', 'bị mất'],
  ['minimal futuristic~', 'hiện đại', 'modern'], ['health~ mysterious~ serious~', 'căng thẳng'], ['mysterious~ romantic~', 'tim đập'],
  ['mysterious energetic~', 'tim đập nhanh|thót tim|nghẹt thở|đứng tim'], ['beauty product~', 'túi da|giày da|ví da|đồ da'], ['home', 'ghế da|sofa da'], ['beauty health~', 'da mặt|chăm sóc da'],
  ['city', 'quảng trường'], ['mysterious~', 'hiện trường|mơ hồ'], ['story~', 'trường quay'], ['memory sad calm~', 'lễ tang|đám tang|lễ viếng|lễ truy điệu'],
  ['news serious', 'đám cháy|vụ cháy'], ['inspiring', 'tự tin', 'confidence|confident'], ['travel~ story~', 'hành trình'], ['travel~', 'khám phá'],
  ['sport', 'bài khởi động'], ['launch work', 'khởi động dự án|khởi động chiến dịch'], ['serious~ luxury~', 'lịch sự|trang phục lịch sự'],
  ['talk~', 'diễn đàn'], ['people~', 'đàn anh|đàn chị|tranh giành'], ['history~', 'lá cờ'], ['game', 'chơi cờ|cờ vua|cờ tướng'], ['work vehicle~', 'ship|ship hàng|giao hàng'],
  ['beauty product', '', 'wristwatch|luxury watch'], ['ad bold energetic~', 'bão sale|bão giảm giá'], ['romantic playful~', 'bị ế|ế chồng|ế vợ'], ['ad~ sad~', 'quán ế|hàng ế|ế khách'],
  ['calm~ minimal~', 'hài hòa'], ['playful~', 'hứng thú'], ['culture', 'tập quán'], ['kids', 'trẻ thơ'], ['ad~', 'tranh thủ'], ['romantic~', 'yêu'],
  ['festive luxury~', 'dạ hội'], ['people music', 'ngôi sao ca nhạc'], ['people sport', 'ngôi sao bóng đá'], ['nature calm~ dreamy~', 'mặt trời mọc|mặt trời lặn'],
  ['music', '', 'love song|theme song|new song|my song|song lyrics'], ['science', '', 'outer space|in space|space documentary|space station|solar system'], ['science~', 'ngôi sao', 'star|space'], ['vehicle travel~', '', 'train ride|train trip'],
  ['nostalgic', '', 'old photo|old days|old town'], ['festive romantic', '', 'engagement party'], ['tech', '', 'cell phone'], ['sad~ people~', 'đau đầu vì'],
  ['health howto~', 'uống nước|uống đủ nước'], ['news nostalgic~', 'báo giấy|tờ báo|báo xưa'], ['nature travel~ epic~', 'flycam', 'drone shot|drone footage|aerial view'],
  ['family festive~', 'họp mặt|đại gia đình'], ['people talk~ inspiring~', 'giới thiệu bản thân', 'introduce myself|about me'], ['music energetic~', 'salsa|bachata|lớp nhảy|vũ công|điệu nhảy|dance studio|dance class', 'salsa|bachata|dance studio|dance class|dancer'],
];
// Everyday phrases once the accents are gone ("co the" is "có thể", "ban do" is "bán đồ"), so these terms answer only with them.
const needAccents = new Set('cơ thể|nền tối|bản đồ|đồ ăn|truyền thống|sữa chua|khoa học|nhân quả|ngày giỗ|tự tử|măng đen|đen tối|bắn bi|lời thề|tình thân|đã mắt|la bàn|cơ khí|chữ động|làm nến|tẩy trang|bí mật|bị mất'.split('|'));

export const plain = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
const lexicon = () => {
  const exact = new Map(), bare = new Map();
  const put = (map, key, ids) => map.set(key, [...(map.get(key) ?? []), ...ids]);
  const labels = Object.values(intents).flatMap(ids => Object.entries(ids).map(([id, label]) => [id, label, plain(english[id])]));
  for (const [ids, vi, en] of [...labels, ...words, ...whole]) {
    const list = ids.split(' ').map(id => ({ id: id.replace('~', ''), implied: id.endsWith('~') }));
    for (const term of vi.split('|').filter(Boolean)) {
      put(exact, plain(term), list);
      // Without accents one syllable is a coin toss ("ma" is also "mà" and "má"), so only longer terms answer.
      if (fold(term).includes(' ') && !needAccents.has(plain(term))) put(bare, fold(term), list);
    }
    for (const term of (en ?? '').split('|').filter(Boolean)) { put(exact, term, list); put(bare, term, list); }
  }
  return { exact, bare };
};
const known = lexicon(), LONGEST = 6, closed = new Set(whole.flatMap(([, vi, en = '']) => [...vi.split('|').flatMap(t => [plain(t), fold(t)]), ...en.split('|')]));
const filler = new Set('video clip phim tôi mình em anh chị bạn muốn cần một cho làm như theo với và của là có được trong khi này những các để từ đến trên về ở ra vào nhé ạ nha kiểu cái con chiếc bộ sao thì mà hay rất hơi quá thật nào gì phong cách the a an and of for to in on with my our about make video style want i it is'.split(' ').flatMap(w => [w, fold(w)]));
// What follows "cho" or "của" is usually who watches or who sends, not what is shown ("lãi suất vay cho vợ chồng trẻ").
const audience = /^(?:cho|gửi|của|for|from)$/;
// Words that may stand between a refusal and what it refuses ("không muốn video buồn").
const carry = new Set('cần phải muốn làm có mà được hề mang quá nên thích video clip phim kiểu bị nhìn trông too want a any the'.split(' ').flatMap(w => [w, fold(w)]));
const negative = /^(?:không|đừng|tránh|bớt|chẳng|chả|ko|khong|no|not|without)$/;
/** Is the word at `i` a refusal? "cách tránh lừa đảo" is about the scam, and a bare "dung" is mostly "dùng" or "nội dung". */
function refuses(tokens, i) {
  if (tokens[i] === 'dung') return /^(?:qua|co|bi|nen|lam)$/.test(tokens[i + 1] ?? '');
  if (tokens[i] === 'tránh') return !/^(?:cách|sao|mẹo|để|phòng|giúp|biết)$/.test(tokens[i - 1] ?? '');
  return negative.test(tokens[i] ?? '');
}

/** Words of an idea → the ids they mean. The longest term wins, so "nhà hàng" is food and never also "nhà". */
export function readIdea(query) {
  const accented = plain(query) !== fold(query), tokens = String(query ?? '').replace(/n['’]t\b/gi, ' not').split(/[,.;!?\n]+/).map(plain).filter(Boolean).join(' | ').split(' ').filter(Boolean), map = accented ? known.exact : known.bare;
  // "phong cách" (a look) is not "cách" (a how-to).
  for (let i = tokens.length - 1; i > 0; i--) if (fold(tokens[i - 1] + ' ' + tokens[i]) === 'phong cach') tokens.splice(i - 1, 2);
  const wanted = new Map(), avoided = new Set(), refusedTerms = new Set(), unknown = [];
  let viewer = false, read = 0, refusedLast = false;
  for (let at = 0; at < tokens.length;) {
    let size = Math.min(LONGEST, tokens.length - at), found;
    for (; size > 0 && !(found = map.get(tokens.slice(at, at + size).join(' '))); size--);
    // "ai" is "who" in Vietnamese
    if (size === 1 && tokens[at] === 'ai' && !/\bAI\b/.test(query) && (accented || /^(?:cung|do|muon|biet|thich|la|nay|dang|chua|xem|can)$/.test(tokens[at + 1] ?? '') || /^(?:moi|bat)$/.test(tokens[at - 1] ?? ''))) found = undefined;
    if (!found && tokens[at].length > 3 && tokens[at].endsWith('s') && (found = map.get(tokens[at].slice(0, -1)))) size = 1;
    if (!found) { if (audience.test(tokens[at]) && wanted.size) viewer = true; if (tokens[at] !== '|' && !filler.has(tokens[at]) && !negative.test(tokens[at])) unknown.push(tokens[at]); at++; continue; }
    // A long phrase keeps the subjects named inside it: "tin tức công nghệ" is news and also tech.
    const inside = [];
    if (size > 2 && !closed.has(tokens.slice(at, at + size).join(' '))) for (let len = 2; len < size; len++) for (let i = at; i + len <= at + size; i++) inside.push(...(map.get(tokens.slice(i, i + len).join(' ')) ?? []).filter(x => !x.implied && facetOf[x.id] === 'topics'));
    let no = at - 1; // a word already read as part of a term refuses nothing
    while (no >= read && at - no < 5 && carry.has(tokens[no])) no--;
    // "không rùng rợn hay buồn" refuses both.
    const listed = refusedLast && no === read && /^(?:hay|hoặc|hoac|or|nor)$/.test(tokens[no]);
    const refused = listed || (no >= read && refuses(tokens, no));
    refusedLast = refused;
    const term = tokens.slice(at, at + size).join(' ');
    for (const { id, implied } of [...found, ...inside]) {
      if (refused) { refusedTerms.add(term); if (!implied) avoided.add(id); continue; }
      const old = wanted.get(id);
      if (!old || (old.implied && !implied)) wanted.set(id, { id, implied, term, ...(viewer && facetOf[id] === 'topics' ? { viewer } : {}) });
    }
    read = at += size;
  }
  for (const id of avoided) wanted.delete(id);
  return { wanted: [...wanted.values()], avoided: [...avoided], refused: [...refusedTerms], unknown };
}
