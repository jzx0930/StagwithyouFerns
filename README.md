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
網站(index.html + app.js)先讀資料庫,讀不到就退回讀 data.json
```

---

## 根目錄每個檔案

### 網站本體(會部署)
| 檔案 | 用途 |
|---|---|
| `index.html` | 網站骨架:載入字型、樣式與所有程式;背景層 `#bg`、內容 `#app`、燈箱 `#lightbox`。`<head>` 的 `google-site-verification` 兩行是 Google Search Console 驗證用,**不要刪**。每支 css/js 後面的 `?v=N` 是版本號,改了檔案就把 N +1(不然使用者會卡在舊版)。 |
| `styles.css` | 全站所有樣式與動畫(玻璃卡片、螢火蟲、燈箱、時間軸 3D、爬蟲世界、養護頁…)。 |
| `app.js` | 主程式:大廳、分類牆、植物詳情、時間軸、成長對比、搜尋、燈箱、爬蟲世界、養護提醒、知識庫、關於頁、收藏、競標列表、分享。 |
| `ux.js` | 左下角「EN / 中」介面語言切換(介面文字翻英文,植物內容維持中文)、植物頁的「▶ 幻燈片」。 |
| `intro.js` | 第一次進站的開場:預載 5 個 3D 模型後飛越,落地進大廳。從分享連結(`?id=`)進來會跳過。 |
| `orb.js` | 載入中的點陣光球動畫。 |
| `staghorn-fern.js` | 程式畫出來的 3D 鹿角蕨元件(分類沒有 .glb 模型時的備用封面)。 |
| `layout.js` | 版面微調編輯器(網址加 `?edit` 才出現),設定存在 `config/layout.json`。 |
| `backend.js` | 從 Supabase 資料庫讀全部資料,組成網站要的格式;讀不到時網站退回 data.json。 |
| `auth.js` | Google / Email 登入、判斷是不是管理者、用登入身分呼叫資料庫。 |
| `edit.js` | 管理者的編輯視窗(網站上和後台共用):介紹、來源 · 母株、封面、照片說明、知識庫文章、關於頁、開標。 |
| `social.js` | 瀏覽數、收藏、留言(訪客也能留言)。 |
| `auction.js` | 競標:植物頁的競標區塊、競標列表頁、站內通知。出價一律經資料庫函式判斷。 |
| `admin.html` / `admin.js` | 管理後台(要登入):植物、統計圖、母株照片公開開關、知識庫、關於頁、競標、留言、詢問單、同步收件匣。 |
| `data.json` | 內容主檔:分類、每株植物 / 爬蟲、個體、時間軸照片 ID、母株照片、ID 計數器。由同步程式產生,**不要手動大改**。日記不在這裡(只存在資料庫,可在大廳設成私人)。 |
| `plant-notes.js` | 每一株的介紹文字(361 篇)。網頁上改的會每天寫回這裡。 |
| `knowledge.js` | 知識庫 100 篇公開文章(私人文章只在資料庫)。 |
| `about.js` | 「關於」頁的文字與字型。 |
| `sources.js` | 已清空(來源 · 母株文字改成只存在資料庫、只有管理者看得到);保留空檔讓舊流程不出錯。 |
| `sw.js` | 離線快取(PWA):第二次打開幾乎瞬開、沒網路也能看看過的頁面。 |
| `site.webmanifest` | 「加到主畫面」用的 App 名稱、圖示、顏色。 |
| `sitemap.xml` | 給 Google 的網址清單(531 個),由 `tools/build_share_pages.py` 產生,已在 Search Console 提交。 |

### 說明與筆記
| 檔案 | 用途 |
|---|---|
| `README.md` | 本檔。 |
| `CLAUDE.md` | 給 AI 協作者的專案規則與重點(會推上 GitHub)。 |
| `SKILL.md` | 完整交接文件 + 「開始更新」工作手冊(**只在本機,不推上 GitHub**)。 |
| `note.txt` | 你的隨手筆記。 |
| `.gitignore` | 哪些檔案不要上 GitHub(本機備份、私人資料、暫存…)。 |

## 根目錄每個資料夾
| 資料夾 | 用途 |
|---|---|
| `.github/workflows/` | GitHub 自動化:每日 Drive 同步、push 後對齊資料庫。 |
| `config/` | 網站設定(config.ini)、Supabase 連線、版面微調、本機設定編輯器。 |
| `icon/` | 網站圖示(分頁小圖、手機主畫面圖示)。 |
| `kb-img/` | 知識庫文章裡的插圖。 |
| `models/` | 各分類的 3D 模型(.glb)與封面圖。 |
| `p/` | 每個個體的分享頁(530 頁),讓 LINE / FB / IG 預覽顯示該株照片與介紹。自動產生。 |
| `shop/` | 購物車 / 詢價功能(目前關閉,詢問單仍會存進資料庫)。 |
| `tools/` | 在你電腦或 GitHub Actions 上跑的工具:同步、匯入匯出、備份、分享頁、資料夾整理。 |
| `Docs/` | 計畫書、資料庫 SQL、測試、私人資料來源(**只在本機**)。 |
| `貼文文案/` | 社群貼文草稿與品牌語氣範本(**只在本機**)。 |

---

## 日常怎麼用
- **加植物 / 加照片**:在 Google Drive 放進對應資料夾(規則見 `CLAUDE.md`「Drive 資料夾結構」),隔天自動出現;急的話到後台「同步」分頁按執行。
- **改介紹、來源、封面、文章**:登入後在網站上或後台直接改。
- **改程式**:改完記得 `index.html` 對應的 `?v=N` +1,commit 後在 GitHub Desktop 按 Push。
- **備份私人資料**:雙擊 `tools/backup_private.bat`(或用 `tools/install_backup_schedule.bat` 設每週自動)。
