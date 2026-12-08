# config · 網站設定

| 檔案 | 用途 |
|---|---|
| `config.ini` | 網站外觀 / 行為開關,改了存檔就生效(要 Push)。分段:`[site]` 標題副標、`[background]` 背景圖與亮度、`[intro]` 開場飛越開關與速度、`[effects]` 螢火蟲與卡片明顯度、`[shop]` 購物車、`[handwriting]` 標題手寫動畫、`[fonts]` 字型。 |
| `config.js` | 讀取 config.ini 的程式(結果放在 `window.SITE_CONFIG`)、載入 Google 字型。 |
| `supabase.js` | 資料庫連線設定:Supabase 網址、**公開** anon key(前端用,可以公開)、`enabled` 開關、GitHub repo 名稱。**service 金鑰絕不能放這裡。** |
| `layout.json` | 版面微調的位移 / 縮放紀錄(目前沒有調整 = `{}`)。用網址 `?edit` 開啟編輯器調整。 |
| `config-editor.html` | 本機的設定與版面編輯器頁面(調螢火蟲、亮度、字型、版面位置)。 |
| `config-editor.bat` | 雙擊啟動本機編輯器:開一個 http://localhost:8137 的小伺服器並打開瀏覽器。 |
| `serve.py` | 上面那個本機伺服器本體;編輯器按「儲存」時直接把結果寫回 config.ini / layout.json。 |
