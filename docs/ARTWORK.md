# 大廳插畫

使用內建 ImageGen 生成原創大廳橫幅，非 CLI。網站使用 [public/mahjong-hall.jpg](../public/mahjong-hall.jpg)。標題、房規、按鈕與實際麻將牌為網頁文字和 CSS，並非背景圖的一部分。

## 生成提示

Use case: stylized-concept. Asset type: wide original key art banner for a multiplayer mahjong game's interactive room selector, full bleed landscape 2.4:1. An exquisite vintage Chinese gouache and woodblock print, rich dark-jade green felt mahjong tabletop with a dynamic intimate close-up on the RIGHT. A small loose cluster of three large ivory mahjong tiles with warm honey-colored sides and red backs on the right half, including a clearly carved red 中, the iconic little illustrated peacock one bamboo, and five circles painted navy with red center, two small cream dice with red pips, a red-backed wall receding in perspective at top right. Light from left, directional shadows. Hints of a delicate red plum blossom branch at the top edge. Rich ink contour, sensuous ivory highlights, tactile worn paint and paper grain, premium vintage board game box art. Keep the entire left 48 percent as uninterrupted dark jade green textured negative space for type that will be added later. No words, captions, letterforms except the single red 中 tile, no branding, no UI, no hands, no money, no people.

## 象牙牌與桌面動效

牌身以 CSS 倒角、明暗面與有色底層疊合。圖鑑另外提供可轉向的厚度模型。手牌與牌河共享原始 53 款雕紋，牌局只按牌值、赤五和玩法標記取圖；自選照片是可停用的表面紋理，不取代牌值。

吃碰槓、立直、胡牌使用 [兩組自製 Forge 特效稿與驗收方法](../art/parlor/README.md)。本館為本機 Agent Sprite Forge v1.1.3 的 codeart2d 數學規格編寫瀏覽器繪製器；[MIT 聲明](../public/parlor/NOTICE.txt) 隨網站與本機版附上。不需影像服務或 API 金鑰。外觀內的試用插畫重用原大廳圖片，不會為玩家生成或上傳圖片。
