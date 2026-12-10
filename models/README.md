# models · 3D 模型

大廳分類卡、分類頁上方、開場飛越用的可旋轉 3D 模型。每個分類一個資料夾,**資料夾名 = 屬名**(和 data.json 分類名「中文+屬名」的屬名一樣)。

| 資料夾 | 分類 |
|---|---|
| `Agave/` | 龍舌蘭 |
| `Cactaceae/` | 仙人掌 |
| `Caudex/` | 塊根 |
| `Euphorbiaceae/` | 大戟 |
| `Foliage/` | 觀葉 |
| `Pachypodium/` | 棒槌 |
| `Platycerium/` | 鹿角蕨 |
| `Succulent/` | 多肉 |
| `diary/` | 日記 |
| `Carnivorous/` | 食蟲植物(Sketchfab「carnivorous plant」by fatimasattar,CC BY 4.0,網站分類頁有標註作者)|

每個資料夾裡:
- `<屬名>.glb` — 網站載入的 3D 模型(已壓縮,約 0.6~2MB)。
- `<屬名>-poster.webp` — 模型載入前先顯示的封面圖。

## 換模型 / 加新分類
1. 用圖片轉 3D 服務(Meshy、Tripo3D、Hunyuan3D…)匯出 **GLB**。
2. 壓縮到 **2MB 以下**最好(最多 15MB):可把原始檔放到 `models/<屬名>/未壓縮/<屬名>.glb` 再跑 `tools/optimize_models.bat`(需要 Node.js),會輸出到 `models/<屬名>/<屬名>.glb`。
3. data.json 該分類 `"model": true`,Push。

> `.glb` 用 Git LFS 存放;原始大檔(`未壓縮/`)不要上 GitHub(已在 .gitignore)。2026-12-09 整理時,未壓縮原始檔與 png 封面已依使用者同意刪除。2026-12-10 清理 Git 歷史時,舊版與未壓縮的 .glb 也從歷史移除(GitHub 推送一次超過約 25MB 會斷線);原始檔只剩使用者電腦上的備份 `Docs/backup_before_history_rewrite_2026-12-10.bundle`(用 `git clone` 該檔即可取回)。
