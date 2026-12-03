/* ===== 來源 · 母株 文字 =====
   記錄每株(每個個體)的「來源」與「母株」文字說明,不會被「開始更新」覆蓋。
   格式:PLANT_SOURCES["植物名"]["個體label"] = { source:"來源", mother:"母株" }
   單株(無編號)個體的 label 用空字串 ""。可用 \n 換行。
   母株「照片」不在這裡——放進 Drive 各個體的「母株」資料夾,開始更新會同步顯示。
   改完把 index.html 的 sources.js?v= 數字 +1。
*/
window.PLANT_SOURCES = {
  "天紫玉": {
    "": { source: "Frank Fu(墨栽)2026/03/15", mother: "" }
  },
  "拉根": {
    "": { source: "高宸仔 2026/08/01", mother: "" }
  },
  "烏羽玉": {
    "": { source: "大漠園藝", mother: "" }
  },
  "疣仙人": {
    "": { source: "Frank Fu(墨栽)2026/03/15", mother: "" }
  },
  "翠冠玉": {
    "#01": { source: "與Scotty Liu 購買", mother: "" },
    "#02": { source: "大漠園藝", mother: "" }
  },
  "銀冠玉": {
    "#01": { source: "Ma Ya Han 2026/05/25", mother: "" },
    "#02": { source: "Lai Jonathan 2026/05/26", mother: "" },
    "#03": { source: "Hui Chuan Shin 2026/03/18", mother: "" },
    "#04": { source: "Cactaceae Hsu 2026/10/12", mother: "" },
    "#05": { source: "楊宗錡 2026/11/16", mother: "" },
    "#06": { source: "葉小葵 2026/08/31", mother: "" },
    "#07": { source: "Cactaceae Hsu 2026/9/7", mother: "" }
  },
  "黑刺鳳頭": {
    "": { source: "高宸仔 2026/08/01", mother: "" }
  },
};
