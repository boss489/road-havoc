// Run after npm run build. The optional DEV run uses the existing autopilot
// test hook to finish an actual race and checks the real result UI settlement.
import {currentCourse} from './race-course.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const out=process.env.CLUB_OUTPUT||'test-results/driver-club',dev=process.env.CLUB_DEV_URL,base=dev||'http://127.0.0.1:49876/road-havoc/';
await mkdir(out,{recursive:true});
const report={runs:[],errors:[]};
const sizes=(dev?[[390,844]]:[[320,640],[390,844],[844,390]]).filter(([w])=>!process.env.CLUB_WIDTH||Number(process.env.CLUB_WIDTH)===w);
for(const [width,height] of sizes){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--single-process','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']});
  try{
    const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
    if(!dev)await context.route('**/*',r=>{const url=r.request().url();return url.startsWith(base)?r.fulfill({path:'dist/'+(url.slice(base.length).split('?')[0]||'index.html')}):r.abort();});
    const page=await context.newPage(),cdp=await context.newCDPSession(page);
    const row={width,height,dev:!!dev,cases:[]};report.runs.push(row);
    page.on('pageerror',err=>report.errors.push(err.message));page.on('response',res=>{if(res.status()>=400)report.errors.push(res.url());});
    const shot=name=>page.screenshot({path:out+'/'+width+'-'+name+'.jpg',quality:90});
    const tap=async(action,filt='')=>page.locator('[data-action="'+action+'"]'+filt).first().tap({timeout:15000});
    const profile=()=>page.evaluate(async()=>{
      const db=await new Promise(resolve=>{const q=indexedDB.open('road-havoc');q.onsuccess=()=>resolve(q.result);});
      const tx=db.transaction('save'),q=tx.objectStore('save').get('profile');
      await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();return q.result;
    });
    const checkWidth=async()=>{const o=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));assert(o.scroll<=o.width+1,JSON.stringify(o));};
    await page.goto(base);await page.waitForSelector('.hero-cta');
    row.webgl2=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    await tap('club');await page.locator('.club-main').waitFor();assert.equal(await page.locator('.contract-card').count(),15);
    await checkWidth();await shot('contracts');assert.equal(await page.locator('[data-action="claim-contract"]').count(),0);
    await tap('club-styles');assert.equal(await page.locator('.style-card').count(),4);await checkWidth();await shot('styles');
    for(const status of ['cancel','pending','failure']){
      await tap('style-buy','[data-style="night-neon"]');assert.match(await page.locator('.modal').textContent(),/실제 결제 없음/);
      await tap('style-outcome','[data-outcome="'+status+'"]');await page.locator('.modal-backdrop').waitFor({state:'detached'});assert.equal(await page.locator('.style-card .style-state').filter({hasText:'보유'}).count(),0);row.cases.push('mock '+status+' no grant');
    }
    await tap('style-buy','[data-style="night-neon"]');await shot('mock');await tap('style-outcome','[data-outcome="success"]');
    await page.locator('[data-action="style-equip"][data-style="night-neon"]').waitFor();
    let saved=await profile();assert.equal(saved.credits,2500);assert.equal(saved.club.receipts.length,1);assert.equal(saved.club.receipts[0].sku,'road_havoc.style.night_neon.v1');
    assert.equal(await page.locator('[data-action="style-buy"][data-style="night-neon"]').count(),0);
    await tap('style-equip','[data-style="night-neon"]');await page.locator('.style-card.equipped').waitFor();
    assert.equal((await profile()).club.equipped.viper,'night-neon');
    await page.reload();await page.waitForSelector('.hero-cta');await tap('club');await tap('club-styles');
    await page.locator('.style-card.equipped').waitFor();assert.equal((await profile()).club.receipts.length,1);await shot('equipped');row.cases.push('mock buy/equip/reload');
    await tap('club');await tap('start-contract','[data-contract="sunset-sprint"]');
    assert.match(await page.locator('.club-race-hint').textContent(),/SUNSET BAY/);assert.equal(await currentCourse(page),'0');
    await shot('race-menu');row.cases.push('contract opens matching race');
    if(!row.webgl2){row.cases.push('WebGL2 unavailable – race not started');row.passed=true;console.log('PASS UI',JSON.stringify(row));continue;}
    await tap('start');
    await page.waitForSelector('.race-ui',{timeout:45000});
    await page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>30,null,{timeout:60000});
    const touch=async(type,x,expected)=>{
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{id:1,x,y:height*.48}]:[]});
      await page.waitForFunction(value=>(document.querySelector('.edge-steer.pressed')?.dataset.control??'neutral')===value,expected,{timeout:5000});
    };
    await touch('touchStart',15,'left');await touch('touchMove',width/2,'neutral');await touch('touchMove',width-15,'right');await touch('touchEnd',0,'neutral');
    await shot('race-style');row.cases.push('classic race touch left/neutral/right/neutral');
    if(dev){
      const paint=await page.evaluate(()=>window.__havoc.scene.views[0].body.getObjectByName('painted-car').material.color.getHexString());
      assert.equal(paint,'d1a2ff');
      const state=await page.evaluate(()=>{
        window.__havoc.autopilot(true);
        for(let i=0;i<360&&!window.__havoc.race.result;i++)window.__havoc.step(1);
        const race=window.__havoc.race;return {laps:race.player.laps.length,result:race.result,region:race.track.region};
      });
      assert.equal(state.laps,3);assert.equal(state.region,0);assert(state.result);row.race=state.result;
      await page.locator('.results-card .club-result').waitFor({timeout:90000});await shot('race-reward');
      saved=await profile();assert.equal(saved.races,1);assert.equal(saved.credits,2500+state.result.total);
      await page.locator('.club-result [data-action=club]').tap();
      await tap('claim-contract','[data-contract="first-finish"]');await page.locator('[data-action=claim-contract][data-contract="first-finish"]').waitFor({state:'detached'});
      await tap('claim-contract','[data-contract="sunset-sprint"]');await page.locator('[data-action=claim-contract][data-contract="sunset-sprint"]').waitFor({state:'detached'});
      await tap('club-styles');await tap('style-redeem','[data-style="arctic"]');await page.locator('[data-action=style-equip][data-style="arctic"]').waitFor();
      assert.equal((await profile()).club.earnedStyles[0],'arctic');
      await tap('style-equip','[data-style="arctic"]');await page.locator('.style-card.equipped').waitFor();await shot('free-style');
      await page.reload();await page.waitForSelector('.hero-cta');await tap('club');
      assert.equal(await page.locator('[data-action=claim-contract][data-contract="first-finish"]').count(),0);assert.equal(await page.locator('[data-action=claim-contract][data-contract="sunset-sprint"]').count(),0);
      saved=await profile();assert.equal(saved.club.equipped.viper,'arctic');assert.equal(saved.club.receipts.length,1);assert.equal(saved.credits,2500+state.result.total);
      await tap('club-styles');await tap('style-clear');await page.locator('.style-card.equipped').waitFor({state:'detached'});assert.deepEqual((await profile()).club.equipped,{});
      row.cases.push('real 3-lap result/one-time claims/free style/reload/restore');
    }
    assert.deepEqual(report.errors,[]);row.passed=true;console.log('PASS',JSON.stringify(row));
  }finally{
    await writeFile(out+'/browser.json',JSON.stringify(report,null,2));await browser.close();
  }
}
