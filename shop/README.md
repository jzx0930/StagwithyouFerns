# shop · 購物車 / 詢價

| 檔案 | 用途 |
|---|---|
| `shop-config.js` | 賣家設定:`enabled`(目前**關閉**)、Web3Forms 收信 key(前端公開用)、幣別、各植物價格。 |
| `shop.js` | 購物車程式:植物頁「加入購物車」、購物車抽屜、填訂單、送出(寄信走 Web3Forms,同時存一份到資料庫的詢問單,後台「詢問單」分頁看得到)。購物車內容存在瀏覽器。 |

要開啟:`shop-config.js` 的 `enabled: true`,填好價格,`index.html` 的 `shop-config.js?v=` +1,Push。
