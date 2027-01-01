import {selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {build} from 'vite';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const phase=process.argv[2]??'review',prod=phase.startsWith('production'),mobile=phase.startsWith('mobile')||prod;
const out='artifacts/improvements/districts/'+phase,root=prod?'dist':'test-results/districts/'+(phase.includes('old')?'before':phase);
const base='http://127.0.0.1:49716/road-havoc/';
await mkdir(out,{recursive:true});
if(!prod){
 const baseline=phase.includes('old')||phase==='before',src=baseline?'test-results/districts/original':'.';
 if(baseline){
  await mkdir(src,{recursive:true});
  const input=execFileSync('git',['archive','68c925e','--','src','index.html','vite.config.ts','package.json'],{maxBuffer:8e6});
  execFileSync('tar',['-x','-C',src],{input});
 }
 await build({root:src,publicDir:resolve('public'),logLevel:'error',define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},
   build:{outDir:resolve(root),emptyOutDir:true}});
}
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1160,height:704},isMobile:mobile,hasTouch:true,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'});
const p=await context.newPage(),report={phase,base,browser:browser.version(),errors:[],runs:[]};
p.setDefaultTimeout(30000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,700));});
await context.route('**/*',r=>r.request().url().startsWith(base)?r.fulfill({path:root+'/'+(r.request().url().slice(base.length).split('?')[0]||'index.html')}):r.abort());
await p.addInitScript(()=>{
 window.keys=[];
 for(const type of ['pointerdown','pointerup','keydown','keyup'])addEventListener(type,e=>{
  const key=e.code||e.target.closest('[data-control]')?.dataset.control;
  if(key)window.keys.push([type,key,e.isTrusted,window.__havoc?.race?.time??document.querySelector("#timer")?.textContent??null]);
 },true);
});
const click=a=>p.locator('[data-action='+a+']').first().click();
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:92});
async function start(id=10,mode='time',preview=false){
 await p.goto(base);await p.waitForSelector('.hero-cta');await click('race-menu');
 assert.equal(await p.locator('.race-course article').count(),11);
 await selectCourse(p,id);await p.locator('[data-mode='+mode+']').click();
 if(preview){await p.locator('.track-preview').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('preview');}
 if(mode==='classic'&&!prod)await p.evaluate(()=>{window.savedClock=Date.now;Date.now=()=>17;});
 await click('start');await p.waitForSelector('.race-ui');
 if(mode==='classic'&&!prod)await p.evaluate(()=>{Date.now=window.savedClock});
}
const wait=t=>p.waitForFunction(t=>window.__havoc.race.time>=t,t);

async function freeze(at,name){
 await p.waitForFunction(t=>{const r=window.__havoc.race;if(r.time<t)return false;r.paused=true;return true;},at);
 const data=await p.evaluate(()=>{
  const {scene:s,race:r}=window.__havoc,b=r.player.body;
  return {time:r.time,s:r.player.s,progress:r.player.progress,hp:b.hp,x:b.x,y:b.y,speed:b.forwardSpeed,hits:r.player.hits,
   traffic:r.traffic?.cars,alert:document.querySelector('#guide').textContent,
   calls:s.renderer.info.render.calls,triangles:s.renderer.info.render.triangles,keys:window.keys};
 });
 await shot(name);return data;
}
const resume=()=>p.evaluate(()=>{window.__havoc.scene.lastTime=0;window.__havoc.race.paused=false});
async function overhead(name){
 const encoded=await p.evaluate(()=>{
  const s=window.__havoc.scene,c=s.camera.clone(),ren=s.renderer;
  c.aspect=1;c.position.set(81,245,75);c.up.set(0,0,-1);c.lookAt(81,0,75);c.fov=33;c.near=90;c.far=400;c.updateProjectionMatrix();
  ren.setPixelRatio(1);ren.setSize(1450,1450,false);ren.render(s.world,c);
  return ren.domElement.toDataURL('image/jpeg',.94).split(',')[1];
 });
 await writeFile(out+'/'+name+'.jpg',Buffer.from(encoded,'base64'));
}
const cdp=await context.newCDPSession(p);
async function steer(dir,on){
 if(!mobile)return on?p.keyboard.down(dir==='left'?'a':'d'):p.keyboard.up(dir==='left'?'a':'d');
 const {width,height}=p.viewportSize();
 await cdp.send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',
  touchPoints:on?[{id:3,x:dir==='left'?24:width-24,y:height*.48}]:[]});
}
async function crossing(region,dodge){
 const name=region+(dodge?'-pass':'-hit');
 await start(region,'classic');
 await p.waitForSelector('#guide.rock-alert');
 const run={region,dodge};report.runs.push(run);
 run.warning=await p.locator('#guide').innerText();
 run.seed=17;
 if(dodge){
  const dir=region===2?'left':'right',back=region===2?'right':'left';
  for(const [time,key,on] of [[3,dir,true],[3.3,dir,false],[3.86,back,true],[4.16,back,false]]){
    await p.waitForFunction(t=>{const r=window.__havoc.race;if(r.time<t)return false;r.paused=true;return true;},time);
    await steer(key,on);await resume();
  }
 }else{
  run.approach=await freeze(3.92,name+'-approach');await resume();
 }
 const arrival=[0,4.66,4.9,4.7,4.85][region];
 run.enter=await freeze(arrival-.32,name+'-enter');await resume();
 run.cross=await freeze(arrival+.08,name+'-cross');await resume();
 run.exit=await freeze(arrival+.46,name+'-exit');
 // The per-vehicle hit bit is cleared on separation; durable race hits prove contact.
 run.contact=Number(run.exit.hits>0&&run.exit.hp<115);
 console.log(name,run.warning,run.enter.x,run.enter.hp,run.exit.hp,run.contact,run.exit.keys);
}
async function saves(){
 await p.evaluate(async()=>{
  const h=window.__havoc,old=h.profile;
  old.credits=30540;old.owned.push('bulldog');old.upgrades.bulldog={...old.upgrades.viper,turbo:3};
  old.bossWon=true;old.races=74;old.selectedRegion=2;old.harbor.intro=true;
  old.tour.forEach((entry,i)=>{
    Object.assign(entry,{best:30+i,events:[1,1,1],boss:i<10});
    if(i>=1&&i<=4)Object.assign(entry,{layoutVersion:3,previousBest:55,archivedBests:{1:61,2:55}});
  });
  await h.save();
  const db=await new Promise(resolve=>{const q=indexedDB.open('road-havoc');q.onsuccess=()=>resolve(q.result)});
  const tx=db.transaction('save','readwrite');
  for(const [i,entry] of old.tour.entries()){
   tx.objectStore('save').put({region:i,time:150+i,car:'viper',frames:[[0,1,2,3],[.1,i,1,2]]},i?'ghost-'+i+'-v'+(entry.layoutVersion||1):'ghost');
  }
  await new Promise(res=>tx.oncomplete=res);db.close();
 });
 const read=()=>p.evaluate(async()=>{
  const db=await new Promise(resolve=>{const q=indexedDB.open('road-havoc');q.onsuccess=()=>resolve(q.result)});
  const ghosts=await new Promise(resolve=>{
   const q=db.transaction('save').objectStore('save').openCursor(),values={};
   q.onsuccess=()=>{const cursor=q.result;if(!cursor)return resolve(values);
    if(cursor.key.startsWith('ghost'))values[cursor.key]=cursor.value.frames.length>2?[cursor.value.time,cursor.value.frames.length]:cursor.value;
    cursor.continue()};
  });
  db.close();return {ghosts,profile:window.__havoc.profile};
 });
 report.original=await read();
 await p.reload();await p.waitForSelector('.hero-cta');
 report.migrated=await read();const m=report.migrated.profile;
 assert.deepEqual(report.original.ghosts,report.migrated.ghosts);
 for(const [i,t] of m.tour.entries()){
  if(i>=1&&i<=4){
    assert.equal(t.layoutVersion,4);assert.equal(t.best,0);assert.deepEqual(t.archivedBests,{1:61,2:55,3:30+i});
    assert(t.boss&&t.previousBest===30+i);assert.deepEqual(t.events,[1,1,1]);
  }else assert.deepEqual(t,report.original.profile.tour[i]);
 }
 assert.equal(m.credits,30540);assert.equal(m.upgrades.bulldog.turbo,3);
 await click('championship');assert.match(await p.locator('.page-heading').innerText(),/10 \/ 10/);
 await p.locator('[data-slide="2"]').click();
 await p.locator('[data-action=free-region][data-region="2"]').click();
 await p.locator('.mode-card[data-mode=time]').click();await click('start');await p.waitForSelector('.race-ui');
 report.result=await p.evaluate(()=>{
  const h=window.__havoc,r=h.race;
  if(h.scene.ghost||r.traffic)throw Error('Unexpected ghost or traffic');
  h.autopilot();while(!r.result&&r.time<260){r.update();r.events.length=0}
  return r.result;
 });
 await p.waitForSelector('.results-card');await shot('result');await p.reload();await p.waitForSelector('.hero-cta');
 report.after=await read();
 for(const [k,v] of Object.entries(report.original.ghosts))assert.deepEqual(report.after.ghosts[k],v);
 assert.equal(report.after.profile.credits,30540+report.result.total);
 assert.equal(report.after.ghosts['ghost-2-v4'][0],report.result.time);
 assert.equal(report.after.profile.tour[2].best,report.result.bestLap);
 assert.deepEqual(report.after.profile.tour[2].archivedBests,{1:61,2:55,3:32});
 await start(2);
 assert.equal(await p.evaluate(()=>window.__havoc.scene.ghost?.time),report.result.time);
 console.log('PASS migration, champion, v3 and v4 ghosts');
}
async function release(){
 await start(2,'classic',true);
 await p.waitForSelector('#guide.rock-alert');
 const hud=()=>p.evaluate(()=>({time:document.querySelector('#timer').textContent,guide:document.querySelector('#guide').textContent,
   health:document.querySelector('#health-fill').style.width,notice:document.querySelector('#race-notice').textContent,
   nitro:document.querySelector('.boost-button').getAttribute('aria-pressed'),fuel:document.querySelector('#nitro-value').textContent}));
 report.alert=await hud();assert.match(report.alert.guide,/버스/);
 const until=t=>p.waitForFunction(t=>parseFloat(document.querySelector('#timer').textContent.split(':')[1])>=t,t);
 // The production path only reads the clock on the HUD. Keep the car in
 // the near lane until the tail of the bus has passed before countersteering.
 await until(2.78);await steer('left',true);await until(3.08);await steer('left',false);
 await until(3.72);await steer('right',true);await until(4.04);await steer('right',false);
 report.enter=await hud();await shot('bus');await until(5.26);report.exit=await hud();await shot('cleared');
 await p.locator('.boost-button').tap();await p.waitForSelector('.boost-button.active');report.on=await hud();
 await p.locator('.boost-button').tap();await p.waitForSelector('.boost-button[aria-pressed=false]');report.off=await hud();
 await p.keyboard.press('Escape');await p.waitForSelector('.pause-dialog');await click('restart');
 await p.waitForSelector('#guide.rock-alert');report.restart=await hud();
 report.input=await p.evaluate(()=>window.keys);assert(report.input.length>=10&&report.input.every(k=>k[2]));
 assert.equal(report.exit.health,'100%');assert.equal(report.on.nitro,'true');assert.equal(report.off.nitro,'false');
 assert(+report.off.fuel<+report.exit.fuel);
 assert(report.restart.nitro==='false'&&report.restart.health==='100%');console.log(report);
}
async function profile(){
 if(phase.endsWith('-low')){
  await click('settings');
  await p.selectOption('#settings-form select[name=quality]','low');
  await p.locator('#settings-form button[type=submit]').click();
  await p.waitForSelector('#settings-form',{state:'detached'});
 }
 for(const [i,w,h] of [[2,844,390],[4,390,844],[1,568,320],[3,320,568]]){
  await p.setViewportSize({width:w,height:h});await start(i,'classic');
  await wait(.2);
  const data=await p.evaluate(async()=>{
   const {scene:s,race:r}=window.__havoc;
   const frames=[];
   for(let i=0;i<40;i++){
     const t=await new Promise(resolve=>requestAnimationFrame(resolve));
     frames.push([t,s.renderer.info.render.calls,s.renderer.info.render.triangles,r.time]);
   }
   const dt=frames.slice(1).map((f,i)=>f[0]-frames[i][0]).sort((a,b)=>a-b);
   return {frames,median:dt[19],fps:39000/(frames[39][0]-frames[0][0]),width:s.renderer.domElement.width,
    maxDraws:Math.max(...frames.map(f=>f[1])),maxTriangles:Math.max(...frames.map(f=>f[2]))};
  });
  if(phase.endsWith('-low'))assert.equal(data.width,Math.floor(w*.8));
  if(!phase.includes('old')){
   await p.waitForSelector('#guide.rock-alert');
   data.layout=await p.evaluate(()=>{
    const boxes=[...document.querySelectorAll('#guide,.boost-button,.drift-button,.item-button,[data-action=pause],#minimap,.item-status,.speedometer')].map(el=>[el.id||el.className,el.getBoundingClientRect()]).filter(pair=>pair[1].width>0);
    const issues=[];
    for(const [id,a] of boxes){
      if(a.top<0||a.left<0||a.right>innerWidth+1||a.bottom>innerHeight+1)issues.push(id);
      for(const [other,b] of boxes)if(id<other&&Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)issues.push([id,other]);
    }
    return issues;
   });
   await shot('hud-'+w);
  }
  report.runs.push({i,w,h,...data});console.log(i,data.fps,data.maxDraws,data.maxTriangles,data.layout);
 }
 assert(report.runs.every(s=>s.maxDraws<400&&!s.layout?.length));
}
async function tour(){
 for(const region of [2,4,3,1]){
  await start(region);
  await wait(.54);await p.keyboard.down('Shift');await wait(.98);await p.keyboard.up('Shift');
  const row={region,drive:await freeze(2.55,region+'-drive')};
  report.runs.push(row);
  assert(row.drive.keys.some(k=>k[2]&&k[1]==='ShiftLeft'));
  await p.evaluate(t=>{
   const h=window.__havoc,r=h.race;r.paused=false;h.autopilot();
   while(r.player.s<r.track.length*t&&r.time<60){r.update();r.events.length=0}
   h.scene.cameraAngle=-r.player.body.heading-Math.PI/2+.38;
   h.scene.updateCamera(.1,1,true);h.scene.lastTime=0;
  },[0,.34,.74,.36,.32][region]);
  const t=await p.evaluate(()=>window.__havoc.race.time);
  row.mid=await freeze(t+.23,region+'-mid');
  await overhead(region+'-map');console.log(region,row.drive.calls,row.drive.speed,row.mid.time);
 }
}
try{
 const bundle=p.waitForResponse(res=>res.url().includes('/assets/index-')&&res.url().endsWith('.js'));
 await p.goto(base);await p.waitForSelector('.hero-cta');const res=await bundle,bytes=await res.body();report.build=res.url();
 assert(bytes.equals(await readFile(root+'/'+res.url().slice(base.length))));
 report.sha256=createHash('sha256').update(bytes).digest('hex');assert.equal(await p.evaluate(()=>!!window.__havoc),!prod);
 if(prod)await release();
 else if(phase.startsWith('saves'))await saves();
 else if(phase.startsWith('mobile-perf'))await profile();
 else if(phase.startsWith('drive')||phase.startsWith('mobile')){
  for(const i of [2,4]){await crossing(i,false);await crossing(i,true);}
  for(const row of report.runs){
    assert.equal(row.contact,Number(!row.dodge));
    if(row.dodge)assert(row.exit.keys.length===4&&row.exit.keys.every(k=>k[2]));
  }
 }else await tour();
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(out+'/browser.json',JSON.stringify(report,null,2));await browser.close()}
