// 彈窗共用檢查：開著的時候要有看得到、夠大、在畫面內的關閉鈕，按下去真的會關。
async function checkPopup(page, L, name, popSel, boxSel, vp) {
  const tag = name + '（' + vp.width + '×' + vp.height + '）';
  // 等進場動畫真的跑完再量位置（CI 機器沒有顯示卡，3D 頁面很慢，不能只等固定秒數）
  await page.evaluate(function () { return Promise.all(document.getAnimations().map(function (a) { return a.finished.catch(function () {}); })); });
  await page.waitForTimeout(300);
  const state = await page.evaluate(function (a) {
    const pop = document.querySelector(a.popSel);
    if (!pop || getComputedStyle(pop).display === 'none') return { open: false };
    const x = pop.querySelector('.x, [aria-label="關閉"]');
    const r = x && x.getBoundingClientRect();
    const b = document.querySelector(a.boxSel).getBoundingClientRect();
    return { open: true, hasX: !!x, w: r && r.width, h: r && r.height, inView: !!r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
             boxRight: b.right, boxLeft: b.left };
  }, { popSel: popSel, boxSel: boxSel });
  if (!state.open) { L.fail(tag + ' 沒有打開，無法檢查'); return; }
  if (!state.hasX) { L.fail(tag + ' 沒有關閉鈕（.x / aria-label=關閉）'); return; }
  if (state.w < 40 || state.h < 40) L.fail(tag + ' 關閉鈕太小（' + Math.round(state.w) + '×' + Math.round(state.h) + '，手指要按得到至少 40px）');
  if (!state.inView) L.fail(tag + ' 關閉鈕跑到畫面外');
  if (state.boxRight > vp.width + 1 || state.boxLeft < -1) L.fail(tag + ' 視窗超出畫面寬度');
  try {
    await page.click(popSel + ' .x, ' + popSel + ' [aria-label="關閉"]', { timeout: 20000 });
  } catch (e) {
    L.fail(tag + ' 關閉鈕看不到或按不到');
    await page.keyboard.press('Escape'); // 讓後面的檢查還能繼續
    await page.waitForTimeout(400);
    return;
  }
  await page.waitForTimeout(400);
  const closed = await page.evaluate(function (s) { return getComputedStyle(document.querySelector(s)).display === 'none'; }, popSel);
  if (!closed) L.fail(tag + ' 按關閉鈕後沒有關掉');
}
module.exports = { checkPopup: checkPopup };
