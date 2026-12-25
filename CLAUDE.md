# syups-community-walk 專案規則

## 這是什麼
二年級社區踏查 3D 互動地圖（GitHub Pages、Three.js）。功能說明見 `README.md`，給其他學校的提示詞範本在 `prompt/`。

## 共用開發手冊（開工前先讀）
所有專案共用一份「工具開發手冊」：https://github.com/wego10129/dev-handbook（`工具開發手冊.md`）。
- 開工前先讀，特別是第三節「UI 預設」和第九節「靜態網頁的做法與踩過的坑」，直接做進去，不用等老師提醒。
- 讀不到時（repo 沒有加進這次工作階段），先用 add_repo 加入 wego10129/dev-handbook；還是不行就告訴老師。
- 收工時，換一個工具也用得到的新經驗補進手冊（另開 PR）；只跟這個專案有關的細節留在這個 repo 的 handoff。

## 失敗條件與自動檢查（使用者要求，每次修 bug 都要做）
- **每次修 bug，都要在 `failure-conditions.md` 新增一條失敗條件，並加一個能擋下同樣錯誤的檢查。**
- 條件要寫成能自動判斷對錯的一句話（好：「平板寬 768px 不能橫向捲動」；壞：「路線要合理」）。格式：`- [通用/專案] 條件｜檢查檔案位置｜日期｜起因`。
- 檢查放在 `checks/FC-*.js`（一條條件一個小檢查，通過 exit 0、失敗 exit 1），共用小工具在 `checks/lib.js`、`checks/popups.js`。`checks/run-all.js` 會跑全部。
- GitHub Actions `.github/workflows/failure-conditions.yml` 在每次推送和 PR 都會執行 `node checks/run-all.js`；新檔案只要命名成 `FC-*.js` 就會自動被跑到，不用改 workflow。
- 加檢查後，要先讓它在錯誤重現時真的失敗一次（故意弄壞再還原），確認擋得住。
- 這個 bug 已經有條件卻沒擋下：改好那個檢查，不要重複新增。檢查裡不放學生個資或真實帳號。
- 動手修 bug 之前，先讀 `failure-conditions.md`，避免改完又踩到舊的錯。
