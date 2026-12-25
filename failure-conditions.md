# 失敗條件（failure conditions）

每一條都是「什麼情況算錯」，而且有一個小檢查能自動判斷。GitHub Actions（`.github/workflows/failure-conditions.yml`）在每次推送和每個 PR 都會跑全部檢查。

- 本機執行：`npm i --no-save playwright && npx playwright install chromium && node checks/run-all.js`（Chromium 不在預設位置時設 `CHROMIUM_PATH`）。
- 單跑一條：`node checks/FC-W1-route-no-backtrack.js`。
- 格式：`- [通用/專案] 條件｜檢查檔案位置｜日期｜起因`。「通用」＝其他專案也用得到；「專案」＝只適用這個專案。
- 每次修 bug 都要新增一條（見 `CLAUDE.md`）；這個 bug 已經有條件卻沒擋下，就改好那個檢查，不要重複新增。

## 條件

- [專案] **FC-W1** 預設路線不能走回頭路：`route` 裡「A→B→A」的 B 必須是某一站的 `at`（明確的折返站，目前只有消防分隊）、不能有連續重複的點、各站 `at` 要照順序遞增｜`checks/FC-W1-route-no-backtrack.js`｜2026-12-17｜PR #27 的「出發設定」客製化路線會讓路線折返、反向（已被 #28 退回，main 目前只有預設路線，所以檢查驗預設路線；日後若重做自訂路線，要把自訂結果也餵給這個檢查）
- [通用] **FC-W2** 每個彈窗（開場說明 `#intro`、站卡片 `#card`、分享視窗 `#share`）都要有看得到、至少 40×40px、在畫面內的關閉鈕（`.x`／`aria-label="關閉"`），按下去要真的關掉｜`checks/FC-W2-popup-close-and-tablet-width.js`｜2026-12-17｜共用手冊要求「彈跳視窗可按 ×／Esc／點外面關閉」，平板上沒有關閉鈕就卡住
- [通用] **FC-W3** 平板寬 768px（直放 768×1024、橫放 1024×768、820×1180）頁面不能出現橫向捲動，彈窗也不能比螢幕寬｜`checks/FC-W2-popup-close-and-tablet-width.js`（同一支腳本）｜2026-12-17｜平板是老師和學生實際會用的裝置，溢出畫面會讓按鈕按不到
- [專案] **FC-W4** 從第一站一路按「下一站」，每站卡片都要打得開、最後要出現分享圖視窗；「再走一次」要能自己走完全程｜`checks/FC-W4-walk-and-keep.js`｜2026-12-25｜寒假前健檢：以前沒有檢查過「真的走完一圈」
- [通用] **FC-W5** 走過的站（`community-walk-v3`）和放的照片，重新整理後都要還在；舊網址 `?student` 要打得開｜`checks/FC-W4-walk-and-keep.js`（同一支腳本）｜2026-12-25｜學生桌面、班級群組可能還存著舊連結；照片不見老師要重放
