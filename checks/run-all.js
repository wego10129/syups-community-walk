// 依序跑 checks/ 裡所有 FC-*.js；任何一個失敗就整體失敗（但每個都會跑完，一次看到全部問題）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const files = fs.readdirSync(__dirname).filter(function (f) { return /^FC-.*\.js$/.test(f); }).sort();
let bad = 0;
files.forEach(function (f) {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) bad++;
});
console.log('\n' + (files.length - bad) + '/' + files.length + ' 項通過');
process.exit(bad ? 1 : 0);
