// FC-W2 每個彈窗（開場說明、站卡片、分享視窗）都要有可按的關閉鈕，按了要關得掉
// FC-W3 平板寬 768px（直放、橫放）頁面不能橫向捲動，彈窗也不能比螢幕寬
const path = require('path');
const L = require('./lib'), P = require('./popups');
const URL = 'file://' + path.join(L.ROOT, 'index.html');
const VIEWPORTS = [{ width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 820, height: 1180 }];

(async function () {
  const browser = await L.launch();
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: vp });
    if (process.env.SLOW) { // 本機模擬慢機器：CPU 降速（例如 SLOW=6）
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
    }
    const errs = [];
    page.on('pageerror', function (e) { errs.push(String(e)); });
    await page.goto(URL);
    page.setDefaultTimeout(90000);
    await page.waitForSelector('#intro.show', { timeout: 90000 });
    await P.checkPopup(page, L, '開場說明 #intro', '#intro', '#introBox', vp);
    await page.click('#goBtn');
    await page.waitForSelector('#card.show', { timeout: 90000 });
    await P.checkPopup(page, L, '站卡片 #card', '#card', '#sheet', vp);
    await page.click('#menuBtn');
    await page.click('#shareMenuBtn');
    await page.waitForSelector('#share.show', { timeout: 90000 });
    await P.checkPopup(page, L, '分享視窗 #share', '#share', '#shareBox', vp);
    const over = await page.evaluate(function () { return document.documentElement.scrollWidth - innerWidth; });
    if (over > 0) L.fail(vp.width + '×' + vp.height + ' 出現橫向捲動（多了 ' + over + 'px）');
    errs.forEach(function (e) { L.fail('頁面 JS 錯誤：' + e); });
    await page.close();
  }
  await browser.close();
  L.finish('FC-W2/W3', '彈窗有關閉鈕、平板寬度不橫向捲動');
})().catch(function (e) { console.error(e); process.exit(1); });
