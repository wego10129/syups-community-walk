// FC-W4 用平板從第一站按到最後一站，每站卡片都要打得開，最後要能做分享圖；「再走一次」要能自己走完
// FC-W5 走過的站、放的照片，重新整理後都還在；舊的 ?student 網址要打得開
// 做法：本機小伺服器＋假時鐘快轉；3D 畫面不真的畫出來（其他程式照跑），所以很快。網站檔案不會被改到。
const http = require('http'), fs = require('fs'), path = require('path');
const L = require('./lib');
const TYPE = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg'};
const NODRAW = '\n;(function () { var R = THREE.WebGLRenderer; THREE.WebGLRenderer = function (o) { var r = new R(o); r.render = function () {}; return r; }; })();';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

(async function () {
  const srv = http.createServer(function (q, r) {
    const p = path.join(L.ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (p.indexOf(L.ROOT) !== 0 || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    let b = fs.readFileSync(p);
    if (/three[^/]*\.js$/.test(p)) b = Buffer.concat([b, Buffer.from(NODRAW)]);
    r.writeHead(200, {'Content-Type': TYPE[path.extname(p)] || 'application/octet-stream'}); r.end(b);
  });
  await new Promise(function (ok) { srv.listen(0, '127.0.0.1', ok); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/', browser = await L.launch();

  async function open(ctx, errs, q) {
    const pg = await ctx.newPage();
    pg.on('pageerror', function (e) { errs.push(e.message); });
    await pg.clock.install();
    await pg.goto(url + (q || ''));
    await pg.waitForFunction('window.__walk', null, {timeout: 30000});
    await pg.clock.runFor(800);
    return pg;
  }
  const until = async function (pg, cond, sec) { for (let i = 0; i < sec * 2; i++) { if (await pg.evaluate(cond)) return true; await pg.clock.runFor(500); } return false; };
  const CARD = "document.getElementById('card').classList.contains('show')", SHARE = "document.getElementById('share').classList.contains('show')";

  // 一站一站走：每站按「下一站」
  const walk = async function () {
    const errs = [], ctx = await browser.newContext({viewport: {width: 1024, height: 768}}), pg = await open(ctx, errs);
    await pg.evaluate("document.querySelector('#introBox .x').click()");
    const n = await pg.evaluate('TOUR.stations.length');
    await pg.evaluate("document.getElementById('goBtn').click()");
    for (let k = 0; k < n; k++) {
      if (!(await until(pg, '__walk.state.at === ' + k + ' && ' + CARD, 60))) { L.fail('第 ' + (k + 1) + ' 站走不到，或卡片沒打開'); break; }
      const name = await pg.evaluate('TOUR.stations[' + k + '].name'), t = await pg.evaluate("document.querySelector('#sheet h2').textContent");
      if (!t.replace(/[ㄅ-ㄩˊˇˋ˙\s]/g, '').includes(name.replace(/\s/g, '')[0])) L.fail('第 ' + (k + 1) + ' 站卡片不是「' + name + '」');
      if (k === 1) {   // 第 2 站放一張照片
        const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.evaluate("document.querySelector('.emptyPhoto').click()")]);
        await fc.setFiles({name: 'a.png', mimeType: 'image/png', buffer: PNG});
        for (let i = 0; i < 40 && !(await pg.evaluate("!!document.querySelector('.bigPhoto')")); i++) { await pg.clock.runFor(200); await new Promise(function (r) { setTimeout(r, 50); }); }
        if (!(await pg.evaluate("!!document.querySelector('.bigPhoto')"))) L.fail('第 2 站選了照片，卡片上沒有出現');
      }
      await pg.evaluate("document.querySelector('#sheet .foot .btn').click()");
    }
    if (!(await until(pg, SHARE, 10))) L.fail('走完最後一站，沒有打開分享圖視窗');
    const before = await pg.evaluate("localStorage.getItem('community-walk-v3')");
    if (!before || Object.keys(JSON.parse(before).visited).length !== n) L.fail('走完了，紀錄裡卻不是 ' + n + ' 站都走過');
    await pg.reload(); await pg.waitForFunction('window.__walk'); await pg.clock.runFor(800);
    if (await pg.evaluate("localStorage.getItem('community-walk-v3')") !== before) L.fail('重新整理後，走過的站變了');
    await pg.evaluate('__walk.openStation(1)');
    for (let i = 0; i < 40 && !(await pg.evaluate("!!document.querySelector('.bigPhoto')")); i++) { await new Promise(function (r) { setTimeout(r, 50); }); await pg.evaluate('__walk.openStation(1)'); }
    if (!(await pg.evaluate("!!document.querySelector('.bigPhoto')"))) L.fail('重新整理後，第 2 站的照片不見了');
    errs.forEach(function (e) { L.fail('走路時程式錯誤：' + e); });
    await ctx.close();
  };
  // 「再走一次」自動導覽；順便用舊網址 ?student 打開
  const tour = async function () {
    const errs = [], ctx = await browser.newContext({viewport: {width: 1024, height: 768}}), pg = await open(ctx, errs, '?student');
    await pg.evaluate('__walk.startTour()');
    const n = await pg.evaluate('TOUR.stations.length');
    if (!(await until(pg, '!__walk.tour.on', 60 * n))) L.fail('「再走一次」沒有自己走完（停在第 ' + (await pg.evaluate('__walk.tour.k') + 1) + ' 站）');
    else if (await pg.evaluate('__walk.state.at') !== n - 1) L.fail('「再走一次」結束時不在最後一站');
    errs.forEach(function (e) { L.fail('再走一次時程式錯誤：' + e); });
    await ctx.close();
  };
  await Promise.all([walk(), tour()]);
  await browser.close(); srv.close();
  L.finish('FC-W4/W5', '每一站都走得到、照片和紀錄還在、自動導覽走得完');
})().catch(function (e) { console.error(e); process.exit(1); });
