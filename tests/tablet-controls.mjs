import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',url=process.env.BASE_URL||'http://127.0.0.1:5178',output=process.env.OUTPUT_DIR||`artifacts/improvements/tablet-controls/${phase}`;
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true}),cdp=await page.context().newCDPSession(page);
const report={phase,url,browser:browser.version(),sizes:[],driving:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))report.warnings.push(m.text());});
const touch=async(type,touchPoints)=>{await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});await page.waitForTimeout(100);};
const point=async(action,id=1)=>{const b=await page.locator(`[data-control="${action}"]`).boundingBox();return {id,x:b.x+b.width/2,y:b.y+b.height/2};};
const steer=async()=>Number(await page.locator('.steer-pad').getAttribute('aria-valuenow'));
try{
  await page.goto(url);await page.getByRole('button',{name:'설정',exact:true}).tap();await page.locator('[name="controls"]').selectOption('joystick');
  await page.locator('[name="autoThrottle"]').uncheck();await page.getByRole('button',{name:'설정 저장'}).tap();
  await page.getByRole('button',{name:'빠른 경기',exact:true}).tap();await page.locator('[data-mode="time"]').tap();await page.getByRole('button',{name:'출발선으로'}).tap();
  await page.waitForFunction(()=>document.querySelector('#countdown')?.textContent==='');await page.evaluate(()=>document.fonts.ready);
  for(const [width,height] of [[800,1280],[1280,800],[600,960],[1600,1000],[390,844],[844,390]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(200);
    await page.locator('[data-action="resume"]').tap();
    for(const scale of [.75,1,1.3]){
      const size=await page.locator('.race-ui').evaluate((el,scale)=>{
        el.style.setProperty('--button-scale',String(scale));
        const pad=document.querySelector('.steer-pad').getBoundingClientRect(),thumb=document.querySelector('.stick-thumb').getBoundingClientRect();
        return {pad:pad.width,thumb:thumb.width};
      },scale);
      report.sizes.push({width,height,scale,...size});
      if(phase!=='before'){
        const tablet=width>=600&&height>=600,base=tablet?160:width<=800?95:100;
        assert(Math.abs(size.pad-Math.max(84,base*scale))<1,'Joystick must follow device size and saved control scale');
        assert(Math.abs(size.thumb-(tablet?68:48)*scale)<1,'Thumb must grow with its pad');
      }
      if(scale===1&&(width===800||width===1280))await page.screenshot({path:`${output}/${width}x${height}.webp`,type:'webp',quality:85});
      if(width>=600&&height>=600){
        const a=await point('steer');await touch('touchStart',[a]);await touch('touchMove',[{...a,x:a.x+3}]);assert.equal(await steer(),0);
        await touch('touchMove',[{...a,x:a.x+56}]);assert.equal(await steer(),1,'Full right steering within 56 CSS pixels');
        await touch('touchMove',[{...a,x:a.x-56}]);assert.equal(await steer(),-1,'Full left steering within 56 CSS pixels');
        await touch('touchCancel',[]);assert.equal(await steer(),0);
      }
    }
    await page.locator('.race-ui').evaluate(el=>el.style.setProperty('--button-scale','1'));
  }
  const dev=await page.evaluate(()=>!!window.__havoc);
  if(dev)for(const [width,height] of [[800,1280],[1280,800]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(200);
    if(await page.locator('.pause-dialog').count())await page.locator('[data-action="resume"]').tap();
    await page.evaluate(async()=>{
      const h=window.__havoc,{createBody}=await import('/src/physics.ts');h.race.paused=true;h.race.countdown=0;h.race.time=4;h.goto(.29);h.profile.settings.autoThrottle=true;
      const b=h.race.player.body,s=h.scene;Object.assign(b,createBody(b.spec,b.upgrades,b.x,b.y,b.heading));b.vx=Math.cos(b.heading)*350;b.vy=Math.sin(b.heading)*350;b.forwardSpeed=350;
      s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(h.race.player,0,1);s.controls.clear();
      window.tabletDrive={done:false,charge:0};s.renderer.setAnimationLoop(time=>{s.update(time);if(!h.race.paused){window.tabletDrive.charge=Math.max(window.tabletDrive.charge,b.driftCharge);if(h.race.time>=5){h.race.paused=true;window.tabletDrive.done=true;}}});
    });
    const a=await point('steer'),drift=await point('drift',2);await touch('touchStart',[a,drift]);await touch('touchMove',[{...a,x:a.x+56},drift]);
    await page.evaluate(()=>window.__havoc.race.paused=false);await page.waitForFunction(()=>window.tabletDrive.done);
    const state=await page.evaluate(()=>({charge:window.tabletDrive.charge,steer:window.__havoc.race.player.input.steer,speed:window.__havoc.race.player.body.forwardSpeed,drifting:window.__havoc.race.player.body.drifting}));
    assert(state.charge>.4&&state.steer===1&&state.drifting,'Two-thumb cornering and drift reward must work on the larger pad');
    report.driving.push({width,height,...state});await page.screenshot({path:`${output}/${width}-corner.webp`,type:'webp',quality:85});await touch('touchEnd',[]);
  }
  // Save through the actual settings form, then reload to verify persistence and pad sizing.
  await page.setViewportSize({width:1280,height:800});await page.locator('[data-action="pause"]').tap();
  await page.getByRole('button',{name:'설정',exact:true}).tap();await page.locator('[name="buttonSize"]').fill('1.3');await page.getByRole('button',{name:'설정 저장'}).tap();
  await page.locator('[data-action="resume"]').tap();await page.reload();await page.getByRole('button',{name:'빠른 경기',exact:true}).tap();await page.locator('[data-mode="time"]').tap();await page.getByRole('button',{name:'출발선으로'}).tap();
  report.persistedPad=(await page.locator('.steer-pad').boundingBox()).width;
  if(phase!=='before')assert(Math.abs(report.persistedPad-208)<1,'Saved 130% tablet pad remains 208px after reload');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
