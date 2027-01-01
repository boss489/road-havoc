// Production preview, real Chromium touch events and wall clock. Run after
// npm run build and npm run preview. Saves are imported through Settings.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {defaults,validateProfile} from '../src/storage.ts';
import {exportBackup} from '../src/save-backup.ts';
import {sectors} from '../src/clean-run.ts';
import {CARS} from '../src/data.ts';
import {currentCourse} from './race-course.mjs';

const base=process.env.ROAD_PRODUCTION_URL||'http://127.0.0.1:4173/';
const out=process.env.OUTPUT_DIR||'test-results/driver-flow';
await mkdir(out,{recursive:true});
const browser=await chromium.launch();
const report={browser:browser.version(),layouts:[],touches:0,drives:[],shots:[],errors:[]};
const p=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}});
p.setDefaultTimeout(15000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
p.on('response',r=>{if(r.status()>=400)report.errors.push(r.url());});
await p.exposeFunction('observeTap',(type,trusted)=>{
  if(type!=='touch'||!trusted)report.errors.push('unexpected input '+type);
  report.touches++;
});
await p.addInitScript(()=>addEventListener('pointerdown',e=>window.observeTap(e.pointerType,e.isTrusted),true));
const shot=async name=>{
  await p.screenshot({path:out+'/'+name+'.png'});
  report.shots.push(name);
};
const profile=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('road-havoc-backup')).profile);
const tap=async selector=>{
  const el=p.locator(selector).first();
  await el.waitFor();
  const b=await el.boundingBox();
  assert(b.height>=44&&b.width>=44,selector+' '+JSON.stringify(b));
  await el.tap();
};
const action=a=>tap('[data-action='+a+']:enabled');
const restore=async data=>{
  await action('settings');
  await p.locator('#backup-file').setInputFiles({name:'v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exportBackup(data)))});
  await action('backup-confirm');
  await p.waitForSelector('[data-action=backup-confirm]',{state:'detached'});
  await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),validateProfile(data));
};
async function layout(selector){
  const issues=await p.evaluate(selector=>{
    const issues=[];
    if(document.documentElement.scrollWidth>innerWidth)issues.push('page width');
    for(const el of document.querySelectorAll(selector)){
      const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      if(b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+1||
        el.tagName==='BUTTON'&&(b.height<44||b.width<44||!el.contains(hit))){
        issues.push([el.className,el.textContent.slice(0,25),b.toJSON(),el.scrollWidth,el.clientWidth]);
      }
    }
    return issues;
  },selector);
  assert.deepEqual(issues,[],p.viewportSize().width+' '+selector+' '+JSON.stringify(issues));
}
const home=()=>layout('.home-main button');
const garage=()=>layout('.readings,.conditions,.car-roster .selected,.car-pick,.purchase-panel button,.compare .page-heading button');
try{
  await p.goto(base);
  await p.waitForSelector('.hero-cta');
  assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');
  const legacy=defaults();
  delete legacy.sectors;
  legacy.credits=0;
  legacy.owned.push('drift','volt','rhino');
  legacy.upgrades.volt={...legacy.upgrades.viper,brakes:6};
  legacy.upgrades.viper.engine=3;
  legacy.selectedRegion=5;
  legacy.races=6;
  legacy.tour[0].boss=legacy.bossWon=true;
  legacy.tour[1].events=[2,4,0];
  legacy.settings.quality='low';
  legacy.settings.racers=12;
  await restore(legacy);
  const before=await profile();
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>document.fonts.ready);
    await shot(width+'-home');await home();
    await action('sectors');
    assert.equal(await p.locator('.sector-list img').count(),sectors.length);
    for(const s of sectors){
      await tap('[data-action=sector-select][data-sector='+s.id+']');
      assert.equal(await p.locator('.sector-banner h2').innerText(),s.title);
      assert.equal(await p.locator('[data-action=sector-start]').getAttribute('data-sector'),s.id);
      await layout('.sector-list button,.sector-dialog button');
    }
    assert.equal(await p.locator('.sector-list button:has(em)').getAttribute('data-sector'),'market');
    await shot(width+'-slalom');await action('close-modal');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'sectors');
    await action('race-menu');await tap('[data-mode=time]');
    await shot(width+'-setup');await layout('.race-ready button');
    await action('compare-cars');
    await shot(width+'-ice');
    assert.match(await p.locator('.car-pick').innerText(),/빙판[^]*제동 시간[^]*VOLT/);
    assert.match(await p.locator('.readings').innerText(),/포장 도로[^]*0.55[^]*0.84/);
    for(const car of CARS){
      await tap('.car-tile[data-car='+car.id+']');
      assert.equal(await p.locator('.car-stage h2').innerText(),car.name);
      await garage();
      if(car.id==='phantom'){
        assert(await p.locator('[data-action=buy-car]').isDisabled());
        await shot(width+'-locked');
      }
    }
    await action('preview-pick');
    assert.equal(await p.locator('.car-tile.selected').getAttribute('data-car'),'volt');
    assert.match(await p.locator('.priority .gain').innerText(),/−0\./);
    await shot(width+'-compare');
    await tap('.compare .page-heading button');
    assert.equal(await currentCourse(p),'5');
    assert.equal(await p.locator('.mode-card.selected').getAttribute('data-mode'),'time');
    await action('close-modal');
    assert.deepEqual(await profile(),before);
    report.layouts.push({width,height,cars:8,sectors:sectors.length});
  }
  await p.setViewportSize({width:390,height:844});
  await action('race-menu');await tap('[data-mode=combat]');await action('compare-cars');
  await action('preview-pick');await shot('combat-pick');
  assert.equal(await p.locator('.car-tile.selected').getAttribute('data-car'),'rhino');
  await action('select-car');await p.waitForSelector('.race-dialog');
  assert.equal(await currentCourse(p),'5');
  assert.equal(await p.locator('.mode-card.selected').getAttribute('data-mode'),'combat');
  assert.match(await p.locator('.setup-car').innerText(),/RHINO/);
  const selected={...before,selected:'rhino'};
  assert.deepEqual(await profile(),selected);
  await shot('return');await action('start');await p.waitForSelector('.item-button');
  assert.match(await p.locator('#position').textContent(),/\/ 12/);
  await p.waitForSelector('.rival-plate');
  const plate=await p.locator('.rival-plate').evaluate(el=>{
    const a=el.getBoundingClientRect();
    const blocked=[...document.querySelectorAll('.speedometer,#countdown,#guide,.touch-controls button')].some(hud=>{
      const b=hud.getBoundingClientRect();
      return b.width&&b.height&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    });
    return {blocked,style:el.querySelector('strong').textContent,interactive:getComputedStyle(el).pointerEvents};
  });
  assert.equal(plate.blocked,false);
  assert.equal(plate.interactive,'none');
  assert.match(plate.style,/^(RUSH|GUARD|LATE)$/);
  await shot('combat-grid');
  await p.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>50);
  await p.touchscreen.tap(18,390);await shot('combat');await action('pause');
  await action('resume');await p.waitForSelector('.modal',{state:'detached'});
  await action('pause');await action('quit');await p.waitForSelector('.compare');
  report.drives.push('combat');
  await action('home');assert.deepEqual(await profile(),selected);
  await action('offline');await tap('[data-offline=prepare]');
  await p.waitForSelector('[data-state=ready]');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await action('close-modal');
  await p.context().setOffline(true);
  const offlineReload=async()=>{
    const response=await p.reload();
    assert(response.fromServiceWorker());
    await p.waitForSelector('.hero-cta');
  };
  await offlineReload();
  await action('sectors');await action('sector-pace');await tap('[data-sector=jump]');
  assert.equal(await p.getByRole('switch',{name:'최고 기록 비교'}).getAttribute('aria-checked'),'true');
  await action('sector-start');
  await p.waitForSelector('.sector-result');
  assert.match(await p.locator('.sector-stats').innerText(),/m 부족/);
  report.drives.push('short');
  await shot('offline-short');await action('home');
  await offlineReload();
  for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
    await p.setViewportSize({width,height});
    await shot(width+'-offline-retry');
    await home();
    const button=await p.locator('.sector-shortcut').boundingBox();
    const name=await p.locator('.sector-shortcut strong').boundingBox();
    assert(name.y+name.height/2>button.y+button.height/2);
  }
  assert.deepEqual(await profile(),selected);
  await action('retry-drive');await p.waitForSelector('.sector-ui');
  const boost=await p.locator('[data-control=boost]').boundingBox();
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('지금 NITRO')&&Number(document.querySelector('#speed')?.textContent)>=125);
  await p.touchscreen.tap(boost.x+boost.width/2,boost.y+boost.height/2);
  await p.waitForFunction(()=>document.querySelector('#guide')?.textContent.includes('체공 중'));
  await shot('offline-air');
  await p.waitForSelector('.sector-result');
  await shot('offline-finish');
  assert.match(await p.locator('.sector-result').innerText(),/다시 도전하면/);
  assert.equal(await p.locator('.pace-delta').count(),0);
  const after=await profile();
  assert(after.sectors.jump?.split>0);
  assert.deepEqual(after,{...selected,credits:400,sectors:{jump:after.sectors.jump}});
  report.drives.push(after.sectors.jump);
  await offlineReload();assert.deepEqual(await profile(),after);
  assert.equal(await p.locator('[data-action=retry-drive]').count(),0);
  const medals={...after,selectedRegion:1,sectors:Object.fromEntries(sectors.map(s=>[s.id,{time:s.gold,split:1}]))};
  medals.sectors.slalom.time=6.41;
  medals.sectors.ice.time=7.11;
  await restore(medals);
  assert.match(await p.locator('.sector-shortcut').innerText(),/GOLD 8[^]*언덕 슬라럼[^]*GOLD까지 0.06초/);
  await shot('medals-home');
  await action('sectors');
  assert.equal(await p.locator('[aria-pressed=true][data-sector]').getAttribute('data-sector'),'slalom');
  assert.match(await p.locator('.sector-route').innerText(),/GOLD까지 0.06초/);
  assert.equal(await p.locator('.sector-progress .GOLD').count(),8);
  assert.equal(await p.locator('.sector-list button:has(em)').getAttribute('data-sector'),'slalom');
  await shot('medals');await action('close-modal');await action('race-menu');
  assert.match(await p.locator('.race-choices .tour-hint').first().innerText(),/투어 2\/3 · 타임 어택 완주/);
  assert.deepEqual(await p.locator('.mode-card em').allTextContents(),['최고 2위','최고 4위']);
  await shot('tour-next');
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}finally{
  if(!report.passed)await shot('failure');
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));
  await browser.close();
}
