// Run with a local Vite dev server. All saves live in disposable browser contexts.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {CIRCUITS,MAGMA_RIFT} from '../src/circuits.ts';
import {currentCourse,selectCourse} from './race-course.mjs';
import {surfaceList,surfaces} from '../src/terrain.ts';
import {hasTraffic} from '../src/traffic.ts';

const base=process.env.BASE_URL||'http://127.0.0.1:5178';
const out=process.env.OUTPUT_DIR||'test-results/menu';
await mkdir(out,{recursive:true});
const browser=await chromium.launch();
const report={browser:browser.version(),views:[],quick:[],launches:[],errors:[]};
const active='.region:not([inert])';
async function open(width,height,mobile=true){
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(15000);
  p.on('pageerror',error=>report.errors.push(error.message));
  await p.goto(base);
  await p.waitForSelector('.hero-cta');
  await p.evaluate(()=>document.fonts.ready);
  return p;
}
async function shot(p,name){
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
  await p.screenshot({path:out+'/'+name+'.png'});
}
const action=(p,a)=>p.locator('[data-action='+a+']').first();
async function settled(p,i){
  const slide=p.locator(active);
  assert.equal(await slide.locator('h2').textContent(),CIRCUITS[i].name);
  assert.equal(await p.locator('[aria-current=true]').getAttribute('data-slide'),String(i));
  await p.evaluate(async()=>{
    const track=document.querySelector('.regions');
    await Promise.all(track.getAnimations().map(a=>a.finished));
    await document.querySelector('.region:not([inert]) img').decode();
  });
  const issues=await slide.evaluate(el=>{
    const issues=[];
    if(document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight)issues.push('overflow');
    for(const node of el.querySelectorAll('button,h2,.route-character,.route-tip,.lap-record,.tour-progress,.track-map')){
      const b=node.getBoundingClientRect();
      if(b.x<0||b.y<0||b.right>innerWidth+.5||b.bottom>innerHeight+.5||!node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))issues.push(node.className.baseVal||node.outerHTML.slice(0,90));
    }
    return issues;
  });
  assert.deepEqual(issues,[],p.viewportSize().width+' · '+CIRCUITS[i].name+' '+issues.join(', '));
}
async function swipe(cdp,locator,dx,dy=0){
  const b=await locator.boundingBox();
  const x=b.x+b.width*.5,y=b.y+b.height*.5;
  const touch=(type,n)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x:x+dx*n,y:y+dy*n}]});
  await touch('touchStart',0);
  for(const n of [.25,.5,.75,1])await touch('touchMove',n);
  await touch('touchEnd',1);
}
const snapshot=p=>p.evaluate(async()=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('road-havoc');r.onsuccess=()=>resolve(r.result);});
  const saved=await new Promise(resolve=>{const r=db.transaction('save').objectStore('save').get('profile');r.onsuccess=()=>resolve(r.result);});
  db.close();
  return {saved,backup:localStorage.getItem('road-havoc-backup'),profile:window.__havoc.profile,race:!!window.__havoc.race,dialog:!!document.querySelector('.modal')};
});
async function launch(p,i,mode){
  await p.waitForSelector('.race-course');
  assert.equal(await currentCourse(p),String(i));
  assert.equal(await p.locator('.mode-card.selected').getAttribute('data-mode'),mode);
  assert.equal((await snapshot(p)).saved.selectedRegion,i);
  await action(p,'start').click();
  await p.waitForSelector('#speed',{timeout:45000});
  const data=await p.evaluate(()=>{
    const r=window.__havoc.race;
    return {region:r.track.region,mode:r.mode,drivers:r.racers.length,traffic:!!r.traffic,items:!!document.querySelector('.item-button'),car:r.player.body.spec.id};
  });
  assert.match(await p.locator('.lap-panel small').first().innerText(),/1\s*\/ 3/);
  assert.equal(data.region,i);
  assert.equal(data.mode,mode);
  assert.equal(data.traffic,hasTraffic(i)&&['classic','combat'].includes(mode));
  assert.equal(data.items,mode!=='time');
  assert.equal(data.drivers,mode==='time'?1:mode==='boss'?2:8);
  for(const control of ['left','right','drift','boost'])assert(await p.locator('[data-control='+control+']').isVisible());
  report.launches.push(data);
  await shot(p,'race-'+i+'-'+mode);
}
async function quickRace(width,height,region,mode){
  const mobile=width!==1280,p=await open(width,height,mobile);
  const click=button=>mobile?button.tap():button.click();
  const openRace=()=>click(p.getByRole('button',{name:'빠른 경기',exact:true}));
  const course=p.locator('.race-course'),current=course.locator('article:not([inert])');
  const next=course.getByRole('button',{name:'다음 코스'});
  const before=(await snapshot(p)).profile;
  await openRace();
  assert.equal(await p.locator('.race-dialog select').count(),0);
  const art=await course.locator('img').evaluateAll(images=>Promise.all(images.map(async img=>{
    await img.decode();
    return img.src.split('/').pop();
  })));
  assert.equal(art.length,11);
  assert.deepEqual(art,CIRCUITS.map(c=>c.name.toLowerCase().replaceAll(' ','-')+'.webp'));
  if(mobile){
    const cdp=await p.context().newCDPSession(p);
    await swipe(cdp,course,-98);
    assert.equal(await currentCourse(p),'1');
    await swipe(cdp,course,98);
    await swipe(cdp,course,-8,6);
    await swipe(cdp,action(p,'start'),-48);
    assert.equal(await currentCourse(p),'0');
    if(width===320){
      await swipe(cdp,course,2,-95);
      await p.waitForFunction(()=>document.querySelector('.race-scroll').scrollTop>0);
      assert.equal(await currentCourse(p),'0');
      await click(action(p,'close-modal'));
      await openRace();
    }
  }else{
    for(const [target,dx] of [[action(p,'start'),-45],[course,-100]]){
      const b=await target.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
      await p.mouse.move(x,y);
      await p.mouse.down();
      await p.mouse.move(x+dx,y,{steps:5});
      await p.mouse.up();
    }
    assert.equal(await currentCourse(p),'1');
    await p.keyboard.press('ArrowLeft');
    assert.equal(await currentCourse(p),'0');
  }
  for(const [i,c] of CIRCUITS.entries()){
    if(i)await click(next);
    assert.equal(await currentCourse(p),String(i));
    assert.equal(await current.locator('h2').textContent(),c.name);
    assert((await current.locator('.route-character').innerText()).includes(c.character));
    assert.equal(await current.locator('.track-map').getAttribute('aria-label'),c.name+' 서킷 지도');
    assert.equal(await p.locator('.course-number').innerText(),String(i+1).padStart(2,'0')+' / 11');
    assert.equal(await p.locator('.race-details .route-tip').innerText(),c.tip);
    assert.equal(await p.locator('.race-details>svg rect').count(),i?80:0);
    assert.deepEqual(await p.locator('.race-details .chips span').allTextContents(),['3 LAPS',...surfaceList(i).map(k=>surfaces[k].label)]);
    assert.equal(await p.locator('.race-details .traffic-tip').count(),Number(hasTraffic(i)));
    assert((await p.locator('.mode-card[data-mode=boss]').innerText()).includes(c.boss.name));
    const issues=await p.locator('.race-dialog').evaluate(el=>{
      const scroll=el.querySelector('.race-scroll'),issues=[];
      if(scroll.scrollWidth>scroll.clientWidth||scroll.scrollTop)issues.push('scroll');
      for(const button of el.querySelectorAll('button')){
        const b=button.getBoundingClientRect();
        const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        if(button.offsetHeight<44||button.offsetWidth<44||!button.contains(hit)){
          issues.push([button.outerHTML.slice(0,80),b.width,b.height,hit?.className]);
        }
      }
      return issues;
    });
    assert.deepEqual(issues,[],width+' '+c.name+' '+issues);
  }
  assert.equal(await next.getAttribute('aria-disabled'),'true');
  await click(course.getByRole('button',{name:'이전 코스'}));
  assert.equal(await currentCourse(p),'9');
  for(const [key,i] of [['Home',0],['ArrowRight',1],['End',10],['ArrowLeft',9]]){
    await p.keyboard.press(key);
    assert.equal(await currentCourse(p),String(i));
  }
  await selectCourse(p,region);
  assert.deepEqual((await snapshot(p)).profile,{...before,selectedRegion:region});
  await p.reload();
  await openRace();
  assert.equal(await currentCourse(p),String(region));
  await click(p.locator('.mode-card[data-mode='+mode+']'));
  if(mode==='boss')assert.match(await p.locator('.race-ready').innerText(),/보스 연습/);
  if(hasTraffic(region)&&['time','boss'].includes(mode))assert.match(await p.locator('.traffic-tip').innerText(),/도로 통제/);
  if(width===390){
    await p.setViewportSize({width:844,height:390});
    assert.equal(await currentCourse(p),String(region));
    assert.equal(await p.locator('.mode-card.selected').getAttribute('data-mode'),mode);
    await p.setViewportSize({width,height});
  }
  await shot(p,width+'-quick-selected');
  await launch(p,region,mode);
  report.quick.push({width,height,region,mode,posters:art.length});
  await p.close();
}
try{
  for(const args of [[320,568,9,'time'],[390,844,6,'classic'],[568,320,10,'boss'],[844,390,3,'combat'],[768,1024,5,'time'],[1280,800,1,'classic']]){
    await quickRace(...args);
  }
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390]]){
    const p=await open(width,height),cdp=await p.context().newCDPSession(p);
    const tap=a=>action(p,a).tap();
    assert.deepEqual(await p.locator('nav button').evaluateAll(buttons=>buttons.map(b=>b.dataset.action)),['home','garage','championship','club']);
    for(const a of ['continue','race-menu','online-menu','club','achievements','help','settings']){
      const button=p.locator('[data-action='+a+']');
      assert.equal(await button.count(),1,a);
      assert(await button.evaluate(el=>{
        const b=el.getBoundingClientRect();
        return b.height>=44&&b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight&&
          el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }),width+' home '+a);
    }
    assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth&&document.documentElement.scrollHeight===innerHeight));
    await shot(p,width+'-home');
    for(const [a,content] of [['achievements','.achievement-list'],['help','.handbook'],['online-menu','#online-code']]){
      await tap(a);
      await p.locator(content).waitFor();
      await tap('close-modal');
    }
    await tap('race-menu');
    await shot(p,width+'-quick');
    await tap('close-modal');
    await tap('garage');
    await shot(p,width+'-garage');
    const last=p.locator('.car-tile').last();
    await last.tap();
    await p.locator('.car-tile.selected[data-car=nightfall]').waitFor();
    assert(await last.evaluate(el=>{const b=el.getBoundingClientRect();return b.x>=0&&b.right<=innerWidth;}));
    await p.locator('.car-tile').first().tap();
    await tap('tuning');
    await shot(p,width+'-tuning');
    await tap('club');
    await p.waitForSelector('.club-main');
    if(width===320){
      // A short viewport leaves real scroll room on Home. Avoid Playwright auto-scrolling the nav into view.
      await p.setViewportSize({width,height:480});
      await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
      assert(await p.evaluate(()=>scrollY>0));
      await p.locator('nav [data-action=home]').dispatchEvent('click');
      await p.waitForSelector('.hero-cta');
      assert(await p.evaluate(()=>document.documentElement.scrollHeight>innerHeight&&scrollY===0));
      await p.setViewportSize({width,height});
      await tap('club');
    }
    await tap('championship');
    const before=await snapshot(p);
    await settled(p,0);
    await shot(p,width+'-tour');
    const poster=p.locator(active+' .course-poster');
    await swipe(cdp,poster,-109);
    await settled(p,1);
    await shot(p,width+'-neon');
    await swipe(cdp,poster,109);
    await settled(p,0);
    // Deliberately begin on actionable buttons, including the locked course CTA.
    await swipe(cdp,p.locator(active+' [data-mode=classic]'),42,43);
    await settled(p,0);
    await swipe(cdp,p.locator(active+' .region-drive'),-100);
    await settled(p,1);
    await swipe(cdp,p.locator(active+' .region-drive'),-38,-41);
    await settled(p,1);
    await swipe(cdp,p.locator(active+' .region-drive'),-6,6);
    await settled(p,1);
    assert.deepEqual(await snapshot(p),before);
    assert.equal(await p.locator(active+' .event-stages button:enabled').count(),0);
    await p.locator('[data-step="-1"]').tap();
    await settled(p,0);
    for(let i=1;i<CIRCUITS.length;i++){
      await p.locator('[data-step="1"]').tap();
      await settled(p,i);
      if(width===390)await shot(p,'course-'+i);
    }
    assert.deepEqual(await snapshot(p),before);
    assert.equal(await p.locator(active+' .event-stages button:enabled').count(),4);
    assert.match(await p.locator(active).innerText(),/상시 개방/);
    if(width===568){
      await p.locator(active+' [data-mode=boss]').tap();
      assert.match(await p.locator('.mode-card.selected').innerText(),/보스 연습/);
      await launch(p,MAGMA_RIFT,'boss');
    }else if(width===390){
      await p.locator('[data-slide="1"]').tap();
      await p.locator(active+' .region-drive').tap();
      await p.waitForSelector('.race-course');
      assert.match(await p.locator('.mode-card[data-mode=boss]').innerText(),/보스 연습/);
      await launch(p,1,'classic');
    }else{
      const i=width===320?7:4;
      await p.locator('[data-slide="'+i+'"]').tap();
      await p.locator(active+' .region-drive').tap();
      const mode=width===320?'time':'combat';
      await p.locator('.mode-card[data-mode='+mode+']').tap();
      await launch(p,i,mode);
    }
    report.views.push({width,height,slides:CIRCUITS.length,swipes:true,diagonal:true,unchanged:true});
    await p.close();
  }
  const p=await open(1280,800,false);
  await shot(p,'desktop-home');
  // Raw ten-region save from before the new layout and bonus course.
  await p.evaluate(async()=>{
    const old={selected:'volt',owned:['viper','volt'],upgrades:{volt:{engine:4}},credits:12345,races:9,selectedRegion:1,
      tour:Array.from({length:10},(_,i)=>({events:i<2?[1,2,1]:[0,0,0],boss:i===0,best:i===0?39:i===1?41:0}))};
    const db=await new Promise(resolve=>{const r=indexedDB.open('road-havoc');r.onsuccess=()=>resolve(r.result);});
    const tx=db.transaction('save','readwrite');
    tx.objectStore('save').put(old,'profile');
    await new Promise(resolve=>tx.oncomplete=resolve);
    db.close();
  });
  await p.reload();
  await action(p,'championship').click();
  const before=await snapshot(p);
  assert.equal(before.profile.upgrades.volt.engine,4);
  assert.equal(before.profile.credits,12345);
  assert.equal(before.profile.tour.length,11);
  await settled(p,1);
  assert.match(await p.locator(active).innerText(),/이전 루트 00:41.00/);
  assert.deepEqual(await p.locator(active+' .event-stages small').allTextContents(),['#1','#2','#1']);
  await shot(p,'desktop-seeded');
  for(const [key,i] of [['ArrowLeft',0],['End',10],['Home',0],['ArrowRight',1]]){
    await p.keyboard.press(key);
    await settled(p,i);
    if(i===0)assert.match(await p.locator(active).innerText(),/00:39.00/);
  }
  assert.deepEqual(await snapshot(p),before);
  await p.locator(active+' [data-mode=boss]').press('Enter');
  assert.match(await p.locator('.mode-card.selected').innerText(),/보스전/);
  await shot(p,'official-boss');
  await launch(p,1,'boss');
  assert.equal(report.launches.at(-1).car,'volt');
  report.seeded=true;
  report.keyboard=true;
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}finally{
  await writeFile(out+'/menu.json',JSON.stringify(report,null,2));
  await browser.close();
}
