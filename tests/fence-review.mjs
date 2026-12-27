import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

const phase=process.env.REVIEW_PHASE||'after',output=process.env.OUTPUT_DIR||`artifacts/improvements/fence-continuity/${phase}`;
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined});
const page=await browser.newPage({viewport:{width:1280,height:800}}),report={phase,runs:[],errors:[],warnings:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(['error','warning'].includes(m.type()))report.warnings.push(m.text());});
try{
  await page.goto(process.env.BASE_URL||'http://localhost:5178');await page.waitForFunction(()=>!!window.__havoc);
  for(const fixture of [
    {name:'narrow-left',index:342,side:-1,speed:300},{name:'narrow-right',index:342,side:1,speed:300},
    {name:'narrow-fast',index:342,side:1,speed:650},
    {name:'wide-left',index:450,side:-1,speed:300},{name:'wide-right',index:450,side:1,speed:300},
    {name:'shortcut',speed:300}
  ]){
    await page.evaluate(async f=>{
      const h=window.__havoc,{Race}=await import('/src/race.ts'),{track}=await import('/src/track.ts'),{createBody}=await import('/src/physics.ts');
      h.profile.settings.autoThrottle=false;h.profile.settings.shake=false;
      await h.start(new Race(h.profile.selected,h.profile.upgrades[h.profile.selected],'time',42));
      const r=h.race,b=r.player.body,s=h.scene;r.paused=true;r.countdown=0;r.time=4;s.controls.clear();
      let x,y,heading,target=Infinity;
      if(f.name==='shortcut'){
        ({x,y,heading}=track.shortcut[0]);target=Math.hypot(track.shortcut.at(-1).x-x,track.shortcut.at(-1).y-y)-60;
      }else{
        // Fixed pre-fix approach coordinates make before/after runs directly comparable.
        const a=track.samples[f.index],end=track.samples[f.index+9],edge=(a.width/2+29)*f.side;
        const ax=a.x-Math.sin(a.heading)*edge,ay=a.y+Math.cos(a.heading)*edge;
        const bx=end.x-Math.sin(end.heading)*edge,by=end.y+Math.cos(end.heading)*edge;
        heading=Math.atan2(by-ay,bx-ax);
        x=bx-Math.cos(heading)*100+Math.sin(heading)*f.side*24;
        y=by-Math.sin(heading)*100-Math.cos(heading)*f.side*24;
      }
      Object.assign(b,createBody(b.spec,b.upgrades,x,y,heading));b.invincible=0;b.vx=Math.cos(heading)*f.speed;b.vy=Math.sin(heading)*f.speed;b.forwardSpeed=f.speed;r.player.hint=-1;
      s.cameraAngle=-heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);s.drawTrackObjects();s.onFrame(r,s.fps);s.renderer.render(s.world,s.camera);
      window.fenceCheck={done:false,start:{x,y,heading},target,events:[],frames:[],peakHeight:0};
      const original=window.fenceOnEvent??=s.onEvent;s.onEvent=e=>{if(['jump','collision'].includes(e.type))window.fenceCheck.events.push({type:e.type,text:e.text});original(e);};
    },fixture);
    await page.waitForFunction(()=>window.__havoc.scene.views[0].body.getObjectByName('painted-car').material.map.image?.complete);
    await page.screenshot({path:`${output}/${fixture.name}-approach.webp`,type:'webp',quality:80});
    await page.keyboard.down('w');
    await page.evaluate(shortcut=>{
      const h=window.__havoc,s=h.scene,r=h.race,b=r.player.body,q=window.fenceCheck;let last=0;
      s.renderer.setAnimationLoop(time=>{
        s.update(time);if(r.paused)return;
        if(last)q.frames.push(time-last);last=time;q.peakHeight=Math.max(q.peakHeight,b.z);
        const travel=(b.x-q.start.x)*Math.cos(q.start.heading)+(b.y-q.start.y)*Math.sin(q.start.heading);
        if(r.time>=4+(shortcut?6:1)||travel>=q.target){r.paused=true;q.done=true;}
      });r.paused=false;
    },fixture.name==='shortcut');
    await page.waitForFunction(()=>window.fenceCheck.done,null,{timeout:15000});await page.keyboard.up('w');
    await page.screenshot({path:`${output}/${fixture.name}-result.webp`,type:'webp',quality:80});
    const run=await page.evaluate(()=>{
      const h=window.__havoc,b=h.race.player.body,q=window.fenceCheck,t=q.frames.sort((a,b)=>a-b);
      return {speed:b.forwardSpeed,travel:(b.x-q.start.x)*Math.cos(q.start.heading)+(b.y-q.start.y)*Math.sin(q.start.heading),time:h.race.time-4,hits:h.race.player.hits,hp:b.hp,height:b.z,peakHeight:q.peakHeight,events:q.events,frameP95:t[Math.floor(t.length*.95)]};
    });
    report.runs.push({...fixture,initialSpeed:fixture.speed,...run});console.log(JSON.stringify(report.runs.at(-1)));
    if(phase!=='before'){
      assert(run.speed>150&&run.travel>200,`${fixture.name}: fence must not catch the car`);
      if(fixture.name==='shortcut'){
        assert(run.travel>1200&&run.hits===0&&run.height===0,'Shortcut entry, landing and exit stay clear');
        assert.deepEqual(run.events.map(e=>e.text),['HARBOR JUMP','CLEAN LANDING']);
      }
    }
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
