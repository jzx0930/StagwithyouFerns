# StagwithyouFerns — 植物照片牆 / 成長紀錄站

深色玻璃質感的植物成長紀錄靜態網站,部署在 GitHub Pages。照片放 Google Drive,網站只存文字與照片 ID。

> **完整、最新的交接資訊一律以 `SKILL.md` 為準**(目錄、功能、data.json 欄位、命名規則、個體 ID、「開始更新」流程、當前版本號)。本檔只放最常用的重點;兩者衝突時以 SKILL.md 為準。**每次改專案都要同步更新 SKILL.md(§3 目錄、§4 功能、§10 版本/規模)。**

## 檔案一覽

> 2026-12-11 起目錄:網站程式在 `js/`、樣式在 `css/`、文字內容(plant-notes / knowledge / about / sources)在 `content/`;根目錄只剩 index.html、admin.html、data.json、sw.js、sitemap.xml、site.webmanifest 與說明檔。下面提到的 app.js 等檔名都在這些資料夾裡。

- `index.html` 骨架(`<head>` 的 `google-site-verification` meta 是 Google Search Console 驗證用,**不要刪**);各 css/js 用 `?v=N` 快取破壞(**改哪支就把它的 N +1**,目前 `styles.css?v=111`、`app.js?v=131`,其餘見 SKILL §10)。
- `app.js` 主程式(IIFE、免框架):大廳 / 分類牆(鹿角蕨 18 原種圖鑑、日記一日一卡)/ 詳情(個體下拉 + 來源·母株 + 時間軸)/ 關於 / 知識庫 / 搜尋(含 ID)/ `?id=` 深連結。
- `styles.css` 全部樣式。
- `data.json` 內容主檔(由 Drive「開始更新」產生)。**日記不在 data.json**(2026-12-09 起只存在資料庫,每日同步直接讀寫;公開 / 私人由大廳日記入口的開關決定,`swf.settings.diary_public`,swf_011);**絕不再把日記內容寫進任何會推上庫的檔案**。
- `plant-notes.js`、`knowledge.js` 是「需要才載」:版本號寫在 index.html 的 `window.SWF_LAZY`(改這兩個檔就改那裡的 v)。分享頁 `p/<個體 ID>.html` + `sitemap.xml` 由 `tools/build_share_pages.py` 產生(每日同步自動跑)。
- 手寫內容檔(Drive 同步不覆蓋):`plant-notes.js`(每株介紹)、`about.js`(關於頁)、`knowledge.js`(知識庫)。**來源 · 母株的文字只有管理者看得到**:只存在資料庫 `swf.sources`(網站填的 `source/mother` + Drive 母株夾 .txt 由同步寫入的 `drive_source/drive_mother`),`sources.js` 已清空、data.json 不再有 `motherInfo`;**絕不再把來源文字寫進任何會推上庫的檔案**。
- 知識庫內文語法(app.js `kbBodyHTML`):`# 小標`、`• 條列`、`| 欄 | 欄 |` 表格(連續的 | 行同一張表,第一行表頭)、`!note / !good / !bad 文字` 提示框、行內 `**粗體**`、`[[標籤]]`;連續兩行 `!img` 並排。
- 知識庫內文插圖:body 寫 `'!img kb-img/檔名.jpg?v=N|圖說'`,圖檔放 `kb-img/`(要推上庫)。第三方內容改寫不照抄、使用者不要文字出處。Mingo Plants(`@mingo_plants`)是使用者自己的帳號,其影片截圖可去浮水印。
- 動態化(進行中):`config/supabase.js`(`SWF_BACKEND.enabled` 開關)+ `backend.js` 從 Supabase `swf` schema 讀資料,失敗退回 data.json;push 後 Action 自動跑 `tools/import_to_supabase.py` 對齊資料庫;`tools/sync_swf.py` + `.github/workflows/sync.yml` 自動讀 Drive 更新 data.json(bot 會 commit,改檔前先 pull);計畫與步驟在 `Docs/`(不推上庫)。**service_role 金鑰絕不進 repo。** 過渡期 data.json 與 JS 內容檔仍要照常維護。 管理後台:`admin.html`(登入後編輯介紹/來源·母株/封面/知識庫(含排序)/關於頁、詢問單、收件匣)與網站內的編輯按鈕(`auth.js`、`edit.js`);網頁改過的列 `web_edited=true`,匯入不覆蓋,每日 `tools/export_from_supabase.py` 寫回檔案(knowledge.js、sources.js、about.js 會整檔重產;照片說明寫回 data.json 各張照片的 timeline `note`)。**改檔前先 pull;使用者可能在網頁改過的內容以網頁為準。** **照片日期以拍攝時間(EXIF)為準**,每次同步把植物照片、爬蟲底下**所有照片 / 影片**檔名統一成 `2026.11.02_20.34.11.jpg`(拍攝時間 → 檔名日期時間 → 同日上傳時間或 00 00 00;副檔名小寫);沒有拍攝時間、檔名也沒日期 → 收件匣「沒有拍攝時間」。**同步時也寫回 Drive**:照片說明 ↔ 照片的 Drive「說明」、日記文字 → 日期夾 .txt / 資料夾說明、來源 · 母株 → 母株夾 .txt / 資料夾說明(服務帳號不能新建檔案,只改既有的)。**設計圖**(原「溫室」):Drive「我的雲端硬碟/設計圖」(子夾 溫室電路圖 / 溫室架構圖 / 網站架構)→ 後台「設計圖」分頁(`swf.greenhouse_files`,只有管理者讀;縮圖由同步做好存 `thumb`,swf_015),檔案絕不公開。網站架構圖的原始程式在 `Docs/architecture/`(改了網站架構就重畫、換掉 Drive 裡的圖)。 **私人知識庫**:文章/分類 `admin_only=true`,只存在資料庫、只有登入的管理者讀得到;**私人內容絕不寫進 knowledge.js 或任何會推上庫的檔案**(來源檔放 `Docs/private/`),匯入不覆蓋、匯出會排除。
- 互動(第 3 階段):`social.js`(瀏覽數 `swf.add_view()`、收藏 `swf.favorites`、留言 `swf.comments` / 讀 `swf.comments_public`,**沒登入也能以「訪客」留言**;詳情頁的收藏鈕與留言區自己管 DOM,app.js 只呼叫 `barHTML/commentsHTML/mount`);`shop/shop.js` 送單時同時寫 `swf.inquiries`(寄信仍走 Web3Forms);後台有「留言」「詢問單」分頁。權限全靠資料庫 RLS,前端不做信任判斷。
- 競標:`auction.js`(以**個體**為單位;植物頁的競標區塊、競標列表頁、站內通知)+ `edit.js` 的開標視窗 + 後台「競標」分頁。**出價只能經過資料庫函式 `swf.place_bid()`**(金額、時間、直購、結標前 5 分鐘自動延長都在資料庫判斷);訪客只讀 view `auctions_public` / `bids_public`(不含帳號 ID 與 Email);出價者 Email 只有管理者用 `swf.auction_bidders()` 讀得到。網站不收款。
- **爬蟲世界**:Drive「我的雲端硬碟/爬蟲」(和植物照片分開)每個資料夾一筆:`名字-品種` = 已擁有、只有品種 = 目標(`wish`);照片直接放資料夾;`紀錄.txt`(每隻一份,2026-12-15 建好)寫 `入手:日期`、`來源:…`(私人)、`日期 120g 8.5cm`(成長曲線);**體重 / 背甲長寫在照片說明**(例「體重 120g 背甲 8.5cm」,日期 = 照片日期),同步畫進成長曲線並自動加進 紀錄.txt;檔名不再讀體重。data.json 用 plants、`category: '爬蟲'`、ID `RP-`;資料庫 `plants.extra`(swf_009)。大廳有入口,`view = 'reptiles'`。細節見 SKILL。
- `ux.js`:左下角 EN/中(介面文字翻譯字典 `EN`,內容不翻)、詳情頁幻燈片 `SWFUX.slideshow`;新介面文字要補英文(淺色主題、橫式時間軸依使用者要求已移除)。成長時間軸捲動有 3D 效果(app.js `tl3d`)。養護提醒頁 `view='care'`(app.js `CARE` 表)。
- `sw.js` 離線快取(有 `?v=` 的 js/css 快取優先 → **改檔一定要 +1 版號**;改快取規則把 sw.js 的 VERSION +1)。`tools/backup_private.bat` 備份只存在資料庫的私人資料到使用者自己的雲端硬碟(`install_backup_schedule.bat` 每週自動);**每次同步(手動 / 自動)開始前也會備份一次**到「私人資料/SWF私人備份/同步備份/同步備份-N-週X.json」(7 個檔案依星期幾輪流覆寫,服務帳號不能新建檔案)。**知識庫備份**:每次同步把網站知識庫全部文章(含私人)寫進 Drive「我的雲端硬碟/私人資料/知識庫備份」的 `知識庫文章.md`(好讀)與 `知識庫文章.json`(可還原),內容有變才覆寫;「私人資料」是使用者自己的私人資料夾,只有「知識庫備份」子夾分享給服務帳號。
- `staghorn-fern.js`、`orb.js`、`intro.js`、`layout.js`、`config/`、`shop/`、`models/<屬名>/<屬名>.glb`。
- `貼文文案/` 社群貼文:**寫文案一律存成這裡的 .txt**(圖也放同夾),語氣與結構照 `_品牌語氣範本.txt`(夜色沉靜、emoji 只收尾一個、`中文 · 學名｜產地`、簽名「…慢慢長。🌙 — StagwithyouFerns」)。不推上庫。
- `tools/` 同步 / 匯入匯出 / 分享頁(Actions 跑)與使用者電腦上的 bat(備份、母株夾、日記整理、引號修正、模型壓縮)。**每一層資料夾都有 README.md** 說明每個檔案;新增檔案時順手更新該層 README。

## data.json 重點

```json
{ "categories": [ { "name": "鹿角蕨Platycerium", "cover": "", "model": true } ],
  "plants": [{ "name": "奧銀", "pid": "PL-015", "latin": "Platycerium veitchii ‘Auburn River’",
    "category": "鹿角蕨", "date": "2026.07.07", "cover": "<Drive ID>", "coverLocked": true,
    "fid": "<Drive 植物資料夾 ID>",
    "individuals": [{ "id": "PL-015-008", "label": "#08", "name": "Jacksonii", "cover": "<ID>",
      "mother": ["<ID>"], "motherInfo": { "source": "", "mother": "" },
      "timeline": [ { "date": "2026.10.24", "tag": "#08", "note": "", "photo": "<ID>" } ] }] }],
  "_ids": { "codes": {}, "counters": {}, "speciesSlots": {}, "speciesNext": {} } }
```
- `category` 只填中文;`latin` 存**全屬名**、種小名小寫、品種名彎引號 `‘ ’`;`date` 一律 `YYYY.MM.DD`。
- 個體 ID `分類碼-植物序號-個體序號`(各 3 碼),發出後永不更改/重用;併株後的舊號記在 `_ids.retired`(規則見 SKILL §10b)。
- `fid` = 該株的 Drive 資料夾 ID(每株都有,網站不用),同步時靠它對應植物。
- 照片須 Drive「知道連結的任何人/檢視者」(服務帳號模式由同步程式逐張設定;資料夾與 .txt 保持私人,見 SKILL §10);`driveImg()` → `lh3.googleusercontent.com/d/<ID>=w<寬>`。

## Drive 資料夾結構(2026-11 起)

`植物照片/分類(中文-屬或科)/[屬名夾]/植物(中文-屬縮寫 種小名 ‘品種’ (標記))/#NN-暱稱/母株/`(個體夾可用子編號 `#03-1`、`#03-2`,各自是獨立個體,子編號後可直接接暱稱 `#07-1錦`;改編號或互換編號(#01 ↔ #03)時個體跟著資料夾走,ID、照片、說明、來源 · 母株文字都不變(data.json 個體的 `folder` = 個體夾 Drive ID);空的 `#NN` 夾也會建立個體並發號,網站先顯示,照片之後再補;Drive 刪掉的照片同步後網站也移除;個體夾 / 日記 / 爬蟲夾也可放**影片**,檔名日期同照片,時間軸節點標 `video: true`,網站用 Drive 播放器播、不當封面,資料庫 `photos.is_video`)
- 混屬分類(仙人掌/大戟/塊根/多肉/觀葉/食蟲植物)多一層**屬名夾**(純拉丁);鹿角蕨/棒槌/龍舌蘭無屬名夾。
- `母株/` 夾:照片 → `mother`(放在植物夾、和 `#NN` 並排的 = **共用母株**,個體自己沒有母株夾時顯示它;個體夾裡的母株夾優先;子編號 `#03-2`~ 沒有母株照時用同組 `#03-1` 的),`.txt` → 資料庫 `swf.sources.drive_*`(私人,不進 data.json)(每株 / 每個個體的母株夾可用 `tools/make_mother_folders.bat` 一次建好);**母株照片預設不公開**,個體的 `motherPublic`(資料庫 `individuals.mother_public`)為 true 才給訪客看,在後台「母株照片」分頁切換;`日記-diary/YYYY.MM.DD/`:照片 + `.txt`(當日文字)。
- Drive 連接器 `update_file` 可直接改名/搬移;**對應植物一律用資料夾 ID(data.json `fid`)**,勿只靠名稱解析(會重複建株)。
- `植物照片/` 根目錄:(`知識庫素材/`、`文案/` 2026-12-17 已搬到「我的雲端硬碟/私人資料」;私人資料另有 `播胞/` 播孢子紀錄,同步不碰)`介質/` = 知識庫「介質介紹」的照片(每種介質一個子夾,夾名=該篇 `short`;取子夾最新一張圖 ID 填進對應 `media-*` 的 `img`,子夾 ID 見 SKILL);`素材/`、`文案/`、`StagwithyourFerns_Seasonal_TimeSet/` 一律忽略。

## 「開始更新」

使用者說「開始更新」→ 依 `SKILL.md` 附錄 A 執行(以照片 ID 集合比對偵測新照片,不信任上次同步日期;日記逐夾比對;發 ID;補 plant-notes;更新 SKILL;給 commit 訊息)。

## 驗證習慣

1. `data.json`:`json.load` 驗證;`json.dump(indent=2, ensure_ascii=False)`。
2. JS:`node --check app.js`(及改過的內容檔);掛載點偶爾截斷大檔寫入,改完必檢查。
3. 燈箱:務必保留 `.lightbox[hidden]{display:none}`;縮放/拖曳是燈箱自己用 transform 做(`.lightbox{touch-action:none}` 擋掉整頁縮放),不要改回整頁縮放。換頁一律走 `go()`(會寫瀏覽紀錄,手機返回鍵回上一頁)。使用者回報白畫面先請 Ctrl+Shift+R。
4. **改完由 Claude 直接 commit**(使用者只按 Push):只 `git add` 這次自己改到的檔案(不要 `add -A`——`note.txt`、`名稱.txt`、`tools/` 舊腳本、`data.json` 在沙箱裡會因換行符號顯示成已修改,不是真的變更),`git add` 與 commit **都要**加 `-c core.autocrlf=true`(`git -c core.autocrlf=true add …`;add 沒加會把 CRLF 存進庫,data.json 會整檔衝突——2026-12-09 發生過),commit 用 `git -c core.autocrlf=true -c user.name=… -c user.email=…`(沿用使用者上一筆 commit 的作者);不要 push、不要動 `models/`(LFS)。commit 失敗時才改給兩個可複製的程式碼區塊(Summary / Description)。
