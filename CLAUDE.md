# Phiêu lưu ký: Nhật Bản

Game nhập vai pixel cho bé học tiếng Nhật TỪ SỐ 0: bảng chữ cái trước, rồi từ đơn giản. Tách từ bản tiếng Anh ngày 2026-12-22 (chung bộ máy, truyện Hồi 1–3 và hình). Chữ và từ là "phép thuật" của cuộc phiêu lưu; bé không được cảm thấy đang làm bài tập.
Bố (chủ sản phẩm) chỉ có ~30 phút/ngày và không muốn đọc nhiều. Bố biết lập trình nhưng chỉ muốn làm chủ sản phẩm.

## Cách làm việc (một agent làm tất cả)
- Chỉ MỘT agent (Claude Code), MỘT thư mục, MỘT bản game. Không tạo thêm "vai", không tạo thư mục game song song.
- Agent tự quyết thiết kế, cốt truyện, tên gọi, số liệu. Bố chỉ trả lời: "Bé thấy vui không?" và "Hình có đồng bộ không?".
- Mỗi ngày làm MỘT việc trong `BACKLOG.md`, rồi DỪNG và báo cáo bằng tiếng Việt đơn giản, **tối đa 8 dòng**, kèm 1 ảnh chụp hoặc 1 lệnh để chạy thử. Không viết file báo cáo dài.
- Tài liệu chỉ có 3 file: `CLAUDE.md` (luật), `BACKLOG.md` (việc tiếp theo), `DECISIONS.md` (mỗi quyết định 1 dòng). Ngoại lệ: `story/act-1.json` (truyện), `ART-LIST.md` (danh sách hình cần vẽ) và `ART-CONTRACT.md` (hợp đồng kỹ thuật với AI vẽ hình).
- Không tạo "bản nháp" hay file trùng tên ("xxx 2"). Sửa file đã có.
- Việc nào cần Bố đọc dài thì phải rút gọn thành tối đa 10 dòng trước khi đưa cho Bố.

## Cách làm hình (đổi 2026-12-15)
Hình do Codex (OpenAI) vẽ, agent này gọi trực tiếp; agent KHÔNG tự vẽ pixel art. Thứ tự: hệ thống và truyện trước, hình sau.
1. Từ truyện, agent rút ra `ART-LIST.md`: mỗi hình một dòng (tên file, kích thước, mô tả). Làm theo lô nhỏ.
2. Phong cách đã chốt (Bố duyệt 2026-12-15) theo 3 hình mẫu: `assets/characters/hero/overworld/hero.png`, `assets/monsters/battle/slime-water.png`, `assets/tilesets/grass.png`; bảng màu `assets/palette.json`. Mọi hình sau dùng hình mẫu làm tham chiếu, không đổi phong cách.
3. Lệnh gọi: `codex exec -m gpt-5.6-terra -c model_reasoning_effort=medium --sandbox workspace-write -C "$PWD" '$imagegen <yêu cầu>' < /dev/null` (chạy nền). Yêu cầu nó chỉ dùng công cụ vẽ có sẵn, lưu vào `assets/incoming/`, giữ ảnh gốc `*-original.png`, không commit.
4. Agent kiểm kích thước, nền trong suốt, số màu, độ khớp khung; đưa Bố xem hình; Bố nói "được" mới chuyển vào đúng thư mục và ghi `CREDITS.md`.
5. Dự phòng: Bố vẽ trong khung chat ChatGPT và tải hình vào `assets/incoming/`.
6. Trong lúc chờ hình, dùng hình tạm; code đọc hình qua tên file trong dữ liệu.
7. Không dùng nhân vật/tên/hình của franchise có sẵn.

## Thông số hình (đã chốt; đưa nguyên cho AI vẽ hình)
**Phong cách: HD-2D-inspired pixel art (Bố chọn 2026-12-12).** Chi tiết đầy đủ (camera, ánh sáng, paper doll, bản đồ, UI, đặt tên) nằm trong `ART-CONTRACT.md`; khi hai nơi khác nhau thì `ART-CONTRACT.md` đúng.
- Định dạng PNG, nền trong suốt, không viền mờ, không khử răng cưa. Một bảng màu chung (tối đa 64 màu), cùng nét vẽ, cùng hướng ánh sáng.
- Ô bản đồ: 64x64, ghép liền không lộ đường nối. Sprite sheet lưới đều, không có khoảng cách giữa các ô.
- Nhân vật và NPC đi trên bản đồ: 64x64, dáng chibi. Sprite sheet lưới đều; mỗi hàng một hướng theo thứ tự xuống, trái, phải, lên; mỗi hướng 4 khung (khung 1 là đứng yên).
- Quái trên bản đồ: 64x64 (mini boss 96x96, trùm 128x128). Quái trong trận: thường 128x128, mini boss 192x192, trùm 256x256.
- **Hình trong trận đánh: 128x128, dáng BÌNH THƯỜNG (không chibi), nhìn NGANG (từ bên cạnh).** Nhân vật chính đứng bên trái và quay mặt sang phải; quái đứng bên phải và quay mặt sang trái. Mỗi nhân vật/quái 1 hình chính + 1 khung "bị đánh". Nhân vật chính cần thêm 1 khung ra đòn. Chỉ vẽ một hướng (quay phải); quái quay trái do code lật hình.
- Chân dung hội thoại: 192x192, mỗi biểu cảm một file.
- Áo và mũ của nhân vật chính là lớp mặc chồng (`js/outfit.js`): trên bản đồ mỗi món 192x64 (nhìn trước, bên phải, sau); mũ trong trận 64x64. Áo trong trận vẽ liền người.
- Biểu tượng vật phẩm/phép: 64x64.
- Tên file bằng TIẾNG ANH, chữ thường, nối bằng gạch: `hero-walk.png`, `monster-squirrel.png`, `portrait-elder-happy.png`, `tileset-forest.png`.
- Hiệu ứng phép (lửa, nước, gió, đất) do code tạo bằng hạt: KHÔNG cần vẽ.

## Đặt tên (đổi 2026-12-12)
- **Tên file, thư mục, biến, hàm, khóa JSON, id trong dữ liệu: TIẾNG ANH** (ví dụ `story/act-1.json`, `data/monsters.json`, `heroWalk`, `speaker`, `portraitMood`). Không dùng tiếng Việt, kể cả không dấu.
- Chữ hiện ra cho bé (lời thoại, tên quái, tên phép, nút bấm) vẫn là tiếng Việt, nằm trong file dữ liệu hoặc `js/strings.js`, không nằm rải trong code.
- Tên tiếng Anh dùng để gọi, tên tiếng Việt dùng để hiện. Ví dụ id `rock-dragon` hiện là "Rồng Đá".
- Từ chuyên dụng: Hồi = act, vùng = zone/area, trùm = boss, Giáp Chữ = word armor (`wordArmor`), nguyên tố = element.
- Tên file hình ghi trong `ART-LIST.md` và gửi cho AI vẽ cũng theo luật này.

## Luật bất di bất dịch
1. **Phong cách hình chốt một lần** (xem "Cách làm hình") và không đổi sau đó. Truyện không bị kho hình ràng buộc nữa, nhưng giữ gọn để ít hình cần vẽ.
2. **Hai tầng chiến đấu.** Tầng luật (`js/battle.js` thuần, không có màn hình, không lưu trữ; số trong `data/config.json`) không phụ thuộc hình. Tầng nội dung (quái, vũ khí, động tác) lấy từ truyện và danh sách hình.
3. **Tính năng mới do Bố quyết.** Mỗi tính năng ghi vào `BACKLOG.md` trước khi làm, để không mất dấu.
4. **Nội dung là dữ liệu, code là bộ máy.** Lời thoại, tên, số, bản đồ, danh sách từ nằm trong `data/` hoặc `story/` (một file cho mỗi vùng, ví dụ `story/act-1.json`). Không viết chữ truyện hay số trong file `.js`. Lưu game bằng `localStorage`, có số `version` và chuyển đổi khi đổi định dạng.
5. **"Xong" nghĩa là:** Bé chơi 10 phút và xin chơi tiếp.

## Luật chiến đấu (giữ từ bản cũ)
- Mỗi lượt: người chơi chọn 1 chiêu của hệ vũ khí đang cầm (tối đa 4, tốn mana), rồi trả lời một từ. Hoặc đổi vũ khí, mất lượt đó.
- Đúng: đòn trúng. Sai: đòn trượt, vẫn hiện đáp án và câu ví dụ để học.
- Quái LUÔN đánh mỗi lượt (trừ khi nó chết ở lượt của nhân vật chính).
- Vòng tương khắc: nước → lửa → băng → gió → đất → nước. Hiệu quả ×1,6, bị kháng ×0,7.
- Trận 5–8 lượt; thua thì về lại với đầy máu, không bị phạt nặng.
- Trùm có 3 lớp "Giáp Chữ": trả lời đúng thì vỡ một lớp.
- Đáp án A/B/X/Y trên iPad. Giao diện tiếng Việt, chữ và từ học bằng tiếng Nhật.

## Kỹ thuật
- Web tĩnh: HTML + JavaScript thuần (ES modules) + Phaser 3. Không backend, không tài khoản. Không bước build; nếu bắt buộc thì chỉ một lệnh.
- Chạy một lệnh: `python3 serve.py` (in địa chỉ để mở trên iPad cùng Wi-Fi). Phải chạy được khi chỉ là các file tĩnh.
- iPad nằm ngang là chính; có cần điều khiển ảo. Bàn phím để thử trên máy: mũi tên/WASD, phím A/B/X/Y.
- Pixel hiển thị sắc nét (nearest-neighbour). Canvas cao 768, rộng theo màn hình 1024–1704 (`js/screen.js`; iPad khoảng 1024, điện thoại ngang rộng hơn), camera zoom ×1 (cỡ B), WebGL, `pixelArt` + `roundPixels` (xem `ART-CONTRACT.md` mục A). Hiệu ứng HD-2D làm rẻ trước, nặng sau, đo fps trên iPad.

## Phần học (khác bản tiếng Anh)
- `data/words.json`: chữ cái (`kind: "kana"`) và từ (`kind: "word"`), 10 chặng (`level`): Hiragana → từ → が/ぱ → từ → きゃ → từ → Katakana → từ → ガ/パ → từ. Từ chỉ ra khi bé đã đọc được mọi chữ trong từ đó.
- Chưa dùng Kanji. `kanji` trong dữ liệu chỉ để máy đọc đúng giọng.
- Chữ hay từ mới luôn được giới thiệu trước (hình chữ, cách đọc, ví dụ, tiếng) rồi mới hỏi.
- 4 bậc hỏi: đọc chữ → tìm chữ → nghe rồi chọn → chữ dễ nhầm. Câu nghe chữ cái dùng file `<id>-listen.m4a` (か… かさ… か). Luật ôn: `js/word-memory.js`, số trong `data/config.json` (`words`).
- Sửa danh sách từ xong: chạy `node tools/check-words.mjs`, rồi `python3 tools/voice.py <thư mục giọng>` để ghi tiếng cho từ mới (cách cài giọng VOICEVOX ở đầu file đó).
- Bản tiếng Anh là kho riêng: không sửa từ đây. Muốn lấy hồi mới, hình mới thì chép sang.

## Giao tiếp
Trả lời Bố bằng tiếng Việt đơn giản, ngắn. Không giải thích kỹ thuật trừ khi Bố hỏi. Cuối mỗi ngày nói rõ một câu: "Bố cần làm gì tiếp theo".
