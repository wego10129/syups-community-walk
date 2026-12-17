// FC-W1 預設路線不能走回頭路（對照 PR #27 的客製化路線：折返、反向都會讓鏡頭和路線帶亂掉）
// 判斷：route 裡「下一點回到上上一點」（A→B→A）的 B，必須是某一站的 at（明確標好的折返站，例如消防分隊）；
//      不可以有連續重複的點；站的 at 要照順序遞增（不能先到後面的站再回頭到前面的站）。
// 用法：node checks/FC-W1-route-no-backtrack.js [data/tour.js 的路徑]
const fs = require('fs'), vm = require('vm'), path = require('path');
const L = require('./lib');
const file = process.argv[2] || path.join(L.ROOT, 'data/tour.js');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
const T = ctx.window.TOUR;
const r = T.route, st = T.stations;
const d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
const turnAt = new Set(st.map(function (s) { return s.at; }));

for (let i = 1; i < r.length; i++) {
  if (d(r[i - 1], r[i]) < 0.01) L.fail('路線第 ' + (i - 1) + '、' + i + ' 點重複');
}
for (let i = 1; i < r.length - 1; i++) {
  if (d(r[i - 1], r[i + 1]) < 0.5 && !turnAt.has(i)) {
    L.fail('路線第 ' + i + ' 點是無故回頭：' + (i - 1) + '→' + i + '→' + (i + 1) + ' 回到同一點，而且它不是任何一站的 at（折返站）');
  }
}
for (let i = 0; i < st.length; i++) {
  if (st[i].at < 0 || st[i].at >= r.length) L.fail(st[i].id + ' 的 at=' + st[i].at + ' 超出路線範圍');
  if (i > 0 && st[i].at <= st[i - 1].at) L.fail('站的順序走回頭：' + st[i - 1].id + '(at ' + st[i - 1].at + ') → ' + st[i].id + '(at ' + st[i].at + ')');
}
L.finish('FC-W1', '預設路線不走回頭路（站依序、只在折返站掉頭）');
