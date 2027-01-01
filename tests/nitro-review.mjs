import {chromium} from 'playwright';
import {build} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const phase=process.argv[2]??'after',production=phase==='production';
assert(['before','after','production'].includes(phase));
const output='artifacts/improvements/nitro-toggle/'+phase;
const root=production?'dist':'test-results/nitro-'+phase;
const base='http://127.0.0.1:5198/road-havoc/';
await mkdir(output,{recursive:true});
if(!production)await build({logLevel:'warn',define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},build:{outDir:root}});
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:844,height:390},deviceScaleFactor:2,serviceWorkers:'block'});
const page=await context.newPage(),cdp=await context.newCDPSession(page);
page.setDefaultTimeout(18000);
const report={phase,base,browser:browser.version(),errors:[],states:{}};
page.on('pageerror',error=>report.errors.push(error.message));
await context.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base))return route.abort();
  return route.fulfill({path:root+'/'+(url.slice(base.length).split('?')[0]||'index.html')});
});
const shot=name=>page.screenshot({path:output+'/'+name+'.jpg',quality:90});
const action=name=>page.locator('[data-action="'+name+'"]').first().tap();
const control=name=>page.locator('[data-control="'+name+'"]');
const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
async function point(name,id=1){
  const rect=await control(name).boundingBox();
  return {id,x:rect.x+rect.width/2,y:rect.y+rect.height/2};
}
async function tap(button){
  await touch('touchStart',button);await touch('touchEnd');
}
async function rapid(button){
  const now=Date.now()/1000;
  for(const [type,offset] of [['touchStart',0],['touchEnd',.05],['touchStart',.12],['touchEnd',.17]]){
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[button]:[],timestamp:now+offset});
  }
  const events=await page.evaluate(()=>window.events.slice(-4));
  assert(events.every(event=>event[1]==='boost'&&event[2]));
  assert.deepEqual(events.map(event=>event[4]),['true','true','false','false']);
  assert(events[2][3]-events[1][3]<100);
  await off();
}
async function sample(label){
  const state=await page.evaluate(()=>{
    const race=window.__havoc?.race,player=race?.player,button=document.querySelector('.boost-button');
    return {time:race?.time,boost:player?.input.boost,using:player?.body.boosting,nitro:player?.body.nitro,item:player?.item,
      steer:player?.input.steer,display:button.innerText,pressed:button.getAttribute('aria-pressed'),
      streaks:document.querySelector('.speed-lines').classList.contains('boosting'),meter:Number(document.querySelector('#nitro-value').textContent)};
  });
  report.states[label]=state;
  if(phase==='after'){
    assert.equal(state.meter,Math.round(state.nitro),label);
    assert.equal(state.streaks,state.using,label);
    if(['paused','blur','finish','restart','retry','resume','refill','still-off'].includes(label)){
      assert(!state.boost&&!state.using&&state.pressed==='false',label);
    }
  }
  return state;
}
async function quick(mode='classic'){
  await action('race-menu');await page.locator('[data-mode="'+mode+'"]').tap();await action('start');
  await page.waitForSelector('.race-ui');
}
const driving=()=>page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>40);
async function before(){
  await quick();await driving();
  const button=await point('boost');
  await sample('start');await touch('touchStart',button);
  await page.waitForSelector('.speed-lines.boosting');await sample('down');await shot('down');
  await touch('touchEnd');await page.waitForFunction(()=>!window.__havoc.race.player.body.boosting);
  assert.equal((await sample('release')).boost,false);await shot('release');
  await page.evaluate(()=>window.__havoc.setItem('shield'));
  await tap(button);await tap(button);
  await page.waitForFunction(()=>window.__havoc.race.player.body.shieldTime>0);
  assert.equal((await sample('double')).item,null);await shot('double');
}

const active=()=>page.waitForSelector('.boost-button.active[aria-pressed="true"]');
const off=()=>page.waitForFunction(()=>{
  const game=window.__havoc;
  return document.querySelector('.nitro-state')?.textContent==='OFF'&&!document.querySelector('.speed-lines.boosting')&&
    (!game||!game.race.player.input.boost&&!game.race.player.body.boosting);
});
async function switches(){
  await quick();await driving();
  const button=await point('boost');
  const start=await sample('start');
  await tap(button);await active();
  assert.equal(await page.locator('.boost-button.pressed').count(),0);
  const on=await sample('release');
  assert.equal(on.pressed,'true');assert.match(on.display,/ON/);
  await page.waitForFunction(meter=>Number(document.querySelector('#nitro-value').textContent)<meter-3,start.meter);
  await shot('release');
  const later=await sample('later');
  assert(later.meter<start.meter&&later.pressed==='true');
  if(!production)assert(later.nitro<on.nitro&&later.using&&later.boost);
  await tap(button);await off();
  const stopped=await sample('stop');await shot('stop');
  const settled=await sample('settled');
  assert.equal(stopped.pressed,'false');assert.match(stopped.display,/OFF/);
  assert(settled.meter>=stopped.meter-1);
  if(!production)assert(!settled.using&&!settled.boost&&settled.nitro>=stopped.nitro);
  await rapid(button);await sample('rapid');
  await action('pause');await action('restart');await driving();
  await touch('touchStart',button);await active();
  await touch('touchMove',{...button,x:button.x+2});
  await page.waitForFunction(()=>Number(document.querySelector('#nitro-value').textContent)<58);
  assert.equal((await sample('held')).pressed,'true');
  await touch('touchCancel');await off();await sample('cancel');
  await page.keyboard.down('Shift');await active();await sample('shift');
  await page.keyboard.up('Shift');await off();await sample('shift-up');
  if(!production){
    await page.keyboard.down('s');
    await page.waitForFunction(()=>window.__havoc.race.player.input.brake);
    await tap(button);
    await page.waitForFunction(()=>window.__havoc.race.player.input.boost);
    const braking=await sample('brake');
    assert(!braking.using&&braking.pressed==='true'&&braking.display.includes('ON 대기'));
    await shot('brake');
    assert.equal((await sample('brake-held')).nitro,braking.nitro);
    await tap(button);await off();await page.keyboard.up('s');
  }
}

async function items(){
  await page.evaluate(()=>{
    const game=window.__havoc;
    game.setItem('shield');
    const previous=game.scene.onEvent;window.uses=0;
    game.scene.onEvent=event=>{if(event.type==='item'&&event.racer===0)window.uses++;previous(event);};
  });
  const button=await point('boost');
  await rapid(button);
  assert.equal((await sample('double')).item,'shield');await shot('double');
  const left={id:1,x:18,y:190},item=await point('item',2);
  await touch('touchStart',left);await touch('touchStart',left,item);
  await page.waitForFunction(()=>window.uses===1&&window.__havoc.race.player.input.steer===-1);
  await shot('steer-item');await touch('touchEnd');
  assert.equal(await page.evaluate(()=>window.uses),1);
  await page.waitForFunction(()=>!window.__havoc.race.player.input.steer);
}

async function lifecycle(){
  await page.evaluate(async()=>{
    const game=window.__havoc,profile=game.profile;
    profile.owned.push('volt');profile.selected='volt';profile.upgrades.volt={...profile.upgrades.viper,engine:3};
    profile.settings.itemButton=false;profile.credits=9021;await game.save();
  });
  await page.reload();await page.waitForSelector('.hero-cta');
  await action('settings');
  assert.equal(await page.locator('[name=itemButton]').count(),0);
  assert.match(await page.locator('#settings-form').innerText(),/한 번 탭하면 켜지고/);
  await page.locator('#settings-form button[type=submit]').tap();await page.waitForSelector('.modal',{state:'detached'});
  await page.reload();await page.waitForSelector('.hero-cta');
  report.legacy=await page.evaluate(()=>{
    const profile=window.__havoc.profile;
    return [profile.settings.itemButton,profile.credits,profile.selected,profile.upgrades.volt.engine];
  });
  assert.deepEqual(report.legacy,[true,9021,'volt',3]);
  await quick('combat');await driving();assert(await control('item').isVisible());
  const button=await point('boost');
  await tap(button);await active();await action('pause');
  await page.waitForSelector('.pause-dialog');
  assert.equal((await sample('paused')).pressed,'false');
  await action('resume');await off();await sample('resume');
  await tap(button);await active();
  await page.evaluate(()=>document.body.appendChild(document.createElement('iframe')).contentWindow.focus());
  await page.waitForSelector('.pause-dialog');assert.equal((await sample('blur')).pressed,'false');
  await page.evaluate(()=>document.querySelector('iframe').remove());
  await action('resume');await off();
  await page.evaluate(()=>window.__havoc.race.player.body.nitro=60);
  await tap(button);await active();await action('pause');await action('restart');
  await page.waitForFunction(()=>window.__havoc.race.countdown>0);
  await off();await sample('restart');await driving();
  await page.evaluate(()=>{
    const {race,scene}=window.__havoc;
    race.player.body.nitro=9;window.cutoff=false;
    const original=scene.update.bind(scene);
    scene.update=time=>{original(time);if(race.player.body.nitroExhausted)window.cutoff=true;};
  });
  await tap(button);
  await page.waitForFunction(()=>window.cutoff&&window.__havoc.race.player.body.nitro>1);
  await off();const refilled=await sample('refill');await shot('refill');
  await page.waitForFunction(value=>window.__havoc.race.player.body.nitro>value+.8,refilled.nitro);
  const stillOff=await sample('still-off');assert(!stillOff.boost&&!stillOff.using&&stillOff.pressed==='false');
  await page.evaluate(()=>window.__havoc.race.player.body.nitro=80);
  await tap(button);await active();
  await page.evaluate(()=>{
    const {race}=window.__havoc;
    race.time=120;
    Object.assign(race.player,{laps:[39,41],lastLap:80,lap:3,gate:race.track.gates*3,progress:race.track.length*3});
    race.progress(race.player,race.player.s,0,290);
  });
  await page.waitForFunction(()=>window.__havoc.race.result);
  const finish=await sample('finish');assert.equal(finish.pressed,'false');
  await page.waitForSelector('.results-card');await action('restart');await off();
  assert.equal((await sample('retry')).pressed,'false');
}

async function restrictedModes(){
  for(const mode of ['time','lesson']){
    await page.reload();await page.waitForSelector('.hero-cta');
    if(mode==='lesson'){
      await page.evaluate(async()=>{const game=window.__havoc;game.profile.races=0;game.profile.harbor.intro=false;game.profile.tour[0].events=[0,0,0];await game.save();});
      await page.reload();await action('continue');await page.waitForSelector('.lesson');
    }else await quick('time');
    assert.equal(await control('item').count(),0);
    assert(!await page.locator('.item-status').isVisible());
    await page.waitForFunction(()=>window.__havoc.race.time>.05);
    await page.evaluate(()=>window.__havoc.setItem('shield'));
    await page.keyboard.press('e');await shot(mode);
    assert.equal((await sample(mode)).item,'shield');
  }
}

async function layouts(){
  report.layouts=[];
  for(const [width,height] of [[390,844],[320,568],[568,320],[667,375],[844,390]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('#game canvas').getBoundingClientRect().width===innerWidth);
    if(await page.locator('.pause-dialog').count())await action('resume');
    const conflicts=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.touch-controls button,[data-action=pause],#minimap,.speedometer,#guide')];
      const issues=[];
      for(const node of nodes){
        const rect=node.getBoundingClientRect();
        if(node.matches('button')&&!node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))issues.push('blocked '+node.className);
        for(const other of nodes.slice(nodes.indexOf(node)+1)){
          const next=other.getBoundingClientRect();
          if(Math.min(rect.right,next.right)>Math.max(rect.left,next.left)&&Math.min(rect.bottom,next.bottom)>Math.max(rect.top,next.top))issues.push([node.className||node.id,other.className||other.id]);
        }
      }
      return issues;
    });
    report.layouts.push({width,height,conflicts});
    await shot('hud-'+width);
  }
  assert(report.layouts.every(view=>!view.conflicts.length));
}

try{
  const bundle=page.waitForResponse(response=>response.url().startsWith(base+'assets/index-')&&response.url().endsWith('.js'));
  await page.goto(base);await page.waitForSelector('.hero-cta');
  const loaded=await bundle,body=await loaded.body();
  assert(body.equals(await readFile(root+'/'+loaded.url().slice(base.length))));
  assert.equal(await page.evaluate(()=>!!window.__havoc),!production);
  report.build=loaded.url();report.sha256=createHash('sha256').update(body).digest('hex');
  await page.evaluate(()=>{
    window.events=[];
    for(const type of ['pointerdown','pointerup','pointercancel','keydown','keyup'])addEventListener(type,event=>{
      const key=event.code||event.target.closest('[data-control]')?.dataset.control;
      if(key)window.events.push([type,key,event.isTrusted,Math.round(event.timeStamp),document.querySelector('.boost-button')?.getAttribute('aria-pressed')]);
    });
  });
  if(phase==='before')await before();
  else{
    await switches();
    if(!production)await items();
    await layouts();
    report.inputs=await page.evaluate(()=>window.events);
    if(!production){await lifecycle();await restrictedModes();}
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  report.inputs??=await page.evaluate(()=>window.events).catch(()=>[]);
  await writeFile(output+'/report.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
