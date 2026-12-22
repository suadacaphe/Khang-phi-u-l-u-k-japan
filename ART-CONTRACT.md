# ART-CONTRACT v0.1 (2026-12-12) – Hợp đồng kỹ thuật giữa Coder và Art

Một file thay cho 9 tài liệu. Trạng thái: **IMPLEMENTED** (đã có trong code) · **LOCKED** (Bố đã chốt) · **PROPOSED** (đề xuất, chờ duyệt) · **TBD** · **FUTURE** · **NOT SUPPORTED** · **CONFLICT**.
Đã có code (2026-12-15): bản đồ đi bộ (mục A, D, G và hiệu ứng rẻ ở mục B). Trận đánh, hộp thoại, lưu game chưa có.
Phong cách: **LOCKED = HD-2D-inspired pixel art** (Bố chọn 2026-12-12). Hình pixel crisp + ánh sáng/hiệu ứng mượt chồng lên.

## 0. Quyết định đã chốt
| Mục | Giá trị | Trạng thái |
|---|---|---|
| Định dạng | PNG, nền trong suốt, alpha chỉ 0 hoặc 255, không khử răng cưa | LOCKED |
| Bảng màu | Master palette ≤64 màu (mã hex do Art cung cấp), trong suốt KHÔNG tính vào 64 | LOCKED (cách hiểu: PROPOSED, xem mục 8) |
| Ô bản đồ / nhân vật / NPC / quái bản đồ | 64×64 (chibi) | LOCKED |
| Mini boss / trùm trên bản đồ | 96×96 / 128×128 | LOCKED |
| Quái trong trận | Quái thường 128×128; mini boss 192×192; trùm 256×256. Dáng bình thường, nhìn ngang, 2 trạng thái: normal + hurt | LOCKED (cỡ mini boss/trùm: Bố duyệt 2026-12-12) |
| Chân dung | 192×192, mỗi biểu cảm một file | LOCKED |
| Icon vật phẩm/phép | 64×64 | LOCKED |
| Sheet đi bộ | 4 hướng × 4 khung; hàng: down, left, right, up; sheet nhân vật 64×64 = 256×256 | LOCKED |
| Công nghệ | Phaser 3, JavaScript thuần ES modules, không build, không backend, localStorage, JSON | LOCKED |
| Thiết bị | iPad Safari, nằm ngang | LOCKED |
| Tên file/ID | Tiếng Anh, chữ thường, gạch nối | LOCKED |
| Hình do AI Art vẽ; Coder không vẽ | LOCKED |

## A. Hiển thị và camera
| Mục | Giá trị | Trạng thái |
|---|---|---|
| Phiên bản Phaser | 3.90 (bản 3.x cuối cùng), để cục bộ trong `vendor/`, ghim phiên bản | PROPOSED |
| Kết xuất | WebGL (cần cho hiệu ứng HD-2D). Canvas chỉ là dự phòng, không có hiệu ứng | PROPOSED |
| Độ phân giải canvas (không gian game) | **1024×768** (4:3) | PROPOSED |
| Camera zoom mặc định | **×1** → thấy 1024×768 điểm ảnh thế giới = 16×12 ô 64×64 | PROPOSED |
| Giới hạn zoom | Chỉ ×1 khi chơi. ×2 chỉ để thử nghiệm | PROPOSED |
| Pixel art | `pixelArt:true`, `antialias:false`, `roundPixels:true`, camera `roundPixels=true` | PROPOSED |
| Tỉ lệ khung | 4:3; iPad khác tỉ lệ thì viền đen hoặc kéo dãn nhẹ | PROPOSED |
| Scale mode | `Scale.FIT` + `autoCenter`; CSS `image-rendering: pixelated` cho canvas | PROPOSED |
| DPR | Không tăng canvas theo DPR (giữ 1024×768, CSS co giãn). Nếu iPad có tỉ lệ lệch gây pixel không đều, chuyển sang viền đen với hệ số nguyên (kiểm tra ngày 4 trên iPad thật) | TBD |
| Camera theo dõi | `startFollow(hero, true, 0.1, 0.1)`, làm tròn về số nguyên, giới hạn trong bản đồ | PROPOSED |
| Đổi cỡ/xoay | Nằm ngang là chính; dọc hiện "xoay ngang" | PROPOSED |
| Vùng an toàn | `viewport-fit=cover`, chừa `env(safe-area-inset-*)` cho HUD | PROPOSED |
| Ngân sách | Mục tiêu 60 fps; ≤300 sprite trên màn; ≤150 hạt; mỗi texture ≤2048×2048; tổng ảnh giải nén ≤64 MB; tải ban đầu ≤10 MB | PROPOSED |

**Vì sao không bị mờ/xê dịch/hở đường nối:** (1) mọi vị trí thế giới được làm tròn thành số nguyên, (2) zoom luôn là số nguyên, (3) lọc nearest, (4) ô bản đồ Art nộp **spacing 0, margin 0**; Coder tự "đùn viền" 1 px cho mỗi ô khi nạp (script `tools/extrude-tiles`) để WebGL không hở khe. Art không cần làm gì thêm.
**Cỡ B (Bố chốt 2026-12-15):** hình vẽ gấp đôi độ chi tiết, hiện 1:1 trên canvas; hiệu ứng ánh sáng, mờ, sương cùng độ phân giải nên mượt.

## B. Khả năng HD-2D (khả năng Phaser và việc đã làm là khác nhau; hiện chưa làm gì)
Mức ảnh hưởng iPad: Thấp / Vừa / Cao.
| Kỹ thuật | Hỗ trợ | Ghi chú | iPad |
|---|---|---|---|
| Nhiều lớp môi trường | SUPPORTED | Lớp Tiled + `depth` | Thấp |
| Parallax nền | SUPPORTED | `scrollFactor` | Thấp |
| Che phía trước (cây, mái nhà) | SUPPORTED | Lớp `foreground` có depth cao hơn nhân vật chính | Thấp |
| Sắp xếp độ sâu | SUPPORTED | `depth = y chân` | Thấp |
| Bóng chạm đất | SUPPORTED | Code vẽ bóng elip dưới chân; Art KHÔNG vẽ bóng | Thấp |
| Ánh sáng môi trường | SUPPORTED | Lớp phủ màu (multiply) | Thấp |
| Ánh sáng động | SUPPORTED WITH LIMITATIONS | Dùng sprite sáng cộng (additive) cho đuốc/phép; Light2D cần normal map, **không dùng** ở bản đầu | Vừa |
| Ngày/đêm | FUTURE | Đổi màu lớp phủ theo giờ | Thấp |
| Sương/khói | SUPPORTED | Sprite mờ trôi, hạt | Thấp–Vừa |
| Thời tiết (mưa, lá bay) | SUPPORTED | Hạt, giới hạn ≤150 | Vừa |
| Nước (hoạt hình) | SUPPORTED WITH LIMITATIONS | Phaser chưa tự chạy hoạt hình ô của Tiled; Coder viết đoạn đổi ô theo giờ | Thấp |
| Phản chiếu nước | NOT RECOMMENDED | Tốn RenderTexture; làm giả bằng ô nước có sẵn nét phản chiếu | Cao |
| Hiệu ứng toàn màn | SUPPORTED WITH LIMITATIONS | FX camera của Phaser 3.60+ (vignette, bloom, tilt-shift); chạy được nhưng nặng trên iPad cũ, cần đo | Vừa–Cao |
| Hệ thống hạt | SUPPORTED | Lửa/nước/gió/đất, đã dự định | Vừa |
| Rung màn hình | SUPPORTED | `camera.shake` | Thấp |
| Bloom/glow | SUPPORTED WITH LIMITATIONS | Glow từng đối tượng hoặc sprite sáng cộng; bloom toàn màn chỉ khi đo thấy ổn | Vừa–Cao |
| Làm mờ chiều sâu (DoF) | SUPPORTED WITH LIMITATIONS | Tilt-shift cho nền; hoặc Art vẽ sẵn nền xa mờ | Cao |
**Thứ tự làm:** rẻ trước (depth, che phía trước, bóng, lớp phủ màu, hạt, rung) → sprite sáng cộng → FX toàn màn sau cùng và chỉ giữ nếu iPad đủ 60 fps.
**Lưu ý với Art:** quy tắc alpha 0/255 áp dụng cho PNG. Độ mờ của sương/ánh sáng do code tạo ở lúc chạy, không phải do Art vẽ.

## C. Paper doll (kiến trúc nhân vật theo trang bị)
**ĐỔI 2026-12-17 (thay phương án A):** áo và mũ hiện cả trên bản đồ lẫn trong trận. Bản đồ: sheet `hero.png` cố định + lớp áo `body-*` + lớp mũ `hat-*`, mỗi lớp 192×64 (nhìn trước, bên phải, sau; bên trái do code lật). Trận: Nhân vật chính mặc áo vẽ liền (`hero-*`) + lớp mũ 64×64. `js/outfit.js` ghép và giấu tóc lòi ra ngoài mũ; vị trí ở `outfit` trong `data/gear.json`. Trượng và bùa chưa hiện. Chỗ nào bên dưới còn nói "phương án A" thì đoạn này đúng.
**Trượng và bùa (2026-12-17):** cũng là lớp chồng. Bản đồ: `staff-*` 64×64 (một hình cho mọi hướng), `charm-*` 128×64 (trước, bên phải). Trận: `staff-*` 48×48 chỉ có đầu trượng, gắn lên ngọn gậy gỗ; `charm-*` 24×24. Vị trí ở "outfit" trong `data/gear.json`.

**Kiến trúc PROPOSED (áp dụng cho bé TRONG TRẬN):** mỗi lớp là một sprite sheet riêng, **cùng cỡ ô, cùng lưới, cùng thứ tự khung** với thân người. Coder xếp chồng trong một Container và đặt cùng chỉ số khung cho mọi lớp mỗi nhịp (đồng bộ bằng chỉ số khung chung). Thứ tự vẽ cố định theo hướng nhìn (bảng trong `ART-CONTRACT.json` sau này); riêng đòn chém có thể có bảng ghi đè theo khung.

| Lớp (Layer ID) | Slot | Thứ tự vẽ (dưới→trên) | Bản đồ | Trận | Bản đầu |
|---|---|---|---|---|---|
| `body` (thân + đầu + mặt + tay chân, da) | – | 1 | – (dùng sheet cố định) | ✓ | **CÓ** |
| `hair` | – | 3 | – | ✓ | CÓ (1 kiểu) |
| `outfit` (áo + quần + giày + giáp ngực gộp một) | `body` | 2 | – | ✓ | **CÓ** (2 bộ) |
| `helmet` | `head` | 4 | – | ✓ | CÓ (1 cái) |
| `weapon-main` | `main-hand` | 5 (phía trước) hoặc 0 (khi quay lưng, theo bảng hướng) | – | ✓ | **CÓ** (2 vũ khí) |
| `shield` / `weapon-off` | `off-hand` | 5 | – | – | FUTURE |
| `cloak` | `back` | 0 và 6 (2 lớp theo hướng) | – | – | FUTURE |
| `accessory`, `gloves`, `boots`, `shoulder` (tách riêng) | – | – | – | – | FUTURE (đang gộp vào `outfit`) |
| `fx` (hiệu ứng) | – | 9 | – | – | Code tạo, Art không vẽ |

Trả lời 10 câu:
1. Đổi ngoại hình theo trang bị ở bản đồ: **KHÔNG** (LOCKED, phương án A). Một sheet cố định.
2. Trong trận: **CÓ** (outfit, helmet, weapon-main), các lớp 128×128.
3. Tóc/màu da/body type: v1 một body type, một kiểu tóc, một màu da. Đổi là FUTURE.
4. Tint/palette swap: **không tint** (làm hỏng bảng màu). Biến thể màu do Art xuất sẵn; palette-swap bằng shader là FUTURE.
5. Vũ khí: một tay có; hai tay và khiên là FUTURE.
6. Mũ: mũ che tóc ⇒ ẩn lớp `hair` khi có `helmet`. Mặt nạ tóc là FUTURE.
7. Áo choàng: FUTURE; khi làm sẽ gồm 2 lớp (sau/trước) theo hướng nhìn.
8. Thứ tự vẽ đổi theo khung: chỉ đổi theo hướng; ngoại lệ đòn chém có bảng ghi đè theo khung.
9. Đồng bộ: một chỉ số khung chung.
10. Có, mỗi mô-đun một sheet riêng, trong suốt, cùng lưới với `body`.

## D. Nhân vật trên bản đồ (PROPOSED)
- Ô 64×64, sheet 256×256. Cao thực tế ~52 px, rộng ~32 px, chibi theo hình nhân vật chính: đầu (kể cả tóc) chiếm khoảng MỘT NỬA chiều cao và rộng hơn vai, áp dụng cho cả người lớn. Mọi nhân vật mới phải đặt cạnh nhân vật chính để so trước khi duyệt. **Chân ở gần đáy ô, mọi khung cùng một đường chân** (Coder đo từ hình).
- Pivot/anchor: (0.5, 1) tại giữa hai chân, tức (32, đường chân) trong ô.
- Hộp va chạm: 28×20 tại chân, giữa ô. Hộp tương tác: 48×48 đặt phía trước hướng nhìn.
- Hướng di chuyển: 4 hướng (không đi chéo). Tốc độ: 192 px/giây (3 ô/giây).
- Đi bộ: 8 fps, vòng lặp khung 0-1-2-3; khi đứng yên hiện khung 0 (Idle).
- Bóng: do code vẽ (elip 32×12, mờ) dưới chân. Art không vẽ.
- Lớp trang bị trên bản đồ: NOT NEEDED (phương án A).
- Trạng thái thêm: Run, Sit, Sleep, Fishing, Mining, Gathering, Emote = FUTURE. Attack/Cast/Knockout trên bản đồ = NOT NEEDED (chiến đấu ở màn trận). Interact = dùng khung Idle.

## E. Trận đánh nhìn ngang
| Mục | Giá trị | Trạng thái |
|---|---|---|
| Hình nhân vật chính trong trận | 128×128, dáng thường, nhìn ngang, **quay phải** | PROPOSED |
| Hướng hình | **Art vẽ MỌI hình trận quay phải**; code lật ngang cho quái. Ánh sáng chiếu **từ phía trên** (không từ trái/phải) để lật không sai bóng | LOCKED (hướng), PROPOSED (ánh sáng) |
| Đường chân | Chân nằm ở y=120 của ô 128×128 (chừa 8 px); pivot (0.5, 1) tại (64, 120) | PROPOSED |
| Điểm gắn vũ khí | Tay phải của nhân vật chính, ghi trong metadata mỗi khung ra đòn (tọa độ x,y) | PROPOSED |
| Đội hình | Nhân vật chính bên trái-dưới, quái bên phải; tối đa **1 người chơi và 1 quái** ở v1 | PROPOSED |
| Camera trận | Cố định; rung màn khi trúng đòn | PROPOSED |
| Kích thước quái thường / mini boss / trùm trong trận | 128×128 / 192×192 / 256×256 | LOCKED |
Canvas lớn hơn silhouette: để chừa 4–8 px quanh hình; ghi chiều cao silhouette thật trong metadata.

Hoạt hình nhân vật chính trong trận (PROPOSED, đủ cho v1):
| Hoạt hình | Cần? | Khung | FPS | Lặp | Sự kiện |
|---|---|---|---|---|---|
| Idle | Có | 4 | 6 | Có | – |
| Attack – Sword | Có | 5 | 12 | Không | khung 3 = `damage` |
| Attack – Staff/Cast Magic | Có | 5 | 10 | Không | khung 3 = `magicRelease` (code bắn hiệu ứng phép) |
| Hurt | Có | 2 | 8 | Không | – |
| Victory | Có | 4 | 6 | Có | – |
| Defeat | Có | 3 | 6 | Không | – |
| Attack – Bow | FUTURE | – | – | – | `projectileRelease` |
| Guard, Dodge, Use Item | FUTURE | – | – | – | – |
Âm thanh: chưa làm (TBD). Quái: `idle` 2–4 khung lặp (hoặc 1 khung), `hurt` 1 khung, hiệu ứng chết do code (mờ dần + hạt), nên Art không vẽ khung chết. Đổi pha trùm: dùng hình khác (`boss-x-phase2`), TBD.

## F. Quái và trùm
- **Bản đồ:** thường 64×64, mini boss 96×96, trùm 128×128. Pivot (0.5,1). Hộp va chạm bằng nửa dưới của hình. Bóng do code. 1 khung hoặc 2 khung "thở" 4 fps.
- **Trận:** xem mục E. Quái thường 128×128, normal + hurt. Hướng vẽ: quay phải, code lật.
- Quái lớn: mini boss 192×192 và trùm 256×256 trong trận (LOCKED). Cùng quy tắc: quay phải, pivot (0.5,1) ở giữa đáy trừ 8 px, normal + hurt. Trên bản đồ 96×96 và 128×128.

## G. Tileset và môi trường
| Mục | Giá trị | Trạng thái |
|---|---|---|
| Công cụ/định dạng bản đồ | Không dùng Tiled: agent viết thẳng `data/maps/<zone>.json` (nền theo góc ô, đồ vật theo điểm ảnh); loại đồ vật ở `data/objects.json` | IMPLEMENTED |
| Lớp | `ground`, `ground-detail`, `objects-low` (đặt sau nhân vật chính), `foreground` (che nhân vật chính), `collision` (lớp đối tượng/thuộc tính), `triggers` (cửa, quái, thoại) | PROPOSED |
| Bố cục tileset | Lưới đều **16 cột**, tối đa 1024×1024 mỗi sheet (16×16 ô), spacing 0, margin 0 | PROPOSED |
| Mã ô (tile ID) | Theo vị trí trong sheet (Tiled tự đánh) | PROPOSED |
| Chuyển tiếp địa hình | **Wang/auto 16 ô (4-bit)** cho mỗi cặp địa hình chính (cỏ↔đường, cỏ↔nước). 47 ô blob là FUTURE. Thứ khác đặt tay | PROPOSED |
| Ô hoạt hình | Nước: 4 khung; Art nộp 4 ô liền kề, Coder đổi ô theo giờ | PROPOSED |
| Nhà | Ghép từ ô; mái và tường phía trên là lớp `foreground` để nhân vật chính đi sau nhà thì bị che | PROPOSED |
| Vật thể lớn (cây, đá) | Ô 64×64 ghép, hoặc sprite riêng bội số 64 đặt trong lớp đối tượng | PROPOSED |
| Chia nhỏ bản đồ | Không cần (bản đồ nhỏ) | PROPOSED |
| Khu vực/biome cần làm đầu tiên | **TBD** – chốt sau khi truyện Hồi 1 xong (dự kiến: làng, rừng; vùng tiếp theo theo truyện) | TBD |

## H. Bảng màu
- **PROPOSED:** một Master Palette 64 màu cho mọi sprite, ô bản đồ và chân dung. **UI** có thể thêm tối đa 8 màu riêng (khung, chữ). **Hiệu ứng (VFX)** do code tạo nên không bị giới hạn, nhưng dùng màu lấy từ bảng khi có thể. Ánh sáng chạy lúc chạy tạo thêm sắc độ: chấp nhận được, và không bị kiểm.
- Màu trong suốt không tính vào 64.
- Art cung cấp: `palette.json` (danh sách hex) và `palette.png` để Coder đưa vào công cụ kiểm.

## I. Chân dung
- 192×192, nền trong suốt. Bố cục: đầu và vai, mắt ở khoảng 1/3 chiều cao, dùng chung cho mọi nhân vật để đổi người nói không giật.
- Hiện trong hộp thoại: bên trái, hiện 1:1 (192 px), nearest.
- Lật ngang: có hỗ trợ. Hoạt hình chân dung: NOT NEEDED, chỉ đổi biểu cảm.
- **Bắt buộc ở v1:** `neutral`, `happy`, `worried`, `determined`. Còn lại (angry, sad, surprised, injured) là FUTURE, chỉ làm cho nhân vật chính khi truyện cần.

## J. Vật phẩm và trang bị
- Phân loại và slot: **TBD** (chờ hệ thống ngày 1). Dự kiến slot: `main-hand`, `head`, `body` (đã gộp áo, quần, giày, giáp).
- Mỗi vật phẩm chỉ cần **icon 64×64** trừ khi là trang bị có mô-đun nhân vật. Chỉ trang bị ở các slot có lớp (xem mục C) mới cần mô-đun, và mô-đun chỉ cần **bản trận 128×128** (không cần bản đồ).
- Trường dữ liệu: `id`, `name`, `category`, `slot`, `icon`, `battleModule` (có thể rỗng; không có `overworldModule`); các trường lore/rarity/material = TBD, không bắt buộc.

## K. Giao diện (UI)
- **Dựng bằng code (HTML/CSS đặt trên canvas):** chữ, nút, thanh máu, thẻ phép, hộp thoại, menu. Dễ chạm trên iPad, chữ luôn sắc nét.
- **Art cung cấp:** khung viền nine-slice (hộp thoại, bảng, nút: PNG nhỏ, vd 24×24 chia 8-8-8), icon 64×64, nền màn hình trận, nền tựa đề.
- Điểm chạm tối thiểu: 44×44 điểm CSS. Cỡ chữ ≥16 px CSS. Vùng an toàn: chừa 24 px.
- Phông chữ: **TBD – bắt buộc hỗ trợ đầy đủ tiếng Việt có dấu** (nhiều phông pixel không có). Coder tìm phông giấy phép mở và đưa ra 2 lựa chọn.
- Màn hình v1: Tựa đề, HUD (máu, cấp), Trận (thẻ phép, A/B/X/Y), Hộp thoại, Lưu/Tiếp tục. Kho đồ, trang bị, hồ sơ nhân vật, sổ nhiệm vụ, cửa hàng, chế tạo = FUTURE.
- Chuột/bàn phím: phụ (chỉ để thử trên máy).

## L. Cấu trúc thư mục, đặt tên, nạp bằng Phaser (PROPOSED)
```
assets/
  characters/hero/overworld/hero.png            # sheet 256x256, cố định, liền thân+áo+tóc
  characters/hero/battle/body.png               # ô 128x128, nhiều hàng hoạt hình
  characters/hero/battle/outfit-leather.png     # cùng lưới với body
  characters/hero/battle/weapon-sword.png       # cùng lưới với body
  monsters/overworld/slime-water.png
  monsters/battle/slime-water.png               # normal + hurt
  tilesets/forest.png   maps/village.json
  portraits/elder-happy.png
  icons/items/potion-small.png   icons/skills/fire-ball.png
```
ID = tên file không đuôi, tiếng Anh, chữ thường, gạch nối (`slime-water`). Không đổi ID/đường dẫn khi Art đã bắt đầu sản xuất nếu chưa ghi vào `CHANGELOG`.
```js
this.load.spritesheet('hero-overworld', 'assets/characters/hero/overworld/hero.png', { frameWidth: 64, frameHeight: 64 });
this.load.spritesheet('hero-battle-body', 'assets/characters/hero/battle/body.png', { frameWidth: 128, frameHeight: 128 });
this.load.spritesheet('hero-battle-outfit-leather', 'assets/characters/hero/battle/outfit-leather.png', { frameWidth: 128, frameHeight: 128 });
this.load.spritesheet('slime-water-battle', 'assets/monsters/battle/slime-water.png', { frameWidth: 128, frameHeight: 128 });
this.load.image('tiles-forest', 'assets/tilesets/forest.png');
this.load.tilemapTiledJSON('map-village', 'assets/maps/village.json');
this.load.image('portrait-elder-happy', 'assets/portraits/elder-happy.png');
this.load.image('icon-potion-small', 'assets/icons/items/potion-small.png');
```
Metadata cho mỗi sheet (một file `.json` cạnh hình): `cell`, `frames`, `pivot`, `animations` {tên, hàng, khung, fps, lặp, sự kiện}.

## M. Kiểm tra tự động (PROPOSED, làm sau khi chốt 3 hình mẫu)
Một script Node `tools/validate-assets.mjs` (chỉ dùng khi phát triển, không phải bước build của game). Kiểm: kích thước PNG chia hết cho ô, số khung, alpha chỉ 0/255, màu nằm trong `palette.json`, margin/spacing, ID trùng, file thiếu, metadata đúng schema. In danh sách lỗi theo file.

## N. Giao thức yêu cầu hình (PROPOSED)
Danh sách nằm trong `ART-LIST.md`, mỗi dòng một yêu cầu, gồm:
`requestId | assetId (= tên file) | loại | kích thước | hướng/hoạt hình/khung/fps | pivot | phụ thuộc | tiêu chí nghiệm thu | trạng thái (todo, drawing, review, done)`.
Mô tả và lore **chỉ một hai dòng, lấy từ truyện đã duyệt**; không cần cơ sở dữ liệu lore riêng.

## O. Vertical Slice (PROPOSED, thu nhỏ so với đề xuất của Art)
Nhân vật chính trên bản đồ: 1 sheet cố định. Nhân vật chính trong trận: 1 thân + 2 outfit + 2 vũ khí + 1 mũ · 2 NPC · 3 quái (bản đồ + trận) · 1 mini boss · 1 chân dung (4 biểu cảm) · 1 tileset rừng (có chuyển tiếp cỏ↔đường) · 8 icon · 1 nền trận · khung UI · hạt phép do code. Coder dựng màn thử: đổi trang bị, chạy hoạt hình, kiểm đường nối ô, đo fps trên iPad. Sau khi Bố duyệt mới khóa hợp đồng (v1.0).

## P. Bàn giao thiết kế game
Cốt truyện, nhân vật, quái, vật phẩm: **TBD – chưa viết** (ngày 2 của BACKLOG). Sẽ gửi theo lô từ `ART-LIST.md`. Không có Class/Job, Faction, Skill Database ở Hồi 1.

## Q. Quyết định (mục 1–3 đã chốt; mục 4 phông chữ chờ ngày 4)
1. **Paper doll:** đổi 2026-12-17, xem mục C (áo và mũ hiện ở cả bản đồ và trận).
2. **Kích thước quái trong trận: ĐÃ CHỐT** (cỡ B: 128×128 / 192×192 / 256×256).
3. **Hiệu ứng HD-2D: ĐÃ CHỐT** làm rẻ trước; FX toàn màn chỉ giữ nếu iPad đủ 60 fps.
4. **Phông chữ có dấu tiếng Việt:** Coder đưa 2 lựa chọn ở ngày 4.

## R. Lời nhắn gửi AI Art (gửi kèm file này)
```text
Cảm ơn bản yêu cầu. Trạng thái dự án: chưa có code game, chưa có Phaser. Đây là dự án nhỏ: một bé chơi để học từ vựng tiếng Anh, Hồi 1 chỉ khoảng vài chục hình.

Project Owner đã chốt:
1. Phong cách HD-2D-inspired pixel art.
2. Trên bản đồ nhân vật chính là một sheet cố định, áo và mũ là lớp chồng lên (mục C).
3. Cỡ hình (cỡ B): ô/nhân vật bản đồ 64x64; quái trong trận thường 128x128, mini boss 192x192, trùm 256x256.
4. Hiệu ứng HD-2D làm rẻ trước; hiệu ứng toàn màn chỉ giữ nếu iPad đủ 60 fps.

Mọi chi tiết nằm trong ART-CONTRACT.md đính kèm. File này thay cho 9 tài liệu bạn đề nghị. Mục nào ghi PROPOSED hoặc TBD, xin góp ý bằng văn bản ngắn. Hồi 1 không cần Class/Job, Faction, Skill Database. Cốt truyện và danh sách hình (ART-LIST.md) sẽ gửi theo lô nhỏ sau.

Việc đầu tiên: 3 hình mẫu (nhân vật chính trên bản đồ, một quái, một ô cỏ) cùng palette.json tối đa 64 màu, để Project Owner duyệt phong cách một lần.
```
