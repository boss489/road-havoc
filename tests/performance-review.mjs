import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const phase=process.env.REVIEW_PHASE||'after',url=process.env.BASE_URL||'http://127.0.0.1:5178',directory='artifacts/improvements/performance';
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),report={url,phase,runs:[],errors:[]};
const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*p))];
try{
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile}),page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
    await page.goto(url);await page.waitForFunction(()=>!!window.__havoc);
    await page.evaluate(async()=>{
      const h=window.__havoc,{Race}=await import('/src/race.ts'),{emptyUpgrades}=await import('/src/data.ts');h.profile.settings.quality='auto';h.profile.settings.volume=0;h.profile.settings.music=false;
      const race=new Race('viper',emptyUpgrades(),'classic',42,12);race.paused=true;race.countdown=0;race.playerAutopilot=true;await h.start(race);
    });
    await page.waitForFunction(()=>window.__havoc.scene.views.every(v=>v.body.getObjectByName('painted-car').material.map.image?.complete));
    await page.evaluate(()=>{
      const h=window.__havoc,s=h.scene,r=h.race;window.performanceReview={done:false,frames:[],updates:[],calls:[]};let last=0;r.paused=false;
      s.renderer.setAnimationLoop(time=>{const start=performance.now();s.update(time);const check=window.performanceReview;if(r.time>1&&last){check.frames.push(time-last);check.updates.push(performance.now()-start);check.calls.push(s.renderer.info.render.calls);}last=time;if(r.time>=8){r.paused=true;check.done=true;}});
    });
    await page.waitForFunction(()=>window.performanceReview.done,null,{timeout:30000});const data=await page.evaluate(()=>window.performanceReview);
    assert(data.frames.length>120&&data.frames.every(n=>Number.isFinite(n)&&n>0));
    report.runs.push({mobile,frames:data.frames.length,medianFps:1000/percentile(data.frames,.5),p95FrameMs:percentile(data.frames,.95),meanUpdateMs:data.updates.reduce((a,b)=>a+b,0)/data.updates.length,p95UpdateMs:percentile(data.updates,.95),maximumCalls:Math.max(...data.calls)});
    await context.close();
  }
  if(phase==='after'){
    const baseline=JSON.parse(await readFile(`${directory}/before.json`,'utf8'));
    report.runs.forEach((run,i)=>{const before=baseline.runs[i];assert(run.medianFps>=before.medianFps*.9,'Median frame rate regressed');assert(run.p95FrameMs<=before.p95FrameMs*1.25+2,'Frame pacing regressed');assert(run.meanUpdateMs<=before.meanUpdateMs+2,'Per-frame CPU work exceeded the regression budget');});
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${directory}/${phase}.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
