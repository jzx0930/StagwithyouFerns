# .github/workflows · GitHub 自動化

GitHub Actions 會依這兩個檔案在雲端自動跑程式。需要的金鑰都放在 repo 的 **Settings → Secrets**(`GOOGLE_API_KEY`、`SUPABASE_URL`、`SUPABASE_SERVICE_KEY`),**不會出現在檔案裡**。

| 檔案 | 什麼時候跑 | 做什麼 |
|---|---|---|
| `sync.yml` | 每天台灣時間 03:10;或後台「同步」分頁 → 到 GitHub 按 Run workflow | ① 把網頁 / 後台改過的內容寫回檔案(`export_from_supabase.py`)② 讀 Google Drive「植物照片」「爬蟲」更新 `data.json`(`sync_swf.py`)③ 重建分享頁 `p/` 與 `sitemap.xml`(`build_share_pages.py`)④ 檢查檔案格式 ⑤ 由 swf-sync-bot commit 並 push ⑥ 對齊資料庫 |
| `import.yml` | 每次 push 且內容檔(data.json、plant-notes.js、knowledge.js…)有變 | 把檔案內容對齊進 Supabase 資料庫(`import_to_supabase.py`);網頁上改過、還沒寫回的內容不會被蓋掉 |

> 為什麼 `.github/` 這層沒有 README:GitHub 會把 `.github/README.md` 當成整個專案首頁的說明,蓋掉根目錄的 README,所以說明放在這裡。
