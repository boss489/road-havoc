import {selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import {build} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Track} from '../src/track.ts';
import {CIRCUITS} from '../src/circuits.ts';
import {angleDelta} from '../src/data.ts';

const phase=process.argv[2]??'after',laps=phase==='laps',prod=phase==='production',mobile=phase==='mobile'||prod;
const dir='artifacts/improvements/terrain/'+phase,root=prod?'dist':'test-results/terrain-'+phase;
const base='http://127.0.0.1:5198/road-havoc/';
await mkdir(dir,{recursive:true});
const report={phase,errors:[],regions:[],metrics:CIRCUITS.map((c,i)=>{
  const t=new Track(i),ps=Array.from({length:600},(_,k)=>t.at(t.length*k/600));
  const surfaces=ps.map(p=>t.surfaceAt(p.x,p.y)),heights=surfaces.map(p=>p.height);
  const grades=heights.map((h,j)=>(heights[(j+1)%600]-h)*600/t.length);
  const round=n=>+n.toFixed(3);
  return {name:c.name,length:Math.round(t.length),turnDegrees:Math.round(ps.reduce((s,p,j)=>s+Math.abs(angleDelta(p.heading,ps[(j+1)%600].heading)),0)*180/Math.PI),
    peakCurvature:round(Math.max(...ps.map(p=>Math.abs(p.curvature)))*1000),height:round(Math.max(...heights)-Math.min(...heights)),grade:[round(Math.min(...grades)),round(Math.max(...grades))],grip:[round(Math.min(...surfaces.map(p=>p.grip))),round(Math.max(...surfaces.map(p=>p.grip)))],materials:[...new Set(surfaces.map(p=>p.kind??'uniform'))]};
})};
await writeFile(dir+'/metrics.json',JSON.stringify(report.metrics,null,2));
if(!prod)await build({logLevel:'error',define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},build:{outDir:root}});
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1180,height:720},hasTouch:true,isMobile:mobile,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'});
const page=await context.newPage();
page.setDefaultTimeout(18000);
page.on('pageerror',e=>report.errors.push(e.message));
await context.route('**/*',r=>r.request().url().startsWith(base)?r.fulfill({path:root+'/'+(r.request().url().slice(base.length).split('?')[0]||'index.html')}):r.abort());
await page.addInitScript(()=>{
  window.keys=[];
  for(const type of ['pointerdown','keydown','keyup'])addEventListener(type,e=>{
    const code=e.code||e.target.closest('[data-control]')?.dataset.control;
    if(code)window.keys.push([code,e.isTrusted,type]);
  },true);
});
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:89});
const click=name=>page.locator('[data-action='+name+']').first().click();
const regions=phase==='neon'||phase==='saves'||phase==='keys'||prod?[1]:mobile?[1,2,3,4,5,6]:[1,0,2,3,4,5,6,7,8,9];
try{
  const bundle=page.waitForResponse(res=>res.url().includes('/assets/index-')&&res.url().endsWith('.js'));
  for(const region of regions){
    await page.goto(base);await page.waitForSelector('.hero-cta');
    if(region===1){
      const res=await bundle,data=await res.body();
      assert(data.equals(await readFile(root+'/'+res.url().slice(base.length))));
      report.build=res.url();report.hash=createHash('sha256').update(data).digest('hex');
      assert.equal(await page.evaluate(()=>!!window.__havoc),!prod);
    }
    if(phase==='saves'){
      await page.evaluate(async()=>{
        const h=window.__havoc,p=h.profile;
        p.tour[0]={events:[1,2,1],boss:true,best:37};
        p.tour[1]={events:[1,3,1],boss:true,best:31,layoutVersion:2,previousBest:42};
        p.selectedRegion=1;p.credits=8591;p.upgrades.viper.engine=4;
        await h.save();
        await new Promise(resolve=>{
          const req=indexedDB.open('road-havoc');
          req.onsuccess=()=>{
            const tx=req.result.transaction('save','readwrite');
            for(const key of ['ghost','ghost-1','ghost-1-v2'])tx.objectStore('save').put({time:80,car:'viper',frames:[[0,3,4,0],[80,2,4,0]]},key);
            tx.oncomplete=()=>{req.result.close();resolve();};
          };
        });
      });
      await page.reload();await page.waitForSelector('.hero-cta');
      report.legacy=await page.evaluate(()=>{
        const p=window.__havoc.profile;
        return [p.credits,p.upgrades.viper.engine,p.tour[0].best,p.tour[1]];
      });
      assert.deepEqual(report.legacy,[8591,4,37,{best:0,layoutVersion:4,previousBest:31,archivedBests:{1:42,2:31},boss:true,events:[1,3,1]}]);
    }
    await click('race-menu');await selectCourse(page,region);
    await page.locator(laps?'[data-mode=classic]':'[data-mode=time]').click();if(region===1||region===2){
      await page.locator('.track-preview').evaluate(el=>el.scrollIntoView({block:'center'}));
      await shot('profile-'+region);
    }await click('start');
    await page.waitForSelector('.race-ui');
    const entry={region,views:[]};report.regions.push(entry);
    if(phase==='saves'){
      assert(await page.evaluate(()=>!window.__havoc.scene.ghost));
      await page.evaluate(()=>{
        const h=window.__havoc,r=h.race;h.autopilot();
        while(!r.result&&r.time<260)r.update();
      });
      await page.waitForSelector('.results-card');
      await page.reload();await page.waitForSelector('.hero-cta');
      report.ghosts=await page.evaluate(async()=>{
        const db=await new Promise(resolve=>{const req=indexedDB.open('road-havoc');req.onsuccess=()=>resolve(req.result);});
        const store=db.transaction('save').objectStore('save');
        return Promise.all(['ghost','ghost-1','ghost-1-v2','ghost-1-v4'].map(k=>new Promise(resolve=>{
          const req=store.get(k);req.onsuccess=()=>resolve([k,req.result?.time,req.result?.frames?.length]);
        })));
      });
      assert(report.ghosts.slice(0,3).every(([,time,size])=>time===80&&size===2));
      assert(report.ghosts[3][2]>100);
      await click('race-menu');await page.locator('[data-mode=time]').click();await click('start');await page.waitForSelector('.race-ui');
      assert.equal(await page.evaluate(()=>window.__havoc.scene.ghost?.time),report.ghosts[3][1]);
      continue;
    }
    if(phase==='keys'){
      // Real-time, full-course steering and braking via Chromium. Only read the
      // car and road here. No internal driver, time stepping or position changes.
      await page.waitForFunction(()=>window.__havoc.race.time>.1);
      const held=new Set(),gates=[],seen=new Set();
      entry.gates=gates;
      while(true){
        const state=await page.evaluate(()=>{
          const race=window.__havoc.race,p=race.player,b=p.body,t=race.track;
          const speed=Math.hypot(b.vx,b.vy),aim=t.at(p.s+100+.38*speed);
          const angle=Math.atan2(aim.y-b.y,aim.x-b.x)-b.heading;
          const steer=Math.atan2(Math.sin(angle),Math.cos(angle))-.087*b.angularVelocity-.24*b.driftAngle;
          let limit=550;
          for(let d=0;d<900;d+=45){
            const curv=Math.max(.0001,Math.abs(t.at(p.s+d).curvature));
            limit=Math.min(limit,Math.sqrt(Math.min(360/curv,(1.05/curv)**2)+440*Math.max(0,d-125)));
          }
          return {t:race.time,g:p.gate,v:speed,limit,steer,s:p.s/t.length,kind:t.material(p.s),
            laps:p.laps,hits:p.hits,reset:p.recoveries,auto:race.playerAutopilot};
        });
        assert(!state.auto&&state.t<230);
        if(state.g!==gates.at(-1)?.g){
          assert.equal(state.g,gates.length);
          gates.push(state);
          if(state.g%8===1)console.log('gate',state.g,'time',state.t,'hits',state.hits);
        }
        if(state.laps.length===3){entry.finish=state;break;}
        const keys={a:state.steer<-.04,d:state.steer>.04,s:state.v>state.limit+8,Shift:state.limit>505&&state.s<.04};
        for(const [key,down] of Object.entries(keys))if(down!==held.has(key)){
          if(down){await page.keyboard.down(key);held.add(key);}
          else{await page.keyboard.up(key);held.delete(key);}
        }
        if(state.kind==='wet'&&!seen.has(state.g)&&seen.size<3&&state.g%16===2){
          await shot('wet-'+state.g);seen.add(state.g);
        }
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
      }
      for(const key of held)await page.keyboard.up(key);
      await page.waitForSelector('.results-card');await shot('finish');
      entry.inputs=await page.evaluate(()=>window.keys);
      assert(entry.inputs.every(k=>k[1])&&['KeyA','KeyD','KeyS','ShiftLeft'].every(code=>entry.inputs.some(k=>k[0]===code)));
      assert.equal(entry.finish.g,49);assert.equal(entry.finish.reset,0);
      continue;
    }
    if(laps){
      entry.finish=await page.evaluate(()=>{
        const h=window.__havoc,r=h.race;
        h.autopilot();r.paused=false;
        while(r.time<310&&!r.racers.every(p=>p.finished)){
          r.update();r.events.length=0;
        }
        const result=r.racers.map(p=>[p.finished,p.laps.slice(0,3),p.gate,p.recoveries]);
        h.scene.updateCamera(.1,1,true);h.scene.onFrame(r,60);
        return result;
      });
      assert(entry.finish.every(([time,laps,gates])=>time>0&&laps.length===3&&gates>=49));
      if(region===1){await page.waitForSelector('.results-card');await shot('finish');}
      console.log('3 laps',region);
      continue;
    }
    if(region===1){
      await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>45);
      if(mobile){
        await page.locator('.boost-button').tap();await page.waitForSelector('.boost-button.active');
        const cdp=await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:20,y:190}]});
        await page.waitForSelector('[data-control=left].pressed');
        if(!prod)await page.waitForFunction(()=>window.__havoc.race.player.input.steer===-1&&window.__havoc.race.player.body.boosting);
        await shot('touch');await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.locator('.boost-button').tap();
        await page.waitForSelector('.boost-button[aria-pressed=false]');
      }else{
        await page.keyboard.down('d');await page.waitForFunction(()=>window.__havoc.race.player.input.steer===1);
        await page.keyboard.up('d');await page.keyboard.down('Shift');
        await page.waitForSelector('.speed-lines.boosting');await shot('drive');await page.keyboard.up('Shift');
      }
      entry.inputs=await page.evaluate(()=>window.keys);assert(entry.inputs.length>=3&&entry.inputs.every(k=>k[1]));
    }
    if(prod){
      assert.equal(await page.locator('#minimap').evaluate(el=>el.width),220);
      assert((await page.locator('#section-name').textContent()).includes('NEON'));
      continue;
    }
    await page.evaluate(()=>{const h=window.__havoc;h.race.countdown=0;h.race.paused=true;h.profile.settings.shake=false;h.scene.onFrame(h.race,60);});
    const map=await page.locator('#minimap').evaluate(c=>c.toDataURL().split(',')[1]);
    await writeFile(dir+'/map-'+region+'.png',Buffer.from(map,'base64'));
    const fractions=[.33,.13,.36,.35,.27,.63,.43,.39,.22,.65];
    const views=region===1?[-1,.08,.493,fractions[region]]:[fractions[region]];
    for(const f of views){
      const view=await page.evaluate(f=>{
        const h=window.__havoc,r=h.race,b=r.player.body,t=r.track,s=h.scene;
        h.goto(f<0?t.nearest(1700,3150).s/t.length:f);
        if(f<0)Object.assign(b,{x:1700,px:1700,y:3150,py:3150,heading:-Math.PI/2,previousHeading:-Math.PI/2,vx:0,vy:-400});
        Object.assign(b,{steeringAngle:0,angularVelocity:0,forwardSpeed:400,boosting:false,acceleration:0,z:0,vz:0,groundHeight:t.heightAt(b.x,b.y)});
        s.boostLens=0;s.particles.length=0;s.skidCount=0;s.skidMesh.count=0;
        if(f===-1)s.cameraAngle=.38+(.40606660433769476-.38)/.74; // Match the measured baseline yaw.
        else s.cameraAngle=-b.heading-Math.PI/2+.38;
        s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);s.drawTrackObjects();s.onFrame(r,60);s.renderer.render(s.world,s.camera);
        return {x:b.x,y:b.y,heading:b.heading,surface:t.surfaceAt(b.x,b.y),camera:s.camera.position.toArray()};
      },f);
      entry.views.push(view);await shot(f===-1?'neon-same':region===1&&f!==fractions[1]?'neon-'+f:'road-'+region);
    }
    const sections=[
      [[.24,'coast']],[[.073,'wet-rise'],[.259,'chicane'],[.494,'wet-fall'],[.605,'hairpin']],
      [[.09,'dirt'],[.215,'sand'],[.514,'gravel']],[[.055,'water'],[.154,'containers']],
      [[.096,'summit'],[.696,'descent']],[[.086,'snow'],[.6,'ice']],[[.425,'rain']],
      [[.22,'ash']],[[.10,'highway']],[[.656,'final']]
    ];
    for(const [fraction,name] of sections[region]){
      const state=await page.evaluate(async fraction=>{
        const h=window.__havoc,r=h.race,t=r.track,s=h.scene,b=r.player.body;
        r.time=5;r.countdown=0;h.goto(fraction-220/t.length);
        Object.assign(b,{z:0,vz:0,angularVelocity:0,steeringAngle:0,forwardSpeed:400,groundHeight:t.heightAt(b.x,b.y),suspension:0,suspensionVelocity:0});
        s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);
        s.particles.length=0;s.skidCount=0;s.skidMesh.count=0;s.lastTime=0;r.paused=false;
        await new Promise(resolve=>{
          function check(){if(r.time<5.53)return requestAnimationFrame(check);r.paused=true;resolve();}
          requestAnimationFrame(check);
        });
        const {kind}=t.surfaceAt(b.x,b.y);
        return {kind,s:r.player.s,traction:b.traction,height:b.groundHeight,grade:b.roadSlope,pitch:s.views[0].body.rotation.x,
          speed:b.forwardSpeed,fx:s.particles.filter(p=>p.surface===kind).length,chips:s.chips.count,marks:s.skidMesh.count,
          particles:s.particles.length,draws:s.renderer.info.render.calls,triangles:s.renderer.info.render.triangles};
      },fraction);
      entry.views.push({name,...state});await shot(name);
      if(state.kind!=='asphalt')assert(state.fx>0,name);
      assert(state.particles<=(mobile?100:400));
    }
    if(region===4){
      entry.jump=await page.evaluate(()=>{
        const {scene:s,race:r}=window.__havoc,p=r.track.shortcut[14],b=r.player.body;
        Object.assign(b,{x:p.x,y:p.y,heading:p.heading,vx:Math.cos(p.heading)*360,vy:Math.sin(p.heading)*360,z:0,jumpCooldown:0,groundHeight:r.track.heightAt(p.x,p.y)});
        r.player.hint=-1;r.paused=false;
        for(let j=0;j<42;j++)r.update();r.paused=true;
        s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(.1,1,true);s.drawCar(r.player,0,1);
        s.onFrame(r,60);s.renderer.render(s.world,s.camera);
        return {z:b.z,body:s.views[0].body.position.y,shadow:s.views[0].shadow.position.y};
      });
      assert(entry.jump.z>5&&entry.jump.body>entry.jump.shadow);await shot('jump');
    }
    console.log(region);
  }
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();}
