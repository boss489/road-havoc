import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const url = process.env.BASE_URL || 'https://boss489.github.io/road-havoc/';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor:2, isMobile: true, hasTouch: true });
const page = await context.newPage(), errors = [], failedResponses = [];
const report = { url, browser: browser.version(), viewport: '390x844', checks: [], errors, failedResponses };
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => { if (response.status() >= 400) failedResponses.push({ url: response.url(), status: response.status() }); });
await mkdir('artifacts/screenshots', { recursive: true });
try {
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  await page.getByRole('button', { name: '빠른 경기', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.equal(await page.evaluate(() => typeof window.__havoc), 'undefined');
  await page.screenshot({ path: 'artifacts/screenshots/19-live-mobile-home.png' });
  report.checks.push('Public HTTPS home, mobile layout and production build');

  await page.getByRole('button', { name: 'GARAGE', exact: true }).tap();
  assert.equal(await page.locator('.car-tile').count(), 8);
  await page.waitForFunction(() => { const image = document.querySelector('.showcase-car'); return image?.complete && image.naturalWidth === 256 && image.naturalHeight === 512; });
  await page.getByRole('button', { name: '성능 · 외형 튜닝' }).tap();
  await page.locator('[data-part="engine"]').tap();
  await page.waitForFunction(() => document.querySelector('.upgrade-row small')?.textContent === 'LEVEL 1 / 10');
  await page.reload();
  await page.getByRole('button', { name: 'GARAGE', exact: true }).tap();
  await page.getByRole('button', { name: '성능 · 외형 튜닝' }).tap();
  assert.equal(await page.locator('.upgrade-row small').first().textContent(), 'LEVEL 1 / 10');
  report.checks.push('Eight car models and IndexedDB upgrade persistence on public origin');

  await page.reload();
  await page.getByRole('button', { name: '빠른 경기', exact: true }).tap();
  await page.getByRole('button', { name: '출발선으로' }).tap();
  await page.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 100, null, { timeout: 30000 });
  report.speedKmh = Number(await page.locator('#speed').textContent());
  report.canvas = await page.locator('#game canvas').evaluate(canvas=>({width:canvas.width,height:canvas.height}));
  assert.deepEqual(report.canvas,{width:780,height:1688});
  const cdp=await context.newCDPSession(page),boost=await page.locator('[data-control="boost"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:boost.x+boost.width/2,y:boost.y+boost.height/2,id:1}]});
  await page.waitForFunction(()=>document.querySelector('.speed-lines')?.classList.contains('boosting')&&Number(document.querySelector('#speed')?.textContent)>200);
  report.nitroSpeedKmh=Number(await page.locator('#speed').textContent());
  await page.screenshot({ path: 'artifacts/screenshots/20-live-mobile-race.png' });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await page.locator('.boost-button').getAttribute('aria-pressed'),'true');
  await page.locator('.boost-button').tap();
  await page.waitForFunction(()=>!document.querySelector('.speed-lines')?.classList.contains('boosting'));
  report.checks.push('Original 256 × 512 painted car art and native mobile nitro input with visible speed lines');
  assert.equal(await page.locator('[data-control="left"]').count(),1,'Fresh profiles default to Tap to Steer');
  for(const [action,x] of [['left',8],['right',382]]){
    const zone=await page.locator(`[data-control="${action}"]`).boundingBox();
    assert(zone.width>=390*.3&&zone.height===844,'Steering must cover the screen edge, not a small button');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:380,id:1}]});
    await page.waitForFunction(action=>document.querySelector(`[data-control="${action}"]`)?.classList.contains('pressed'),action);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await page.waitForFunction(()=>!document.querySelector('[data-control].pressed'));
  }
  report.checks.push('Both screen edges receive native touches above the driving buttons, with release/cancel clearing the highlight');
  const brake=await page.locator('[data-control="drift"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:brake.x+brake.width/2,y:brake.y+brake.height/2,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:brake.x+brake.width/2,y:brake.y+brake.height/2,id:1}]});
  await page.waitForFunction(()=>document.querySelector('#drive-direction')?.textContent==='R · KM/H'&&Number(document.querySelector('#speed')?.textContent)>10,null,{timeout:15000});
  assert(!await page.locator('.speed-lines').evaluate(el=>el.classList.contains('boosting')));
  await page.screenshot({path:'artifacts/screenshots/21-live-mobile-reverse.jpg',type:'jpeg',quality:80});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('#drive-direction')?.textContent==='KM/H'&&Number(document.querySelector('#speed')?.textContent)>30);
  report.checks.push('Tap to Steer default; native drift double-tap and hold stops then reverses, shows R, and cancellation restores automatic forward drive');
  await page.getByRole('button', { name: '일시정지', exact: true }).tap();
  const paused = await page.locator('#timer').textContent();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#timer').textContent(), paused);
  await page.getByRole('button', { name: '계속 달리기' }).tap();
  await page.waitForFunction(value => document.querySelector('#timer')?.textContent !== value, paused);
  report.checks.push('Native DPR 2 rendering, live race above 100 km/h, pause and resume');

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  report.cachedFiles = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length);
  assert(report.cachedFiles >= 21);
  assert(await page.evaluate(async()=>!!await caches.match(new URL('assets/environment-details.webp',location.href).href)),'New 2D scenery atlas is cached on the production origin');
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '빠른 경기', exact: true }).tap();
  await page.getByRole('button', { name: '출발선으로' }).tap();
  await page.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 50, null, { timeout: 30000 });
  report.checks.push('Public-origin offline reload and playable race');
  assert.deepEqual(errors, []);
  assert.deepEqual(failedResponses, []);
  report.passed = true;
} finally {
  await writeFile('artifacts/deployment-report.json', JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
