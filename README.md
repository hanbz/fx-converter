# 匯率換算

手機優先的匯率換算 PWA：選幣別、用內建計算機做四則運算（先乘除後加減），即時換算成另一種貨幣。可安裝到 Android 主畫面，離線時沿用上次的匯率。

## 安裝到 Android

1. 用 Chrome 開啟 `https://<帳號>.github.io/fx-converter/`
2. 點畫面右上角「安裝 App」，或 Chrome 選單 ⋮ →「安裝應用程式」／「加到主畫面」
3. 之後從主畫面圖示開啟，會以全螢幕 App 執行

## 匯率更新規則

- **選擇幣別時**抓一次最新匯率（輸入數字、四則運算、對調幣別都不會連網）
- **開啟 App 時**，若距上次抓取已超過 24 小時，才自動更新一次
- 連不上網路時沿用快取的匯率並顯示時間
- 來源：[ExchangeRate-API 公開端點](https://www.exchangerate-api.com/docs/free)（每日更新），失敗時改用 [fawazahmed0/currency-api](https://github.com/fawazahmed0/exchange-api)
- 匯率僅供參考，與銀行實際買賣價會有價差

## 開發

純靜態檔案，無建置步驟。

```bash
npm test          # 單元測試（node --test）
npm run serve     # http://localhost:8080
```

| 檔案 | 用途 |
|---|---|
| `js/calc.js` | 四則運算輸入規則與解析（不使用 eval） |
| `js/rates.js` | 匯率抓取、快取、24 小時過期判斷、交叉匯率 |
| `js/currencies.js` | 幣別清單與中文名稱 |
| `js/app.js` | 介面互動 |
| `sw.js` | Service worker（離線開啟） |

Service worker 採網路優先：推上新版後，使用者重整一次就會看到；離線時才用快取。新增檔案時記得加進 `sw.js` 的 `SHELL` 清單並把 `VERSION` 加一，離線時才開得起來。

## 部署

使用 GitHub Pages「從分支部署」：repo 的 **Settings → Pages → Build and deployment → Source** 選 **Deploy from a branch**，Branch 選 **main**、資料夾 **/ (root)**，存檔。之後每次推到 `main` 約 1 分鐘內自動更新。
