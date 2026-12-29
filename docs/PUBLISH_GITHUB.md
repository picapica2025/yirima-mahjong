# 建置與發行

現有倉庫：[picapica2025/yirima-mahjong](https://github.com/picapica2025/yirima-mahjong)。本機服務與線上網站共用遊戲引擎。GitHub 保存程式並執行檢查，線上牌局由 Sites 與 D1 提供。

## 日常更新

在 main 上執行既有 Build and release 檢查：鎖檔安裝、TypeScript、規則與服務測試、本機版建置及整局驗證、Vinext 建置。只暫存該提交的網站輸出供部署驗證，不生成遊戲 ZIP。不要提交房間檔案、座位憑證、環境設定、工具快取、預覽或個人測試資料。

## 版本標籤

只有正式決定發行時，才推送與 package.json 相符的版本標籤。由乾淨的 Linux 版本工作目錄產出 portable、source 與校驗檔，通過檢查後建立 GitHub 預發行版。Windows 版是 Node 服務而非內含執行環境的 EXE，不在本機覆蓋或自動刪除舊遊戲包。

下載遊玩請用對應版本的 portable 附件，原始碼 ZIP 需另行建置。舊日麻版與新多玩法版請分開儲存資料。
