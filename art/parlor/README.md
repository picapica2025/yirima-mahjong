# 竹影牌桌：美術來源與核對

原稿由本專案繪製。[Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) v1.1.3（76e432ef1901038731ef4404508fe63ab9468342）提供 codeart2d 與 generate2dsprite 離線製作工具；不作為玩家端依賴。本目錄不含工具本體、外部字型、遠端圖檔或模型輸出。SVG 筆畫、配色、花紋及本館光效規格均在此目錄。

- masters.mjs 的 faces / cornerArt / medallion / cloth 回傳自有 SVG。從左到右再從上到下，每格 96 × 128；0–8 萬，9–17 筒，18–26 索，27–33 東南西北白發中，34–41 春夏秋冬梅蘭菊竹，42–49 貓鼠雞蜈蚣百搭花財神聚寶盆，50–52 赤萬筒索，53–55 三款牌背。格位與手牌 ID 無關。
- 以本機已核驗工具執行 svg_render.py 的 portable lint、resvg_py render 與 strict QC。原稿以透明背景繪製，牌身、立體邊與字標由 CSS 疊加。verify-atlas.mjs 只讀解析透明度和摘要，不改動圖檔。
- gilt.fx.json 的座標原點為 (52,52)，向量雙倍輸出，首格是接觸點。先用 Forge fx 編譯，再用 verify 核時序、邊界與診斷，通過後才做 atlas。Aseprite 的每格位置和時間寫入 gilt.map.json；animation.mjs 將座標換算成可按比例縮放的背景百分比。
- 修改原稿後請重新做語法、圖檔和瀏覽器驗收。使用專案的預檢與既有壓縮 QA 工作區；只把核准的輸出帶進 public/parlor。不可打包工具、覆寫其他批次、混入本機測試房間或外部素材。
