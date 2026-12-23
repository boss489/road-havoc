import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const output='artifacts/jump';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const page=await context.newPage(),report={checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
try{
  await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).tap();
  await page.locator('[data-mode="time"]').tap();await page.getByRole('button',{name:'출발선으로'}).tap();
  await page.waitForFunction(()=>!!window.__havoc.scene?.views.length);
  await page.evaluate(async()=>{
    const h=window.__havoc,{track}=await import('/src/track.ts'),s=h.scene,r=h.race,b=r.player.body,p=track.shortcut[8];
    r.paused=true;r.countdown=0;r.time=5;h.profile.settings.autoThrottle=false;
    b.x=b.px=p.x;b.y=b.py=p.y;b.heading=b.previousHeading=p.heading;
    b.vx=Math.cos(p.heading)*300;b.vy=Math.sin(p.heading)*300;b.z=b.vz=b.jumpCooldown=0;
    r.player.s=r.player.previousS=r.player.progress=p.s;r.player.hint=-1;
    s.cameraAngle=-p.heading-Math.PI/2;s.cameras.main.setRotation(s.cameraAngle).setZoom(.85);
    const look=s.scale.height*.18/.85;s.cameraX=b.x+Math.sin(-s.cameraAngle)*look;s.cameraY=b.y-Math.cos(s.cameraAngle)*look;
    s.cameras.main.centerOn(s.cameraX,s.cameraY);s.drawCar(r.player,0);s.drawTrackObjects();
    window.jumpCheck={stage:'ground',samples:[],events:[]};
    const original=s.onEvent;s.onEvent=e=>{if(e.type==='jump')window.jumpCheck.events.push(e.text);original(e);};
  });
  await page.screenshot({path:`${output}/ground.png`});
  await page.evaluate(()=>{
    const h=window.__havoc,r=h.race,b=r.player.body,v=h.scene.views[0],check=window.jumpCheck;
    check.baseWidth=v.body.displayWidth;check.baseHeight=v.body.displayHeight;check.baseShadow=v.shadow.displayWidth;
    check.stage='takeoff';r.paused=false;
    function sample(){
      if(!r.paused){
        check.samples.push({z:b.z,vz:b.vz,scale:v.body.displayWidth/check.baseWidth,aspect:v.body.displayWidth/v.body.displayHeight,shadow:v.shadow.displayWidth/check.baseShadow,alpha:v.shadow.alpha});
        if(check.stage==='takeoff'&&b.z>20&&b.vz<=0){check.stage='apex';r.paused=true;}
        else if(check.stage==='descending'&&b.z===0){check.stage='landed';r.paused=true;return;}
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.waitForFunction(()=>window.jumpCheck.stage==='apex',null,{timeout:10000});
  await page.screenshot({path:`${output}/apex.png`});
  await page.evaluate(()=>{window.jumpCheck.stage='descending';window.__havoc.race.paused=false;});
  await page.waitForFunction(()=>window.jumpCheck.stage==='landed',null,{timeout:10000});
  await page.screenshot({path:`${output}/landed.png`});
  const check=await page.evaluate(()=>window.jumpCheck),samples=check.samples,peak=samples.reduce((a,b)=>a.z>b.z?a:b),last=samples.at(-1);
  assert(peak.scale>1.4&&peak.scale<=1.5,'Jump must visibly enlarge the car');
  assert(peak.shadow<.85&&peak.alpha<.25,'Airborne shadow must shrink and fade');
  assert.equal(last.z,0);assert(Math.abs(last.scale-1)<1e-6);assert(Math.abs(last.shadow-1)<1e-6);
  assert(samples.every(s=>s.scale>=1&&s.scale<=1.5&&Math.abs(s.aspect-check.baseWidth/check.baseHeight)<1e-6));
  assert.deepEqual(check.events,['HARBOR JUMP','CLEAN LANDING']);
  assert(await page.evaluate(()=>window.__havoc.scene.roadMarks.depth<window.__havoc.scene.views[0].shadow.depth));
  report.peak=peak;report.landing=last;report.frames=samples.length;
  report.checks.push('Real ramp takeoff grows the car above 1.4x with unchanged proportions',
    'Shadow shrinks and fades at altitude; ramp markings render below the car and shadow', 'Actual landing restores exact ground dimensions without residual scaling');
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();
}
console.log(JSON.stringify(report,null,2));
