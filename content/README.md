# content · 文字內容

網站上的文字內容。登入後在網站 / 後台改的,每天同步時會寫回這裡(`tools/export_from_supabase.py`);push 後也會自動對齊進資料庫。

| 檔案 | 用途 |
|---|---|
| `plant-notes.js` | 每一株的介紹文字,key = 植物中文名(要和 data.json 的 name 一致)。需要時才載入(index.html 的 `window.SWF_LAZY`,改了要把那裡的 v +1)。 |
| `knowledge.js` | 知識庫公開文章(私人文章只在資料庫,**絕不寫進這裡**)。需要時才載入(同上)。 |
| `about.js` | 「關於」頁的文字與字型。 |
| `sources.js` | 已清空:來源 · 母株文字只存在資料庫、只有管理者看得到。保留空檔讓舊流程不出錯,**不要再把來源文字寫進來**。 |
