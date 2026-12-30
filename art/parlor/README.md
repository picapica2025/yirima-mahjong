# 竹影牌桌：美術來源與核對

原稿由本專案繪製。[Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) v1.1.3（76e432ef1901038731ef4404508fe63ab9468342）提供 codeart2d 與 generate2dsprite 離線製作工具；不要求玩家安裝工具。本目錄不含工具本體、外部字型、遠端圖檔或模型輸出。SVG 筆畫、配色、花紋及本館光效規格均在此目錄。

- masters.mjs 的 faces / cornerArt / medallion / cloth 回傳自有 SVG。從左到右再從上到下，每格 96 × 128；0–8 萬，9–17 筒，18–26 索，27–33 東南西北白發中，34–41 春夏秋冬梅蘭菊竹，42–49 貓鼠雞蜈蚣百搭花財神聚寶盆，50–52 赤萬筒索，53–55 三款牌背。格位與手牌 ID 無關。
- 以本機已核驗工具執行 svg_render.py 的 portable lint、resvg_py render 與 strict QC。原稿以透明背景繪製，牌身、立體邊與字標由 CSS 疊加。verify-atlas.mjs 只讀解析透明度和摘要，不改動圖檔。
- gilt.fx.json 的座標原點為 (52,52)，向量雙倍輸出，首格是接觸點。先用 Forge fx 編譯，再用 verify 核時序、邊界與診斷，通過後才做 atlas。Aseprite 的每格位置和時間寫入 gilt.map.json；animation.mjs 將座標換算成可按比例縮放的背景百分比。
- 修改原稿後請重新做語法、圖檔和瀏覽器驗收。使用專案的預檢與既有壓縮 QA 工作區；只把核准的輸出帶進 public/parlor。不可打包工具、覆寫其他批次、混入本機測試房間或外部素材。

## v0.6.0 手牌動作

jade.fx.json 與 flash.fx.json 是本館的 codeart2d.fx.v1 原稿（全部使用 4 色階）。本機以已核驗的 Forge FxSpec、frame_schedule、effect_shapes 和 shape_bbox 驗證。瀏覽器使用 light.mjs 內針對這些規格的 4 種幾何運算和 Canvas 2D 筆刷，數學運算改編自 codeart2d（[MIT](../../public/parlor/NOTICE.txt)），不需額外下載兩張圖集。本次未使用額外點陣匯出；既有 gilt 圖集仍給摸牌和落牌使用。

| 動作 | 邏輯尺寸 | 50 ms 格數 | 接觸點 | 牌組動作 |
| --- | --- | ---: | ---: | --- |
| 吃 | 96 × 96 | 10 | 150 ms | 青弧掃過、順子排開 |
| 碰 | 96 × 96 | 10 | 100 ms | 兩側向中間合攏 |
| 槓 | 96 × 96 | 12 | 150 ms | 第四張落下、藍環散開 |
| 立直 | 108 × 108 | 15 | 200 ms | 橫牌、供託棒 |
| 胡牌 | 108 × 108 | 19 | 200 ms | 翻牌與金色星芒 |

每格取中點，依次序將形狀、色碼及座標（四捨五入至 1/10000 邏輯像素）和 Forge 原始結果比較。tests/sprites.test.mjs 固定這 66 格、1,385 個圖形的分段摘要。改版應先重新核對原稿、亮暗底影像、正常與慢放、快速連按、結束清除以及減少動態效果。瀏覽器的抗鋸齒像素不要求和點陣輸出一致。
