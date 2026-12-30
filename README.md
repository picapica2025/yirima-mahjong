# 谐不压怔！一日麻！

杨振山快来，就等你来玩了！

Fin 的四人麻將館 · 0.6.0 · 36 種預設

[線上牌桌](https://yique-mahjong-2026.ghwsocio918.chatgpt.site) · [怎麼開桌](docs/PLAY.md) · [各桌計分與例外](docs/RULES.md) · [更新說明](docs/RELEASE_NOTES.md)

![大廳插畫](public/mahjong-hall.jpg)

按「外觀」看 53 款立體牌面，搭配三款桌布與三款牌背，或切換大字模式。「圖片」能把一張照片自動裁成桌布、牌背和牌面淡紋，也能只換其中一處。「動效」可試播吃、碰、槓、立直和胡牌。圖片與偏好只存在自己的瀏覽器，不會改變朋友的畫面或房規。

選玩法、填暱稱、建立四人房。把房間連結或六位房號給朋友，不用登入。人不齊可以補電腦，自己玩可直接按「單人練習」。不涉及金錢、交易或兌換。

## 想打哪一種？

- 經典：日本立直、推倒胡、台灣十六張、香港三番、四川血戰、國標八分。
- 地方：26 張牌桌，按區域找，也可輸入繁簡地名、別稱或玩法。
  - 華東：合肥斬么九、蘇州花麻將、南京砸二、青島平度、蕪湖八支、上海敲麻、杭州財神、福州金雀。
  - 北方：陝西硬將、赤峰飄胡、鄭州自摸、北京翻混、瀋陽開門、天津雙混。
  - 中西部：貴陽捉雞、湖南轉轉、長沙二五八、四川血流、武漢開口、紅中賴子、昆明軟爛。
  - 華南南洋：柳州十三幺、深圳抓馬、廣東雞平胡、新加坡麻將、海南有番。
- 國際：中庸麻將、美式牌卡、菲律賓十六張、中式古典。
- 自訂房規：選 13 或 16 張、字牌、花牌、百搭、起胡、局數、吃碰等。預設由系統判胡計分。
- 自由桌：在自訂房規中勾選。四位真人自行認定胡牌與每家的分數，報胡者亮牌、另外三家同意才計分。

同一地區也有不同牌例。這裡提供的是具體可玩的朋友桌版本，不是所有地方規則或完整競賽裁判。自由桌不改變四人輪轉、牌組和可執行的行牌動作。開桌前請看「查看本桌打法與計分」。

## 從原始碼執行

使用 Node.js 24 與 npm，僅主機需要安裝。先跑 `npm ci`，然後：

```sh
npm run build:portable
npm run start:portable
```

預設僅供本機。改用 `npm run start:lan` 可讓同一私人網路的朋友用瀏覽器連線，請從終端機顯示的區域網路位址開房。主機不要關閉，亦不要啟動兩個服務寫入同一份資料。不要分享 `data/`、瀏覽器儲存內容或座位憑證。

線上版由 Sites 托管，房間寫入 D1；GitHub Pages 本身不提供這裡需要的房間服務。GitHub 已發行的 [0.1.2 下載包](https://github.com/picapica2025/yirima-mahjong/releases/tag/v0.1.2) 僅含舊版日麻。中國大陸不同線路的可達性仍要當地實測。

## 開發

- `app/`：React 大廳、牌桌、房間 API；`lib/game.ts`：房規、席位、公開視圖和電腦輪轉。
- `lib/riichi*.ts`：立直規則；`lib/table.ts`：其他牌桌。兩者共用實體牌與玩家結構。
- `lib/variants.ts` 設定牌組與房規，`regions.ts` 做地區搜尋，`patterns.ts` 拆牌，`scoring.ts` 和 `district.ts` 算牌值。`settlement.ts` 只在胡牌優先序確立後揭獎，另記槓分、退槓與轉移。
- `portable/`：同一套 UI 和引擎的本機 HTTP 服務，房間逐次寫入檔案；`lib/rooms.ts`：線上資料庫版本檢查。
- 建議驗證：`npm run check:types`、`npm run test:unit`、`npm run test:services`、`npm run build:portable`、`npm run test:portable`、`npm run build`。線上版使用 Vinext、Cloudflare Workers、D1 和專案的 Drizzle 遷移。
- Windows 本機維護使用專案的資源預檢與隔離 QA；GitHub Actions 在乾淨 Linux 工作目錄建置。[發行流程](docs/PUBLISH_GITHUB.md)。

作者：Fin / [picapica2025](https://github.com/picapica2025)。採用 AI 輔助開發。[作品使用範圍](docs/RIGHTS.md) · [插畫紀錄](docs/ARTWORK.md) · [第三方聲明](docs/THIRD_PARTY_NOTICES.txt)
