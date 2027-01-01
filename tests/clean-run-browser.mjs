// Production bundle, trusted touch input and a reproducible render clock.
// No development hooks, vehicle teleports, autopilot or injected game state.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {routes} from './clean-run-route.ts';
import {sectors} from '../src/clean-run.ts';

const out=process.env.OUTPUT_DIR||'test-results/clean-run',base='http://127.0.0.1:49975/road-havoc/';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const report={browser:browser.version(),runs:[],errors:[],shots:[]};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?
    r.fulfill({path:'dist/'+(r.request().url().slice(base.length).split('?')[0]||'index.html')}):r.abort());
  const p=await context.newPage(),cdp=await context.newCDPSession(p);
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)report.errors.push(r.url());});
  await p.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    let queue=[],time=0;
    window.requestAnimationFrame=fn=>document.body?.classList.contains('racing')?queue.push(fn):raf(fn);
    window.advance=n=>{
      for(let i=0;i<n;i++){
        const frames=queue;queue=[];time+=100;
        for(const fn of frames)fn(time);
      }
    };
    window.touches=[];
    addEventListener('pointerdown',e=>window.touches.push([e.target.closest('button')?.dataset.control,e.pointerType,e.isTrusted]),true);
  });
  const step=n=>p.evaluate(n=>window.advance(n),n);
  const shot=async name=>{
    report.shots.push(name);
    await p.screenshot({path:out+'/'+name+'.png'});
  };
  const tap=async selector=>{
    const element=p.locator(selector).first();await element.waitFor();
    const b=await element.boundingBox();
    assert(b.height>=44&&b.width>=44&&b.x>=0&&b.y>=0&&b.x+b.width<=p.viewportSize().width+1&&b.y+b.height<=p.viewportSize().height+1,selector+' '+JSON.stringify(b));
    await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  };
  const action=a=>tap('[data-action='+a+']');
  const profile=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('road-havoc-backup')).profile);
  const pace=p.locator('[data-action=sector-pace]');
  let paceEnabled=false;
  const enter=async (id,toggle=false)=>{
    await action('sectors');
    if(toggle){await action('sector-pace');paceEnabled=!paceEnabled;}
    await tap('[data-action=sector-select][data-sector='+id+']');
    assert.equal(await pace.getAttribute('aria-checked'),String(paceEnabled));
    await p.locator('[data-action=sector-start][data-sector='+id+']').waitFor();
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForLoadState('networkidle');
    await shot(id+'-menu');
    await action('sector-start');
    await p.waitForSelector('.sector-ui');
  };
  const checkTouches=async()=>{
    const touches=await p.evaluate(()=>window.touches);
    assert(touches.length&&touches.every(([,type,trusted])=>type==='touch'&&trusted));
    report.touches=(report.touches||[]).concat(touches);
  };
  let held=false;
  async function input(key){
    if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    held=false;
    if(key==='release')return;
    if(key==='boost')return tap('[data-control=boost]');
    const b=await p.locator('[data-control='+key+']').boundingBox();
    assert(b.width>=44&&b.height>=44);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
    held=true;
    assert.equal(await p.locator('[data-control='+key+'].pressed').count(),1);
  }
  async function drive(name,actions,frames){
    await p.waitForSelector('.sector-ui');
    const row={name,viewport:p.viewportSize(),frames:[]};report.runs.push(row);
    assert.equal(await p.locator('.item-button').count(),0);
    let prev=-21;
    for(const t of [...new Set([...Object.keys(actions).map(Number),...frames])].sort((a,b)=>a-b)){
      await step(t-prev);prev=t;
      if(frames.includes(t)){
        row.frames.push(await p.evaluate(()=>['#timer','#position','#guide','#best-lap','.nitro-state','#speed'].map(id=>document.querySelector(id)?.textContent)));
        const [timer,,guide,best,,speed]=row.frames.at(-1);
        if(guide?.startsWith('속도 유지'))assert(guide.includes(speed+' / '));
        if(best?.startsWith('SPLIT'))assert(Number(timer.split(':')[1])>=Number(best.split(' ')[1]));
        if(await p.locator('#guide.aim').count()){
          const guide=await p.locator('#guide').boundingBox(),map=await p.locator('#minimap').boundingBox();
          assert(guide.x+guide.width<=map.x||guide.y>=map.y+map.height,'guidance covers map '+name);
          assert.equal(await p.locator('#race-notice.show').count(),0);
        }
        await shot(name+'-'+t);
      }
      if(actions[t])await input(actions[t]);
    }
    await step(121-prev);
    await p.waitForSelector('.sector-result');
    row.result=await p.locator('.sector-result').innerText();
    if(await p.locator('.sector-result.comparing').count()){
      assert(await p.locator('.sector-result').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight),name+' result overflow');
    }
    await shot(name+'-result');console.log(name,row.result);
    return row.result;
  }
  await p.goto(base);await p.waitForSelector('.hero-cta');
  assert.equal(await p.evaluate(()=>!!window.__havoc),false);
  const before=await profile();
  assert.equal(before.races,0);assert.equal(before.credits,2500);
  await shot('home');
  await enter('market');
  assert.match(await drive('early',{},[28]),/버스가 지나가기 전에/);
  assert.deepEqual(await profile(),before);
  await action('restart');
  assert.match(await drive('market',routes.market,[-10,46,67,82]),/GOLD/);
  const first=await profile();assert.equal(first.credits,2800);
  await action('restart');
  assert.match(await drive('slower',{30:'brake',64:'release'},[95]),/BRONZE/);
  assert.match(report.runs.at(-1).frames[0][3],/^SPLIT 9\.13$/);
  assert.equal(await p.locator('.sector-pace').count(),0);
  assert.deepEqual(await profile(),first);
  await checkTouches();await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),first);
  await p.setViewportSize({width:568,height:320});
  await enter('rail');await step(33);await action('pause');
  const paused=await p.locator('#timer').innerText();
  await step(10);assert.equal(await p.locator('#timer').innerText(),paused);
  await action('resume');await step(5);assert.notEqual(await p.locator('#timer').innerText(),paused);
  await action('pause');await action('restart');
  assert.match(await drive('rail',routes.rail,[17,26,47]),/GOLD/);
  assert.equal((await profile()).credits,3250);
  await tap('[data-action=sectors][data-sector=canal]');
  await p.waitForSelector('[data-action=sector-start][data-sector=canal]');
  await p.setViewportSize({width:320,height:568});await shot('canal-menu');await action('sector-start');
  assert.match(await drive('signal',{8:'right',11:'release'},[22]),/정지선을 넘었어요/);
  assert.equal((await profile()).credits,3250);
  await action('restart');await p.waitForSelector('.sector-ui');
  // Simulate a quota failure only for the settlement transaction.
  await p.evaluate(()=>{
    const put=IDBObjectStore.prototype.put,set=Storage.prototype.setItem;
    IDBObjectStore.prototype.put=function(value,key){
      if(key==='profile'){this.transaction.abort();throw Error('quota');}
      return put.call(this,value,key);
    };
    Storage.prototype.setItem=function(key,value){
      if(key==='road-havoc-backup')throw Error('quota');
      return set.call(this,key,value);
    };
    window.restoreStores=()=>{IDBObjectStore.prototype.put=put;Storage.prototype.setItem=set;};
  });
  assert.match(await drive('canal',routes.canal,[14,37,51,64]),/저장 실패/);
  assert.equal((await profile()).credits,3250);
  await p.evaluate(()=>window.restoreStores());await action('retry-sector-save');
  await p.locator('[data-action=retry-sector-save]').waitFor({state:'detached'});
  await shot('canal-recovered');
  const rain=await profile();
  assert.deepEqual(rain,{...before,credits:3850,sectors:rain.sectors});
  await checkTouches();await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),rain);
  await p.setViewportSize({width:390,height:844});
  await enter('ice',true);
  assert.match(await drive('overshoot',{},[21]),/노란 칸을 지나쳤어요/);
  assert.equal(await p.locator('.sector-pace').count(),0);
  assert.deepEqual(await profile(),rain);
  await action('restart');
  assert.match(await drive('ice',routes.ice,[21,31,39,44,56]),/GOLD[^]*다시 도전하면/);
  assert.equal(report.runs.at(-1).frames[0][3],'첫 기록 도전');
  assert.equal(await p.locator('.pace-delta').count(),0);
  const frozen=await profile();assert.equal(frozen.credits,4300);
  await action('restart');
  assert.match(await drive('ice-retry',{22:'brake',53:'release'},[12,61]),/BRONZE/);
  assert.deepEqual(report.runs.at(-1).frames.map(f=>f[3]),['중간 목표 4.22초','SPLIT 4.22 ±0.00초 동일']);
  assert.deepEqual(await p.locator('.pace-delta').allTextContents(),['±0.00초','+2.30초','+2.30초']);
  assert.deepEqual(await profile(),frozen);
  await tap('[data-action=sectors][data-sector=shuttle]');
  await p.waitForSelector('[data-action=sector-start][data-sector=shuttle]');
  await p.setViewportSize({width:844,height:390});await shot('shuttle-menu');await action('sector-start');
  assert.match(await drive('late-shuttle',{0:'brake',63:'release'},[49]),/앞지를 시간이/);
  assert.deepEqual(await profile(),frozen);
  await action('restart');
  assert.match(await drive('shuttle',routes.shuttle,[18,28,39,47]),/GOLD/);
  assert.equal((await profile()).credits,4950);
  await tap('[data-action=sectors][data-sector=gravel]');
  await p.waitForSelector('[data-action=sector-start][data-sector=gravel]');
  await p.setViewportSize({width:320,height:568});await shot('gravel-menu');await action('sector-start');
  assert.match(await drive('slow-gate',{19:'right',33:'release'},[39]),/목표 속도 미달 · 최저 247 km/);
  assert.equal((await profile()).credits,4950);
  await action('restart');
  assert.match(await drive('gravel',routes.gravel,[16,24,35,44,49]),/GOLD[^]*최저 379 km/);
  const six=await profile();
  assert.deepEqual(six,{...before,credits:5450,sectors:six.sectors});
  await checkTouches();await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),six);
  await enter('jump');
  assert.match(await drive('short',{},[13,25]),/못 미쳤어요[^]*착지 45[.]0 m/);
  await action('restart');
  assert.match(await drive('long',{20:'boost'},[26]),/넘어갔어요[^]*착지 65[.][0-9] m/);
  await action('restart');
  assert.match(await drive('bad-exit',{13:'boost',28:'right',30:'release'},[29]),/흰 선을 벗어났어요/);
  assert.deepEqual(await profile(),six);
  await action('restart');
  assert.match(await drive('air-boost',{22:'boost'},[23,33]),/SILVER[^]*첫 완주 [+]400 CR/);
  assert.equal((await profile()).credits,5850);
  await action('restart');
  assert.match(await drive('jump',routes.jump,[10,12,17,23,26,29,35]),/GOLD[^]*경신[^]*착지 57[.]3 m · 체공 0[.]75초/);
  assert.equal(report.runs.at(-1).frames[0][3],'중간 목표 3.09초');
  assert.equal(report.runs.at(-1).frames.at(-1)[3],'SPLIT 2.71 −0.38초 앞섬');
  assert.deepEqual(await p.locator('.pace-delta').allTextContents(),['−0.38초','+0.02초','−0.36초']);
  const cues=report.runs.at(-1).frames.map(f=>f[2]).join(' ');
  assert.match(cues,/지금 NITRO.*체공 중.*착지 57[.]3/);
  const seven=await profile();assert.equal(seven.credits,5850);
  await action('restart');
  await drive('jump-replay',{22:'boost'},[10,33]);
  assert.deepEqual(report.runs.at(-1).frames.map(f=>f[3]),['중간 목표 2.71초','SPLIT 3.09 +0.38초 뒤짐']);
  assert.deepEqual(await p.locator('.pace-delta').allTextContents(),['+0.38초','−0.02초','+0.36초']);
  assert.deepEqual(await profile(),seven);
  await tap('[data-action=sectors][data-sector=slalom]');
  await p.waitForSelector('[data-action=sector-start][data-sector=slalom]');
  await p.setViewportSize({width:568,height:320});await shot('slalom-landscape-menu');await action('sector-start');
  assert.match(await drive('wrong-side',{15:'left',17:'release',22:'right',25:'release'},[22,36]),/1 \/ 3 통과[^]*2번 문은 오른쪽/);
  assert.deepEqual(await profile(),seven);
  await action('restart');
  assert.match(await drive('slalom',routes.slalom,[18,24,30,39,47,53,60]),/GOLD[^]*첫 완주 [+]650 CR[^]*3 \/ 3 통과/);
  const gates=report.runs.at(-1).frames.map(f=>f[2]).join(' ');
  assert.match(gates,/1\/3 .*왼쪽.*2\/3 .*오른쪽.*3\/3 .*왼쪽.*3\/3 통과/);
  const eight=await profile();
  assert.deepEqual(eight,{...before,credits:6500,sectors:eight.sectors});
  await action('home');await p.setViewportSize({width:390,height:844});
  await enter('slalom');
  assert.match(await drive('slalom-retry',{...routes.slalom,56:'release'},[22,34,39,50,57]),/SILVER[^]*최고 기록/);
  assert.deepEqual(await p.locator('.pace-delta').allTextContents(),['±0.00초','+0.17초','+0.17초']);
  assert.deepEqual(await profile(),eight);
  await action('home');await enter('magma');
  assert.match(await drive('magma',routes.magma,[32,43,51,59]),/GOLD[^]*첫 완주 [+]550 CR/);
  const nine=await profile();
  assert.deepEqual(nine,{...eight,credits:7050,sectors:{...eight.sectors,magma:nine.sectors.magma}});
  await action('home');await enter('convoy');
  assert.match(await drive('miss-merge',{...routes.convoy,48:'release'},[32,38,52]),/초록 결승선을 놓쳤어요[^]*2 \/ 2 추월/);
  assert.deepEqual(await profile(),nine);
  await action('restart');
  assert.match(await drive('convoy',routes.convoy,[18,31,37,45,53,57]),/GOLD[^]*첫 완주 [+]600 CR[^]*2 \/ 2 추월/);
  const after=await profile();
  assert.deepEqual(after,{...nine,credits:7650,sectors:{...nine.sectors,convoy:after.sectors.convoy}});
  for(const s of sectors){
    const record=after.sectors[s.id];assert(record.split>0&&record.split<record.time&&record.time<=s.gold);
  }
  report.records=after.sectors;
  await checkTouches();await p.reload();await p.waitForSelector('.hero-cta');
  assert.deepEqual(await profile(),after);
  assert.match(await p.locator('.sector-shortcut').innerText(),/전 구간 GOLD/);
  await action('sectors');
  assert.equal(await p.locator('.sector-list em').count(),0);
  assert.equal(await p.locator('.sector-progress .GOLD').count(),sectors.length);
  assert.equal(await p.locator('.sector-list button').filter({hasText:'GOLD'}).count(),sectors.length);
  await shot('all-clear');await action('sector-pace');
  assert.equal(await pace.getAttribute('aria-checked'),'false');
  await action('close-modal');await action('continue');
  await p.waitForSelector('.race-ui.lesson');await action('skip');await p.waitForSelector('.race-ui:not(.lesson)');
  await step(46);assert.equal(await p.locator('[data-control=drift]').count(),1);
  assert.equal(await p.locator('[data-control=item]').count(),1);
  assert.equal((await profile()).harbor.intro,true);
  await shot('campaign');await checkTouches();
  for(const {id:name} of sectors){
    const row=report.runs.find(run=>run.name===name);
    assert(row.frames.some(frame=>frame[3].includes('SPLIT '+report.records[name].split.toFixed(2))));
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();
}
