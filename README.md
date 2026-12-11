# StagwithyouFerns · 植物照片牆 / 成長紀錄站

網址:https://jzx0930.github.io/StagwithyouFerns/
深色玻璃質感的植物(與爬蟲寵物)成長紀錄網站。照片放在 **Google Drive**,網站只存文字與照片 ID;部署在 **GitHub Pages**,資料庫用 **Supabase**。

> 給接手的人:最完整、最新的交接資訊在本機的 `SKILL.md`(不推上 GitHub);常用重點在 `CLAUDE.md`。
> 每一層資料夾都有自己的 `README.md`,說明裡面每個檔案的用途。

---

## 資料怎麼流動(一張圖看懂)

```
Google Drive「植物照片」「爬蟲」資料夾(放照片、母株 .txt)
        │  每天 03:10 自動(或後台按「同步」)
        ▼
tools/sync_swf.py ──► data.json(植物 / 個體 / 照片 ID)+ p/ 分享頁 + sitemap.xml ──► GitHub(bot commit)
        │                                                                          │ push 後自動
        ▼                                                                          ▼
Supabase 資料庫 ◄──────────── tools/import_to_supabase.py(把檔案內容對齊進資料庫)
        ▲ 網頁 / 後台的編輯(介紹、來源 · 母株、封面、留言、競標…)直接寫進資料庫
        │ 每天 tools/export_from_supabase.py 把網頁改過的內容寫回檔案
        ▼
網站(index.html + js/app.js)先讀資料庫,讀不到就退回讀 data.json
```

---

## 根目錄(只放網站入口與設定)
| 檔案 | 用途 |
|---|---|
| `index.html` | 網站首頁骨架:載入字型、樣式與所有程式;背景層 `#bg`、內容 `#app`、燈箱 `#lightbox`。`<head>` 的 `google-site-verification` 兩行是 Google Search Console 驗證用,**不要刪**。每支 css/js 後面的 `?v=N` 是版本號,改了檔案就把 N +1(不然使用者會卡在舊版)。 |
| `admin.html` | 管理後台頁面(要登入)。 |
| `data.json` | 內容主檔:分類、每株植物 / 爬蟲、個體、時間軸照片 ID、母株照片、ID 計數器。由同步程式產生,**不要手動大改**。日記不在這裡(只存在資料庫)。 |
| `sw.js` | 離線快取(PWA)。必須放在根目錄,才管得到整個網站。 |
| `site.webmanifest` | 「加到主畫面」用的 App 名稱、圖示、顏色。 |
| `sitemap.xml` | 給 Google 的網址清單,由 `tools/build_share_pages.py` 產生。 |
| `README.md` / `CLAUDE.md` | 本檔 / 給 AI 協作者的專案規則。`SKILL.md`(完整交接)只在本機。 |
| `.gitignore` | 哪些檔案不要上 GitHub。 |

## 資料夾
| 資料夾 | 用途 |
|---|---|
| `js/` | 網站程式(主程式、後台、登入、編輯、留言、競標、語言切換、開場動畫…),每支的用途見 `js/README.md`。 |
| `css/` | 全站樣式 `styles.css`。 |
| `content/` | 文字內容:每株介紹 `plant-notes.js`、知識庫 `knowledge.js`、關於頁 `about.js`、`sources.js`(已清空)。網頁上改的會每天寫回這裡。 |
| `config/` | 網站設定(config.ini)、Supabase 連線、版面微調、本機設定編輯器。 |
| `icon/` | 網站圖示。 |
| `kb-img/` | 知識庫文章裡的插圖。 |
| `models/` | 各分類的 3D 模型(.glb)與封面圖。 |
| `p/` | 每個個體的分享頁(自動產生),讓 LINE / FB / IG 預覽顯示該株照片與介紹。 |
| `shop/` | 購物車 / 詢價功能(目前關閉)。 |
| `tools/` | 同步、匯入匯出、備份、分享頁、資料夾整理等工具。 |
| `.github/workflows/` | GitHub 自動化:每日 Drive 同步、push 後對齊資料庫。 |
| `Docs/` | 計畫書、資料庫 SQL、測試、私人資料來源(**只在本機**)。 |
| `貼文文案/` | 社群貼文草稿(**只在本機**)。 |

---

## 日常怎麼用
- **加植物 / 加照片**:在 Google Drive 放進對應資料夾(規則見 `CLAUDE.md`「Drive 資料夾結構」),隔天自動出現;急的話到後台「同步」分頁按執行。
- **改介紹、來源、封面、文章**:登入後在網站上或後台直接改。
- **改程式**:改完記得 `index.html` 對應的 `?v=N` +1,commit 後在 GitHub Desktop 按 Push。
- **備份私人資料**:雙擊 `tools/backup_private.bat`(或用 `tools/install_backup_schedule.bat` 設每週自動)。
