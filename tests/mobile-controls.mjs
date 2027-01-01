import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const url=process.env.BASE_URL||'http://127.0.0.1:5178';
const output=process.env.OUTPUT_DIR||'artifacts/mobile-controls';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const page=await context.newPage(),cdp=await context.newCDPSession(page);
const report={url,browser:browser.version(),checks:[],layouts:0,errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
await mkdir(output,{recursive:true});
const point=async(action,id=1)=>{
  const b=await page.locator(`[data-control="${action}"]`).boundingBox();
  return {id,x:b.x+b.width/2,y:b.y+b.height/2};
};
const touch=async(type,touchPoints)=>{
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await page.waitForTimeout(60);
};
const steer=async()=>Number(await page.locator('.steer-pad').getAttribute('aria-valuenow'));
const expectSteer=async(min,max=min)=>{
  const start=Date.now();
  await page.waitForFunction(({min,max})=>{const value=Number(document.querySelector('.steer-pad')?.getAttribute('aria-valuenow'));return value>=min&&value<=max;},{min,max},{timeout:1000});
  report.longestSteeringWaitMs=Math.max(report.longestSteeringWaitMs||0,Date.now()-start);
};
const pressed=async action=>page.locator(`[data-control="${action==='brake'?'drift':action}"].pressed${action==='brake'?'.secondary-pressed':':not(.secondary-pressed)'}`).count();
const doubleHold=async(action,held=[],id=2)=>{
  // Keep the short tap within the gesture window even under software WebGL.
  const p=await point(action,id),now=Date.now()/1000;
  for(const [type,touchPoints,timestamp] of [['touchStart',[...held,p],now],['touchEnd',[p],now+.06],['touchStart',[...held,p],now+.14]]){
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp});
  }
  await page.waitForSelector('[data-control=drift].secondary-pressed');
  return p;
};
const resize=async(width,height,stayPaused=false)=>{
  const previous=page.viewportSize();
  const rotated=(width>height)!==(previous.width>previous.height);
  await page.setViewportSize({width,height});
  await page.waitForFunction(()=>{const b=document.querySelector('#game canvas').getBoundingClientRect();return Math.abs(b.width-innerWidth)<2&&Math.abs(b.height-innerHeight)<2;});
  if(rotated){
    await page.waitForSelector('.pause-dialog');
    if(!stayPaused)await page.locator('[data-action=resume]').tap();
  }
  assert.equal(await page.locator('.pause-dialog').count(),Number(stayPaused));
};
const neutral=async()=>{
  assert.equal(await page.locator('[data-control].pressed').count(),0);
  if(await page.locator('.steer-pad').count()){
    await expectSteer(0);
    assert.equal(await page.locator('.stick-thumb').evaluate(el=>el.style.transform),'');
  }
};
async function settings(mode,inRace=false){
  if(inRace)await page.locator('[data-action="pause"]').tap();
  await page.getByRole('button',{name:'설정',exact:true}).tap();
  await page.locator('[name="controls"]').selectOption(mode);
  await page.locator('[name="autoThrottle"]').uncheck();
  await page.getByRole('button',{name:'설정 저장'}).tap();
  await page.locator('#settings-form').waitFor({state:'detached'});
  if(inRace)await page.locator('[data-action="resume"]').tap();
}
try{
  await page.goto(url);
  await page.getByRole('button',{name:'빠른 경기',exact:true}).waitFor();
  await settings('joystick');
  await page.getByRole('button',{name:'빠른 경기',exact:true}).tap();
  await page.locator('[data-mode="time"]').tap();
  await page.getByRole('button',{name:'출발선으로'}).tap();
  await page.waitForFunction(()=>document.querySelector('#countdown')?.textContent==='');
  await page.evaluate(()=>document.fonts.ready);
  const dev=await page.evaluate(()=>!!window.__havoc);
  assert.equal(Number(await page.locator('#speed').textContent()),0);
  let a=await point('steer');
  await touch('touchStart',[a]);
  await touch('touchMove',[{...a,x:a.x+3}]);await expectSteer(0);
  await touch('touchMove',[{...a,x:a.x+20}]);await expectSteer(.3,.6);
  await touch('touchMove',[{...a,x:a.x+40}]);await expectSteer(1);
  await touch('touchMove',[{...a,x:a.x-40}]);await expectSteer(-1);
  await touch('touchMove',[{...a,x:220,y:300}]);await expectSteer(1);
  await touch('touchEnd',[]);await neutral();
  report.checks.push('3px jitter ignored; proportional steering; full lock at 40px; off-pad capture and release');

  await touch('touchStart',[a]);
  a={...a,x:a.x+30};await touch('touchMove',[a]);await expectSteer(.5,1);const held=await steer();
  const extra={...a,id:2,x:a.x-45,y:a.y+15};
  await touch('touchStart',[a,extra]);
  // CDP touchEnd lists the contacts to release, not the contacts that remain down.
  await touch('touchEnd',[extra]);assert.equal(await steer(),held);assert.equal(await pressed('steer'),1);
  await touch('touchMove',[{...a,x:a.x+10}]);await expectSteer(1);
  await touch('touchEnd',[]);await neutral();
  report.checks.push('Extra steering finger cannot steal or cancel the active finger');

  const boost=await point('boost'),secondBoost={...boost,id:2,x:boost.x+8};
  await touch('touchStart',[boost,secondBoost]);await touch('touchEnd',[secondBoost]);
  assert.equal(await pressed('boost'),1);await touch('touchEnd',[]);await neutral();
  report.checks.push('Releasing one of two fingers on a button keeps the remaining press active');

  a=await point('steer');const slideDrift=await point('drift',2),slideBoost=await point('boost',2);
  await touch('touchStart',[a,slideDrift]);a={...a,x:a.x+30};
  for(const [finger,action] of [[slideBoost,'boost'],[slideDrift,'drift']]){
    await touch('touchMove',[a,finger]);await expectSteer(.5,1);
    await page.waitForFunction(action=>document.querySelector(`[data-control="${action}"]`)?.classList.contains('pressed'),action,{timeout:1000});
    for(const name of ['drift','boost','brake'])assert.equal(await pressed(name),Number(name===action),`${action}/${name}`);
  }
  await touch('touchMove',[a,slideBoost]);
  await page.locator('[data-control="boost"].pressed').waitFor({timeout:1000});
  assert.equal(await pressed('boost'),1);
  const d=await page.locator('[data-control="drift"]').boundingBox(),b=await page.locator('[data-control="boost"]').boundingBox();
  const gap={...slideBoost,x:(d.x+d.width+b.x)/2};
  assert.equal(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('[data-control]'),gap),false);
  await touch('touchMove',[a,gap]);
  // Software WebGL can deliver the coalesced move after the 60 ms touch helper returns.
  await page.locator('[data-control="boost"].pressed').waitFor({state:'detached',timeout:1000});
  assert.equal(await pressed('boost'),0);
  assert.equal(await pressed('drift'),0);
  assert.equal(await pressed('steer'),1);
  await touch('touchEnd',[]);await neutral();
  report.checks.push('Two-thumb sliding switches drift/nitro, never triggers a secondary action, releases in the gap and leaves no stuck buttons');

  await touch('touchStart',[boost,secondBoost]);const movingDrift=await point('drift',2);
  await touch('touchMove',[boost,movingDrift]);assert.equal(await pressed('boost'),1);assert.equal(await pressed('drift'),1);
  await touch('touchEnd',[movingDrift]);assert.equal(await pressed('boost'),1);assert.equal(await pressed('drift'),0);
  await touch('touchCancel',[]);await neutral();
  report.checks.push('Sliding and releasing one finger preserves another finger holding the original button');

  a=await point('steer');const drift=await point('drift',2),nitro=await point('boost',3),gas=await point('throttle',4);
  await touch('touchStart',[a,drift,nitro,gas]);a={...a,x:a.x+30};
  await touch('touchMove',[a,drift,nitro,gas]);await expectSteer(.5,1);
  await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>20);
  assert((await steer())>.5);for(const action of ['drift','boost','throttle'])assert.equal(await pressed(action),1);
  if(dev){const input=await page.evaluate(()=>window.__havoc.race.player.input);assert(input.steer>.5&&input.drift&&input.boost&&input.throttle===1);}
  await touch('touchEnd',[nitro]);assert.equal(await pressed('boost'),0);assert.equal(await pressed('drift'),1);assert((await steer())>.5);
  await touch('touchEnd',[drift]);await doubleHold('drift',[a,gas],5);
  assert.equal(await pressed('brake'),1);
  if(dev)await page.waitForFunction(()=>window.__havoc.race.player.input.brake);
  await touch('touchCancel',[]);await neutral();
  report.checks.push('Four simultaneous touches steer, drift, boost and accelerate; selective release, brake and cancellation work');

  assert.equal(await page.locator('[data-control=item]').count(),0);
  await page.reload();
  await page.locator('[data-action=race-menu]').first().tap();
  await page.locator('[data-mode=classic]').tap();
  await page.locator('[data-action=start]').tap();
  await page.waitForSelector('[data-control=item]');
  await page.waitForFunction(()=>document.querySelector('#timer').textContent!=='00:00.00');
  if(dev){
    await page.evaluate(()=>{window.__havoc.setItem('repair');window.itemUses=0;const scene=window.__havoc.scene,original=scene.onEvent;scene.onEvent=e=>{if(e.type==='item'&&e.racer===0)window.itemUses++;original(e);};});
    a=await point('steer');await touch('touchStart',[a]);a={...a,x:a.x+30};await touch('touchMove',[a]);await touch('touchStart',[a,await point('item',2)]);
    assert.equal(await pressed('boost'),0);assert.equal(await pressed('item'),1);
    await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.itemUses),1);assert((await steer())>.5);
    await touch('touchEnd',[]);report.checks.push('ITEM uses an item once while steering with another finger');
  }

  a=await point('steer');await touch('touchStart',[a]);await touch('touchMove',[{...a,x:a.x+30}]);
  await page.locator('[data-action="pause"]').tap();await neutral();await touch('touchEnd',[]);
  await page.locator('[data-action="resume"]').tap();await neutral();
  await page.waitForFunction(()=>document.querySelector('#timer').textContent!=='00:00.00');
  a=await point('steer');const nitroHold=await point('boost',2);
  await touch('touchStart',[a,nitroHold]);await touch('touchMove',[{...a,x:a.x+30},nitroHold]);
  await expectSteer(.5,1);
  const nitroState=()=>page.locator('.boost-button').getAttribute('aria-pressed');
  assert.equal(await nitroState(),'true');
  await resize(844,390,true);await neutral();assert.equal(await nitroState(),'false');
  const frozen=await page.locator('#timer').textContent();
  await touch('touchEnd',[]);
  await page.screenshot({path:output+'/rotated-pause.png'});
  await resize(390,844,true);await page.waitForTimeout(500);
  assert.equal(await page.locator('#timer').textContent(),frozen);
  await page.locator('[data-action=resume]').tap();
  await page.waitForFunction(time=>document.querySelector('#timer').textContent>time,frozen);
  await neutral();assert.equal(await nitroState(),'false');
  report.checks.push('Two rotations freeze the timer until resume and release joystick and nitro');

  const sizes=[[320,568],[360,800],[390,844],[430,932],[568,320],[667,375],[844,390],[600,960],[640,960],[800,1280],[1280,800],[1600,1000]];
  for(const mode of ['joystick','drag','buttons']){
    await resize(390,844);
    if(mode!=='joystick')await settings(mode,true);
    if(mode==='drag'){
      a=await point('steer');await touch('touchStart',[a]);await touch('touchMove',[{...a,x:a.x+50}]);await expectSteer(1);await touch('touchEnd',[]);await neutral();
    }
    if(mode==='buttons'){
      const left=await point('left'),right=await point('right',2);
      await touch('touchStart',[left,right]);assert.equal(await pressed('left'),1);assert.equal(await pressed('right'),1);
      if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),0);
      await touch('touchEnd',[left]);assert.equal(await pressed('right'),1);
      if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),1);
      await touch('touchEnd',[]);await neutral();
      await touch('touchStart',[left]);await touch('touchMove',[{...right,id:left.id}]);
      assert.equal(await pressed('left'),0);assert.equal(await pressed('right'),1);
      if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),1);
      await touch('touchEnd',[]);await neutral();
      await touch('touchStart',[left]);await touch('touchMove',[{id:left.id,x:195,y:380}]);
      assert.equal(await pressed('left'),0);assert.equal(await pressed('right'),0);
      if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),0);
      const drift=await point('drift');await touch('touchMove',[drift]);assert.equal(await pressed('drift'),1);
      if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),0);
      await touch('touchCancel',[]);await neutral();
      for(const action of ['drift','boost','throttle']){
        await touch('touchStart',[await point(action)]);assert.equal(await pressed(action),1);
        if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),0,`${action} must override the steering region underneath`);
        await touch('touchEnd',[]);await neutral();
      }
      await touch('touchStart',[left]);await page.locator('[data-action="pause"]').tap();await neutral();
      await touch('touchEnd',[]);await page.locator('[data-action="resume"]').tap();await neutral();
      await touch('touchStart',[await point('right')]);await resize(844,390,true);await neutral();await touch('touchCancel',[]);
      await page.locator('[data-action=resume]').tap();await neutral();
      report.checks.push('Screen edges steer; center releases; foreground actions do not steer; pause/orientation clear edge highlights and input');
    }
    for(const [width,height] of sizes){
      await resize(width,height);
      for(const scale of [.75,1,1.3])for(const lift of [0,100]){
        // Exercise the same CSS values emitted by the saved settings without repeated form submissions.
        const problems=await page.evaluate(({scale,lift})=>{
          const controls=document.querySelector('.race-ui');controls.style.setProperty('--button-scale',scale);controls.style.setProperty('--control-height',`${lift}px`);
          const rects=[...document.querySelectorAll('[data-control],[data-action="pause"],[data-action="reset"]')].map(el=>({action:el.dataset.control||el.dataset.action,zone:el.classList.contains('edge-steer'),...el.getBoundingClientRect().toJSON()})),problems=[];
          if(innerWidth<=720&&innerHeight>innerWidth){
            const meter=document.querySelector('.speedometer').getBoundingClientRect();
            for(const r of rects)if(!r.zone&&Math.min(r.right,meter.right)>Math.max(r.left,meter.left)&&Math.min(r.bottom,meter.bottom)>Math.max(r.top,meter.top))problems.push(`instruments obscured by ${r.action}`);
          }
          for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
            const a=rects[i],b=rects[j];if(a.zone!==b.zone)continue;
            if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+.5&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.5)problems.push(`overlap ${a.action}/${b.action}`);
          }
          for(const r of rects){
            if(r.action!=='reset'&&(r.width<44||r.height<44))problems.push(`small ${r.action}`);
            if(r.zone&&(Math.abs(r.width-innerWidth*.35)>.5||r.height!==innerHeight||r.top!==0||(r.action==='left'?r.left!==0:r.right!==innerWidth)))problems.push(`incorrect screen region ${r.action}`);
            if(r.left<0||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight)problems.push(`offscreen ${r.action}`);
            const target=document.elementFromPoint(r.zone?(r.action==='left'?8:innerWidth-8):r.x+r.width/2,r.y+r.height/2);
            const hit=target?.closest('[data-control],[data-action="pause"],[data-action="reset"]');
            if((hit?.dataset.control||hit?.dataset.action)!==r.action)problems.push(`blocked ${r.action} by ${target?.className}`);
          }
          return problems;
        },{scale,lift});
        assert.deepEqual(problems,[],JSON.stringify({width,height,mode,scale,lift}));report.layouts++;
        if(scale===1&&lift===0&&mode==='joystick'&&(width===390||width===844))await page.screenshot({path:`${output}/${width}x${height}.png`});
      }
      if(mode==='buttons')for(const y of [height*.28,height*.55,height*.84])for(const [x,action] of [[8,'left'],[width-8,'right']]){
        await touch('touchStart',[{id:1,x,y}]);assert.equal(await pressed(action),1,`${width}×${height} ${action} at ${x},${y}`);
        if(dev)assert.equal(await page.evaluate(()=>window.__havoc.race.player.input.steer),action==='left'?-1:1);
        await touch('touchEnd',[]);await neutral();
      }
    }
    await page.locator('.race-ui').evaluate(el=>{el.style.setProperty('--button-scale','1');el.style.setProperty('--control-height','0px');});
  }
  report.checks.push('All three control modes: 216 layouts; no overlapping foreground controls or offscreen targets; transparent steering zones span each outer 35%; 72 native edge probes pass; pause/reset/actions stay clickable above the zones');
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();
}
console.log(JSON.stringify(report,null,2));
