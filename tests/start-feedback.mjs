import { chromium } from 'playwright';
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const phase=process.argv[2],before=phase==='before'||phase==='production-before',production=phase.startsWith('production');
assert(['before','after','production','production-before'].includes(phase));
const output='artifacts/improvements/start-feedback/'+phase;
const root=production?'dist':'test-results/start-feedback-'+phase;
const base='http://127.0.0.1:5198/road-havoc/';
await mkdir(output,{recursive:true});
if(!production)await build({logLevel:'warn',define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},build:{outDir:root}});

const complete={races:3,tour:[{events:[3,2,1]}]};
async function run(name,mobile,test){
  const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
  const viewport=mobile?{width:844,height:390}:{width:1100,height:700};
  const context=await browser.newContext({viewport,deviceScaleFactor:mobile?2.5:1,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  const page=await context.newPage();
  const report={name,base,browser:browser.version(),viewport,mobile,errors:[],cars:[]};
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>report.errors.push(error.message));
  page.on('console',message=>{
    if(/GL_INVALID|WebGL: INVALID|texSubImage2D/i.test(message.text()))report.errors.push(message.text());
  });
  const gates=new Map();
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(base))return route.abort();
    const path=url.slice(base.length).split('?')[0]||'index.html';
    if(path.startsWith('assets/cars/')){
      report.cars.push(path);
      const gate=gates.get(path);
      if(gate){
        if(await gate.response.promise==='fail')return route.abort();
      }
    }
    await route.fulfill({path:root+'/'+path});
  });
  function defer(id){
    const gate={requested:page.waitForRequest(base+'assets/cars/'+id+'.png'),response:Promise.withResolvers()};
    gates.set('assets/cars/'+id+'.png',gate);
    return gate;
  }
  const click=action=>page.locator('[data-action="'+action+'"]').first().click();
  const shot=(label,lossless=false)=>page.screenshot({path:output+'/'+name+'-'+label+(lossless?'.png':'.jpg'),...(lossless?{}:{quality:92})});
  const home=async()=>{await page.reload();await page.waitForSelector('.hero-cta');};
  async function seed(profile){
    await page.evaluate(profile=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('road-havoc',1);
      request.onsuccess=()=>{
        const transaction=request.result.transaction('save','readwrite');
        transaction.objectStore('save').put(profile,'profile');
        transaction.oncomplete=()=>{request.result.close();resolve();};
        transaction.onerror=()=>reject(transaction.error);
      };
    }),profile);
    await home();
  }
  try{
    const script=page.waitForResponse(response=>response.url().startsWith(base+'assets/index-')&&response.url().endsWith('.js'));
    await page.goto(base);await page.waitForSelector('.hero-cta');
    const loaded=await script;
    const bytes=await loaded.body();
    assert(bytes.equals(await readFile(root+'/'+loaded.url().slice(base.length))));
    report.sha256=createHash('sha256').update(bytes).digest('hex');
    report.modules=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>entry.name).filter(url=>/\.(js|css)$/.test(url)));
    assert(report.modules.some(url=>url.startsWith(base+'assets/index-')&&url.endsWith('.js')));
    assert.equal(await page.evaluate(()=>!!window.__havoc),!production);
    await test({context,page,click,shot,home,seed,defer,report});
    assert.deepEqual(report.errors,[]);
    report.passed=true;
    console.log(name,'OK');
  }finally{
    for(const gate of gates.values())gate.response.resolve();
    await writeFile(output+'/'+name+'.json',JSON.stringify(report,null,2)+'\n');
    await browser.close();
  }
}

async function firstFrame(page,action){
  await page.evaluate(()=>{
    window.grid=null;
    const observer=new MutationObserver(()=>{
      if(document.querySelector('#countdown')?.textContent!=='3')return;
      observer.disconnect();
      const {race,scene}=window.__havoc;
      race.paused=true;
      const canvas=scene.renderer.domElement,rect=canvas.getBoundingClientRect();
      window.grid={
        mode:race.mode,quality:scene.profile.settings.quality,countdown:race.countdown,
        camera:scene.camera.position.toArray(),path:scene.chargePath.visible,
        css:[rect.width,rect.height],render:[canvas.width,canvas.height],dpr:devicePixelRatio,
        drivers:race.racers.map(driver=>{
          const image=scene.views[driver.id].body.getObjectByName('painted-car').material.map.image;
          return [driver.name,driver.body.x,driver.body.y,image?.width??0,image?.height??0,image?.tagName];
        })
      };
    });
    observer.observe(document.querySelector('#ui'),{childList:true,subtree:true});
  });
  await action();
}

async function comparison({page,click,shot,home,seed,defer,report}){
  await seed(complete);await shot('home');
  const player=defer('viper'),boss=defer('bulldog');
  await firstFrame(page,()=>click('continue'));
  await Promise.all([player.requested,boss.requested]);
  const grid=async label=>{
    await page.waitForFunction(()=>window.grid);
    const frame=await page.evaluate(()=>window.grid);
    report[label]=frame;
    assert.equal(frame.mode,'boss');assert.equal(frame.path,false);
    assert.deepEqual(frame.drivers.map(driver=>driver[0]),['YOU','JACK IRON']);
    if(label==='cold'&&before)assert(frame.drivers.every(driver=>!driver[3]));
    else assert(frame.drivers.every(driver=>driver[3]>0&&driver[4]>0&&driver[5]==='IMG'));
    assert.deepEqual(frame.camera,report.cold.camera);
    assert.deepEqual(frame.drivers.map(driver=>driver.slice(0,3)),report.cold.drivers.map(driver=>driver.slice(0,3)));
    const ratio=frame.quality==='low'?.8:Math.min(frame.dpr,frame.quality==='high'?2.5:2);
    assert.deepEqual(frame.render,frame.css.map(size=>Math.floor(size*ratio)));
    await shot(label,true);
  };
  if(before)await grid('cold');
  else{
    await page.waitForSelector('.loading-screen');await shot('waiting');
    assert.equal(await page.locator('#countdown').count(),0);
  }
  player.response.resolve();
  await page.waitForFunction(()=>performance.getEntriesByType('resource').some(entry=>entry.name.endsWith('/cars/viper.png')));
  if(!before)assert.equal(await page.locator('#countdown').count(),0);
  boss.response.resolve();
  if(!before)await grid('cold');
  await page.waitForFunction(()=>window.__havoc.scene.views.every(view=>view.body.getObjectByName('painted-car').material.map.image?.width));
  for(const quality of ['auto','low','high']){
    await click('pause');
    await page.evaluate(quality=>window.__havoc.profile.settings.quality=quality,quality);
    await firstFrame(page,()=>click('restart'));
    await grid('warm-'+quality);
  }
  await page.evaluate(()=>window.__havoc.race.paused=false);
  await page.waitForFunction(()=>{
    const {race,scene}=window.__havoc;
    if(race.sunset.charge?.phase!=='warning'||!document.querySelector('#guide.danger'))return false;
    race.paused=true;
    return scene.chargePath.visible;
  });
  report.warning=await page.locator('#guide').textContent();await shot('warning');
  await page.evaluate(()=>{
    const game=window.__havoc,{scene,race}=game;
    race.sunset.charge=undefined;game.goto(.33);
    scene.cameraAngle=-race.player.body.heading-Math.PI/2+.38;
    scene.updateCamera(0,1,true);scene.drawCar(race.player,0,1);scene.drawTrackObjects();scene.onFrame(race,60);
    scene.renderer.render(scene.world,scene.camera);
  });
  await shot('boost');
  await home();await click('race-menu');
  await page.locator('[data-mode="classic"]').click();
  if(!before)assert.match(await page.locator('.race-ready').innerText(),/일반 경기 · 8대/);
  await shot('menu');
  await click('start');
  await page.waitForFunction(()=>window.__havoc.race?.time>.8);
  report.intro=await page.locator('#guide').textContent();
  await shot('intro');
  await page.waitForFunction(()=>window.__havoc.race.time>4);
  report.idle=await page.locator('#guide').textContent();
  assert.equal(!!report.idle,before);
  await shot('idle');
}

async function saves({page,click,shot,home,seed,report}){
  const profile=()=>page.evaluate(()=>window.__havoc.profile);
  const title=()=>page.locator('.hero-cta').innerText();
  const start=async(action,mode,count)=>{
    await click(action);await page.waitForSelector(mode==='lesson'?'.race-ui.lesson':'.race-ui:not(.lesson)');
    const actual=await page.evaluate(()=>{
      const {race}=window.__havoc;
      return [race.practice?'lesson':race.mode,race.racers.length,race.track.region];
    });
    assert.deepEqual(actual,[mode,count,0]);
    return actual;
  };
  assert.match(await title(),/첫 레이스/);
  await shot('new');report.lesson=await start('continue','lesson',1);
  await page.waitForSelector('#guide:not(:empty)');await shot('lesson');
  report.skip=await start('skip','classic',8);
  await home();assert.equal((await profile()).races,0);
  await click('race-menu');
  assert.match(await page.locator('.race-dialog').innerText(),/선택 목표/);
  await page.locator('[data-mode=boss]').click();
  assert.match(await page.locator('.race-dialog').innerText(),/보스 연습.*해금은 제외/);
  assert.match(await page.locator('.race-ready').innerText(),/1:1 보스 연습/);
  await shot('practice');report.practice=await start('start','boss',2);
  assert.match(await page.locator('#race-mode').innerText(),/보스 연습/);
  await page.evaluate(()=>{
    const {race,scene}=window.__havoc;
    Object.assign(race,{time:120,countdown:0});
    Object.assign(race.player,{laps:[39,41],lastLap:80,lap:3,gate:race.track.gates*3,progress:race.track.length*3});
    race.progress(race.player,race.player.s,0,290);race.update();scene.resultDelay=1.7;
  });
  await page.waitForSelector('.results-card');
  const reward=await page.evaluate(()=>window.__havoc.race.result);
  assert.equal(reward.position,1);await shot('practice-result');await home();
  const saved=await profile();
  assert.equal(saved.credits,2500+reward.total);assert(!saved.bossWon);
  assert.deepEqual(saved.owned,['viper']);
  report.practiceWin={regular:reward.total,balance:saved.credits,bossWon:saved.bossWon,owned:saved.owned};
  const garage={credits:9234,selected:'volt',owned:['viper','volt'],upgrades:{volt:{engine:4}},best:37,settings:{racers:10}};
  for(const [label,data,mode] of [
    ['legacy',{races:3},'boss'],
    ['flag',{races:1,legacyBossAccess:true,tour:[{events:[0,0,0]}]},'boss'],
    ['partial',{races:3,tour:[{events:[3,0,0]}]},'combat'],
    ['complete',complete,'boss']
  ]){
    await seed({...garage,...data});
    const heading=await title(),initial=await profile();
    assert.equal(initial.legacyBossAccess,['legacy','flag'].includes(label));
    assert.equal(initial.credits,9234);assert.equal(initial.selected,'volt');
    assert.deepEqual(initial.owned,garage.owned);assert.equal(initial.upgrades.volt.engine,4);
    assert.equal(initial.best,37);assert.equal(initial.races,data.races);
    assert.equal(heading.includes('JACK IRON · 1:1 보스전'),mode==='boss');
    await page.evaluate(()=>window.__havoc.save());await home();
    assert.deepEqual(await profile(),initial);assert.equal(await title(),heading);
    await shot(label);
    const drivers=await start('continue',mode,mode==='boss'?2:10);
    report[label]={heading,drivers,legacy:initial.legacyBossAccess,selected:initial.selected,engine:initial.upgrades.volt.engine,credits:initial.credits};
    if(mode==='boss'){
      assert.equal(await page.locator('#race-mode').innerText(),'1:1 보스전');
      await click('pause');await click('quit');await click('home');
      await click('race-menu');
      assert.equal(await page.locator('.mode-card.selected').getAttribute('data-mode'),'classic');
      await page.locator('[data-mode=boss]').click();
      assert.match(await page.locator('.race-dialog').innerText(),/첫 우승 · BULLDOG/);
      assert.match(await page.locator('.race-ready').innerText(),/1:1 보스전/);
      await click('close-modal');
      report[label].normal=await start('classic','classic',10);
      await home();assert.deepEqual(await profile(),initial);
    }
  }
  await seed({...complete,bossWon:true,owned:['viper','bulldog']});
  assert.match(await title(),/다음 지역 달리기/);await shot('won');
}

async function fallback({page,click,shot,seed,defer,report}){
  await seed(complete);
  const player=defer('viper'),boss=defer('bulldog');
  await firstFrame(page,()=>click('continue'));
  await Promise.all([player.requested,boss.requested]);
  player.response.resolve('fail');
  const start=Date.now();
  await page.waitForFunction(()=>window.grid);
  report.waitMs=Date.now()-start;
  report.fallback=await page.evaluate(()=>window.grid.drivers);
  assert(report.fallback.every(driver=>driver[5]==='CANVAS'));
  const timeout=await shot('timeout',true);
  boss.response.resolve();
  await page.waitForFunction(()=>window.__havoc.scene.views[1].body.getObjectByName('painted-car').material.map.image instanceof HTMLImageElement);
  const late=await shot('late',true);
  const retry=defer('viper');retry.response.resolve();
  await click('pause');await firstFrame(page,()=>click('restart'));
  await page.waitForFunction(()=>window.grid);
  report.retry=await page.evaluate(()=>window.grid.drivers);
  assert(report.retry.every(driver=>driver[5]==='IMG'));
  const final=await shot('retry',true);
  async function pixels(left,top){
    const [first,second,third]=await Promise.all([timeout,late,final].map(buffer=>
      sharp(buffer).extract({left,top,width:36,height:36}).raw().toBuffer()));
    const delta=(from,to)=>from.reduce((sum,value,index)=>sum+Number(value!==to[index]),0);
    return [delta(first,second),delta(second,third)];
  }
  report.bossChanges=await pixels(583,445);
  report.playerChanges=await pixels(489,416);
  assert(report.bossChanges[0]>500&&report.bossChanges[1]===0);
  assert(report.playerChanges[0]===0&&report.playerChanges[1]>500);
}

async function prompts({page,click,shot,seed,report}){
  await seed({...complete,settings:{itemButton:true}});
  for(const [width,height] of [[320,568],[390,844],[667,375],[844,390]]){
    await page.setViewportSize({width,height});await shot('home-'+width);
    const reachable=await page.evaluate(()=>[...document.querySelectorAll('.hero-copy button')].filter(button=>{
      const rect=button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    }).map(button=>button.dataset.action));
    assert.deepEqual(reachable,['continue','classic','race-menu','online-menu']);
  }
  await firstFrame(page,()=>click('classic'));
  await page.waitForFunction(()=>window.grid);
  assert.equal(await page.locator('#guide').textContent(),'');
  report.layouts=[];
  for(const [width,height] of [[844,390],[667,375],[390,844],[320,568]]){
    await page.setViewportSize({width,height});
    const overlap=await page.evaluate(()=>{
      const {race,scene}=window.__havoc;
      race.countdown=0;race.time=.5;scene.resize();scene.updateCamera(0,1,true);scene.onFrame(race,60);
      scene.renderer.render(scene.world,scene.camera);
      const guide=document.querySelector('#guide').getBoundingClientRect();
      const overlap=['.item-status','.item-button','#minimap','#section-name','.speedometer','#countdown'].filter(selector=>{
        const rect=document.querySelector(selector).getBoundingClientRect();
        return guide.right>rect.left&&guide.left<rect.right&&guide.bottom>rect.top&&guide.top<rect.bottom;
      });
      const meter=document.querySelector('.speedometer').getBoundingClientRect();
      const center=scene.views[0].body.position.clone().project(scene.camera);
      if(meter.top<(1-center.y)*innerHeight/2+32)overlap.push('vehicle');
      return overlap;
    });
    await shot('intro-'+width);report.layouts.push({width,height,overlap});
  }
  report.messages=await page.evaluate(()=>{
    const game=window.__havoc,{race,scene}=game;
    const read=time=>{
      race.time=time;scene.onFrame(race,60);
      return document.querySelector('#guide').textContent;
    };
    const intro=read(1.8),idle=read(2.3);
    game.goto(.47);race.player.body.invincible=0;
    const active=read(13);
    for(let tick=0;tick<180;tick++)read(13+tick/60);
    const activeExpired=read(16);
    const rival=race.racers[1],player=race.player;
    Object.assign(rival.body,{x:player.body.x+80,y:player.body.y,invincible:0});
    player.body.forwardSpeed=300;
    rival.progress=player.progress+10;race.sunset.passes(race);
    rival.progress-=20;race.sunset.passes(race);
    return {intro,idle,active,activeExpired,achieved:read(16.1),expired:read(18.4),later:read(60)};
  });
  const messages=report.messages;
  assert.match(messages.intro,/선택 목표/);assert.match(messages.active,/지금 추월/);assert.match(messages.achieved,/목표 달성/);
  assert.deepEqual([messages.idle,messages.activeExpired,messages.expired,messages.later],['','','','']);
  assert(report.layouts.every(layout=>!layout.overlap.length));
}

async function distribution({context,page,click,shot,home,seed,defer,report}){
  report.cache=(await readFile('dist/sw.js','utf8')).match(/const CACHE="([^"]+)"/)[1];
  await seed(complete);await shot('home');
  const player=defer('viper'),boss=defer('bulldog');
  await click('continue');
  await Promise.all([player.requested,boss.requested]);
  const countdown=()=>page.waitForFunction(()=>document.querySelector('#countdown')?.textContent==='3');
  if(before)await countdown();
  else await page.waitForSelector('.loading-screen');
  assert.equal(await page.locator('#countdown').count(),Number(before));
  await shot(before?'grid':'loading');
  boss.response.resolve();player.response.resolve();
  if(before)return;
  await countdown();await shot('grid');
  assert.equal(await page.locator('#race-mode').innerText(),'1:1 보스전');
  assert.equal(await page.locator('#position em').innerText(),'/ 2');
  await page.waitForSelector('#guide.danger');await shot('warning');
  await home();
  if(report.mobile)await page.locator('[data-action=classic]').tap();
  else await click('classic');
  await countdown();assert.equal(await page.locator('#guide').textContent(),'');
  assert.equal(await page.locator('#position em').innerText(),'/ 8');
  await page.evaluate(()=>{
    window.inputs=[];
    for(const type of ['pointerdown','keydown'])addEventListener(type,event=>{
      if(!event.repeat)window.inputs.push([event.pointerType||event.code,event.target.closest('[data-control]')?.dataset.control??null,event.isTrusted]);
    },true);
  });
  await page.waitForFunction(()=>Number(document.querySelector('#speed').innerText)>40);
  assert.match(await page.locator('#guide').textContent(),/선택 목표/);
  const session=await context.newCDPSession(page);
  if(report.mobile){
    const button=await page.locator('[data-control=boost]').boundingBox();
    const steer={id:1,x:35,y:190};
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[steer]});
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[steer,{id:2,x:button.x+button.width/2,y:button.y+button.height/2}]});
  }else{
    await page.keyboard.down('d');await page.keyboard.down('Shift');
  }
  await page.waitForSelector('.speed-lines.boosting');
  report.input=await page.evaluate(()=>({events:window.inputs,speed:document.querySelector('#speed').innerText,nitro:document.querySelector('#nitro-value').innerText}));
  assert.deepEqual(report.input.events,report.mobile?[['touch','left',true],['touch','boost',true]]:[['KeyD',null,true],['ShiftLeft',null,true]]);
  if(report.mobile)await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else{await page.keyboard.up('Shift');await page.keyboard.up('d');}
  await page.waitForFunction(()=>document.querySelector('#guide').textContent==='');
  await shot('idle');
}

if(production){
  await run('desktop',false,distribution);
  await run('mobile',true,distribution);
}else{
  const cases=before?{desktop:comparison,mobile:comparison}:{desktop:comparison,mobile:comparison,saves,fallback,prompts};
  for(const [name,test] of Object.entries(cases)){
    if(process.argv.length===3||process.argv.slice(3).includes(name))await run(name,name==='mobile'||name==='prompts',test);
  }
}
