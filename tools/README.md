# tools · 工具

分兩種:**GitHub Actions 自動跑的**(不用管),和**在你電腦上雙擊執行的**(.bat)。

## 自動跑的(GitHub Actions)
| 檔案 | 用途 |
|---|---|
| `sync_swf.py` | 每日同步主程式:讀 Google Drive「植物照片」「爬蟲」→ 更新 `data.json`(新植物 / 新個體發 ID、新照片與影片、刪掉的照片、改名、搬移、共用母株、子編號、入手日、封面…),寫母株 .txt 到資料庫、在後台收件匣發提醒。用服務帳號(`GOOGLE_SA_JSON`)讀不公開的資料夾,並把每張照片 / 影片設成「知道連結的人可檢視」(資料夾、文字檔保持私人);`--publish-all` 每張都重設一次。日記不寫進 data.json,直接讀寫資料庫(私人內容)。**網站上改的東西寫回 Drive**:照片說明 ↔ 照片的「說明」(兩邊都能改,三方比對)、日記文字 → 日期夾 .txt(沒有就寫日期資料夾說明)、來源 · 母株 → 母株夾 .txt(沒有就寫資料夾說明;爬蟲改 .txt 的「來源:」行)— 服務帳號不能新建檔案,只改既有的。**每次同步前先備份**:資料庫的私人資料(和 backup_private 相同的表)寫進雲端硬碟「SWF私人備份/同步備份」的 7 個檔案之一(依星期幾輪流覆寫,舊版本在 Drive 版本紀錄)。**設計圖**(原「溫室」):讀「我的雲端硬碟/設計圖」→ `swf.greenhouse_files`(後台設計圖分頁,同步做縮圖存 `thumb`),裡面的檔案一律收回公開連結;照片公開只限「植物照片」「爬蟲」底下的。 |
| `import_to_supabase.py` | 把 data.json 與內容檔(介紹、知識庫、關於頁)對齊進資料庫;網頁改過還沒寫回的不覆蓋;日記只在資料庫,這裡不寫也不刪。也可在本機用 `import_to_supabase.bat` 跑。 |
| `export_from_supabase.py` | 把網頁 / 後台改過的內容(介紹、知識庫、關於頁、封面、照片說明、母株公開設定)寫回檔案。 |
| `export_content.js` | 把 JS 內容檔轉成 JSON(給匯入程式用)。 |
| `build_share_pages.py` | 產生 `p/` 分享頁與 `sitemap.xml`。 |

## 在你電腦上用的(雙擊 .bat;對應的 .ps1 是實際程式)
| 檔案 | 用途 |
|---|---|
| `backup_private.bat` / `.ps1` | 把只存在資料庫的私人資料(來源 · 母株文字、私人知識庫、留言、詢問單、競標…)備份到 `我的雲端硬碟\SWF私人備份\`,保留最近 20 份。 |
| `install_backup_schedule.bat` | 建立 Windows 排程:每週日 21:00 自動跑上面的備份。 |
| `import_to_supabase.bat` | 手動把檔案內容對齊進資料庫(平常 push 後會自動做)。 |
| `make_mother_folders.bat` / `.ps1` | 在每一株 / 每個個體的 Drive 資料夾裡建好「母株」子資料夾(已存在就跳過)。 |
| `organize_diary.bat` / `.ps1` | 把 Drive「日記-diary」裡散放的照片依日期搬進 `YYYY.MM.DD` 子資料夾。 |
| `fix_quotes.bat` / `.ps1` | 把資料夾名的直引號 `'HYB'` 改成彎引號 `‘HYB’`(先列清單,輸入 Y 才改)。 |
| `optimize_models.bat` / `.ps1` | 壓縮 3D 模型:讀 `models/<屬名>/未壓縮/<屬名>.glb` → 輸出 `models/<屬名>/<屬名>.glb`(需要 Node.js;原始檔要先放回 `未壓縮/`)。 |

> 本機工具的金鑰讀 `..\plantdex\tools\sync_config.json`,**不放在這個專案裡**。
> 2026-12-09 整理:用完的一次性改名 / 匯入腳本、沒用到的光球元件已刪除(需要時可從 Git 歷史找回)。
