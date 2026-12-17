// 失敗條件檢查的共用小工具。每個檢查檔都是獨立的 node 腳本：通過 exit 0、失敗 exit 1。
// 瀏覽器檢查用 Playwright；本機若 Chromium 不在預設位置，設環境變數 CHROMIUM_PATH。
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let problems = [];
function fail(msg) { problems.push(msg); }

function finish(id, title) {
  if (problems.length) {
    console.error('✗ ' + id + ' ' + title);
    problems.forEach(function (p) { console.error('    - ' + p); });
    process.exit(1);
  }
  console.log('✓ ' + id + ' ' + title);
}

async function launch() {
  let pw;
  try { pw = require('playwright'); }
  catch (e) { pw = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
  const opts = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {};
  return pw.chromium.launch(opts);
}

module.exports = { ROOT: ROOT, fail: fail, finish: finish, launch: launch };
