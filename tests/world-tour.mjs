import {selectCourse} from './race-course.mjs';
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const output=process.env.OUTPUT_DIR||'test-results/world-tour/browser';await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1280,height:800}}),report={regions:[],cars:[],checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
try{
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:5178');await page.waitForFunction(()=>window.__havoc);
  await page.getByRole('button',{name:'CHAMPIONSHIP',exact:true}).click();
  assert.equal(await page.locator('.region').count(),11);assert.equal(await page.locator('[data-action=free-region]').count(),11);
  assert.equal(await page.getByText('개발 예정',{exact:false}).count(),0);
  await page.screenshot({path:`${output}/tour-desktop.png`,fullPage:true});
  for(let region=0;region<11;region++){
    await page.evaluate(()=>window.__havoc.home());await page.getByRole('button',{name:'빠른 경기',exact:true}).click();
    await selectCourse(page,region);await page.locator('[data-mode=time]').click();await page.getByRole('button',{name:'출발선으로'}).click();
    await page.waitForFunction(region=>window.__havoc.race?.track.region===region&&document.querySelector('#section-name'),region);await page.waitForTimeout(150);
    const state=await page.evaluate(()=>{
      const h=window.__havoc,r=h.race,s=h.scene,patch=r.track.patches[3],p=r.track.nearest(patch.x,patch.y),b=r.player.body;
      r.paused=true;r.countdown=0;r.time=5;b.x=b.px=p.x;b.y=b.py=p.y;b.heading=b.previousHeading=p.heading;b.groundHeight=r.track.heightAt(p.x,p.y);r.player.s=p.s;
      s.cameraX=b.x;s.cameraY=b.y;s.cameraAngle=-b.heading-Math.PI/2+.38;s.updateCamera(0,1,true);s.drawCar(r.player,0,1);s.drawTrackObjects();s.onFrame(r,60);s.renderer.render(s.world,s.camera);
      const v=s.views[0],point=v.body.position.clone().project(s.camera);
      return {region:r.track.region,name:document.querySelector('#section-name').textContent,bodyHeight:v.body.position.y,shadowHeight:v.shadow.position.y,ground:b.groundHeight*.025,carPosition:point.toArray(),calls:s.renderer.info.render.calls,triangles:s.renderer.info.render.triangles,scenery:s.world.userData.scenery.length,memory:{...s.renderer.info.memory}};
    });
    assert.equal(state.region,region);assert(state.scenery>45);assert(state.calls<400);assert(Math.abs(state.shadowHeight-state.ground-.04)<1e-6);assert(Math.abs(state.carPosition[0])<.6&&Math.abs(state.carPosition[1])<.65);report.regions.push(state);
    await page.waitForTimeout(250);await page.screenshot({path:`${output}/region-${region}.png`});
    await page.evaluate(()=>window.__havoc.home());await page.getByRole('button',{name:'빠른 경기',exact:true}).click();await page.locator('[data-mode=boss]').click();await page.getByRole('button',{name:'출발선으로'}).click();
    await page.waitForFunction(()=>window.__havoc.race?.mode==='boss'&&window.__havoc.scene?.views.length===2);
    await page.evaluate(()=>{const h=window.__havoc;h.race.paused=true;});
    await page.waitForFunction(()=>window.__havoc.scene.views.every(v=>v.body.getObjectByName('painted-car').material.map.image?.width>0));
    const boss=await page.evaluate(()=>{const r=window.__havoc.race;r.countdown=0;r.update(7.01);r.update(.01);return {name:r.racers[1].name,warning:r.events.find(e=>e.type==='warning')?.text};});
    // Paused fixture: advance real simulation explicitly for the boss telegraph.
    const phase=await page.evaluate(()=>{const r=window.__havoc.race;r.paused=false;r.player.input.throttle=1;r.countdown=0;for(let i=0;i<850;i++)r.update();r.paused=true;return r.events.some(e=>e.type==='warning');});
    assert(phase);report.regions.at(-1).boss=boss.name;
  }
  report.checks.push('Native selection starts 11 courses, 10 bosses and bonus practice; valid models, route HUD, camera, scenery and road-following shadows');
  const memory=await page.evaluate(async()=>{const h=window.__havoc,read=()=>({...h.scene.renderer.info.memory});h.profile.selectedRegion=0;await h.start();h.race.paused=true;const before=read();for(let pass=0;pass<2;pass++)for(let region=0;region<11;region++){h.profile.selectedRegion=region;await h.start();h.race.paused=true;}h.profile.selectedRegion=0;await h.start();h.race.paused=true;return {before,after:read()};});
  assert(memory.after.geometries<=memory.before.geometries+2);assert(memory.after.textures<=memory.before.textures+2);report.memory=memory;
  for(const [width,height] of [[390,844],[844,390],[800,1280]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>window.__havoc.home());await page.getByRole('button',{name:'CHAMPIONSHIP',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('[data-slide="7"]').click();
    await page.locator('[data-action=free-region][data-region="7"]').click();await page.getByRole('button',{name:'출발선으로'}).click();await page.waitForFunction(()=>window.__havoc.race?.track.region===7);
    await page.evaluate(()=>{const h=window.__havoc;h.race.paused=true;h.scene.resize();h.scene.onFrame(h.race,60);});await page.waitForTimeout(250);await page.screenshot({path:`${output}/mobile-${width}.png`});
    const boxes=await page.locator('[data-control=drift],[data-control=boost]').evaluateAll(buttons=>buttons.map(b=>{const r=b.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom};}));assert(boxes.every(b=>b.x>=0&&b.y>=0&&b.right<=width&&b.bottom<=height));
  }
  report.checks.push('22 map switches release GPU resources and mobile/tablet tour controls remain on-screen');
  await page.setViewportSize({width:1280,height:800});
  for(const car of ['viper','bulldog','phantom','drift','rhino','volt','raptor','nightfall']){
    await page.evaluate(async car=>{const h=window.__havoc,{emptyUpgrades}=await import('/src/data.ts');h.profile.selected=car;h.profile.owned.push(car);h.profile.upgrades[car]=emptyUpgrades();h.profile.selectedRegion=0;await h.start();h.race.paused=true;},car);
    await page.waitForFunction(()=>window.__havoc.scene.views[0].body.getObjectByName('painted-car').material.map.image?.width>0);
    const model=await page.evaluate(()=>{const h=window.__havoc;return {id:h.race.player.body.spec.id,texture:h.scene.views[0].body.getObjectByName('painted-car').material.map.image.src};});assert.equal(model.id,car);assert(model.texture.endsWith(`/cars/${car}.png`));report.cars.push(model);
  }
  await page.evaluate(async()=>{const h=window.__havoc;h.profile.selected='viper';h.profile.selectedRegion=0;h.profile.settings.autoThrottle=false;await h.start();const r=h.race,b=r.player.body,p=r.track.patches[3];r.paused=true;r.countdown=0;r.time=5;r.racers.slice(1).forEach(x=>x.destroyed=10);r.hazards=[];r.pickups.forEach(x=>x.cooldown=10);b.x=b.px=p.x-Math.cos(p.heading)*230;b.y=b.py=p.y-Math.sin(p.heading)*230;b.heading=b.previousHeading=p.heading;b.vx=Math.cos(p.heading)*650;b.vy=Math.sin(p.heading)*650;b.groundHeight=r.track.heightAt(b.x,b.y);b.suspension=b.suspensionVelocity=b.z=b.vz=b.roadSlope=0;r.player.hint=-1;window.rideSamples=[];const s=h.scene,onFrame=s.onFrame;s.onFrame=(race,fps)=>{onFrame(race,fps);window.rideSamples.push({time:race.time,z:b.z,ground:b.groundHeight,body:s.views[0].body.position.y,shadow:s.views[0].shadow.position.y,pitch:s.views[0].body.rotation.x,suspension:b.suspension,traction:b.traction});};h.scene.updateCamera(0,1,true);});
  await page.keyboard.down('w');await page.evaluate(()=>window.__havoc.race.paused=false);
  await page.waitForFunction(()=>window.rideSamples.some(s=>s.z>2));await page.screenshot({path:`${output}/crest-airborne.png`});
  await page.waitForFunction(()=>window.rideSamples.some(s=>s.z>2)&&window.rideSamples.at(-1).time>7.5);await page.keyboard.up('w');
  const ride=await page.evaluate(()=>{window.__havoc.race.paused=true;return window.rideSamples;});assert(ride.some(s=>s.ground>5&&Math.abs(s.pitch)>.01));assert(ride.some(s=>s.z>2&&s.body>s.shadow+.07&&s.traction<.1));assert(ride.some(s=>Math.abs(s.suspension)>.1));report.ride={frames:ride.length,peakLift:Math.max(...ride.map(s=>s.z)),peakGround:Math.max(...ride.map(s=>s.ground))};report.checks.push('Native W across a crest exercises real 120 Hz suspension, body pitch, lift, grip loss and road-height shadows');
  // Persist an old-shaped profile, then award the first region through the same production helper.
  await page.evaluate(async()=>{const {validateProfile,recordRace,saveProfile,loadProfile}=await import('/src/storage.ts');await loadProfile();const p=validateProfile({credits:5000,owned:['viper','volt'],selected:'volt',upgrades:{volt:{engine:4}},best:39});const result={position:1,bestLap:38,time:114};for(const mode of ['classic','combat','time','boss'])recordRace(p,0,{...result,mode});p.selectedRegion=1;await saveProfile(p);});
  await page.reload();await page.waitForFunction(()=>window.__havoc);const saved=await page.evaluate(()=>window.__havoc.profile);
  assert.equal(saved.selected,'volt');assert.equal(saved.upgrades.volt.engine,4);assert.equal(saved.tour[0].boss,true);assert.equal(saved.selectedRegion,1);assert(saved.owned.includes('bulldog'));
  await page.getByRole('button',{name:'CHAMPIONSHIP',exact:true}).click();assert.equal(await page.locator('.region.available').count(),3);
  report.checks.push('All 8 painted cars load; existing purchase/tuning survives tour rewards and IndexedDB reload');
  const ghosts=await page.evaluate(async()=>{const {saveGhost,loadGhost,loadProfile}=await import('/src/storage.ts');await loadProfile();await saveGhost({region:0,time:120,car:'viper',frames:[[0,1,2,3]]});await saveGhost({region:5,time:130,car:'volt',frames:[[0,4,5,6]]});return [await loadGhost(0),await loadGhost(5),await loadGhost(6)];});
  assert.equal(ghosts[0].car,'viper');assert.equal(ghosts[1].car,'volt');assert.equal(ghosts[2],undefined);report.checks.push('Ghost recordings are isolated by region');
  await page.evaluate(()=>{const h=window.__havoc;h.profile.selectedRegion=1;h.profile.tour[1].events=[1,1,1];h.home();});
  await page.getByRole('button',{name:'빠른 경기',exact:true}).click();await page.locator('[data-mode=boss]').click();await page.getByRole('button',{name:'출발선으로'}).click();await page.waitForFunction(()=>window.__havoc.race?.track.region===1&&document.querySelector('#speed'));
  const beforeReward=await page.evaluate(()=>{const h=window.__havoc,r=h.race,driver=r.player,s=r.track.length-40,p=r.track.at(s),b=driver.body;r.paused=true;r.time=100;r.countdown=0;Object.assign(b,{x:p.x,y:p.y,px:p.x,py:p.y,heading:p.heading,previousHeading:p.heading,vx:Math.cos(p.heading)*180,vy:Math.sin(p.heading)*180,forwardSpeed:180,groundHeight:0,suspension:0,suspensionVelocity:0,z:0,vz:0});Object.assign(driver,{s,previousS:s,progress:r.track.length*2+s,gate:48,lap:3,laps:[40,40],lastLap:80,hint:-1});r.paused=false;return h.profile.credits;});
  await page.getByRole('heading',{name:'YOU OWN THE ROAD.'}).waitFor({timeout:30000});
  await page.waitForFunction(()=>window.__havoc.profile.tour[1].boss);
  const reward=await page.evaluate(()=>({credits:window.__havoc.profile.credits,total:window.__havoc.race.result.total,owned:window.__havoc.profile.owned}));assert.equal(reward.credits-beforeReward,reward.total+2000);assert(reward.owned.includes('drift'));assert(await page.locator('.reward').innerText().then(t=>t.includes('보스 첫 격파')));
  await page.getByRole('button',{name:'차고',exact:true}).click();await page.locator('[data-action=view-car][data-car=drift]').click();await page.locator('[data-action=tuning]').click();await page.locator('[data-action=paint][data-color="#8e5fc9"]').click();
  await page.waitForFunction(()=>window.__havoc.profile.paints.drift==='#8e5fc9');assert.equal(await page.evaluate(()=>window.__havoc.profile.credits),reward.credits);report.checks.push('Real final checkpoint triggers the first boss reward, next region unlock, accurate result credits and free reward paint selection');
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report,null,2));
