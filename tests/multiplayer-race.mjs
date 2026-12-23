import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),pages=[],errors=[];
let timer;
try{
  for(let i=0;i<2;i++){const c=await browser.newContext({viewport:{width:640,height:480}}),p=await c.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:5178');await p.waitForFunction(()=>window.__havoc);await p.evaluate(()=>{window.__havoc.profile.settings.quality='low';});await p.getByRole('button',{name:'친구와 온라인 · 2–4인'}).click();if(i)await p.locator('#online-car').selectOption('volt');}
  const [host,guest]=pages;await host.getByRole('button',{name:'새 방 만들기'}).click();await host.waitForFunction(()=>window.__havoc.room?.status==='lobby');const code=await host.evaluate(()=>window.__havoc.room.code);await guest.locator('#online-code').fill(code);await guest.getByRole('button',{name:'방 참가하기'}).click();await guest.getByRole('button',{name:'준비 완료',exact:true}).click();await host.getByRole('button',{name:'경기 시작'}).click();
  for(const p of pages){await p.waitForFunction(()=>window.__havoc.room?.status==='racing');await p.evaluate(()=>window.__havoc.autopilot());}
  // Test driver supplies steering on the guest; authority and transport stay in the normal game path.
  await guest.evaluate(()=>{window.__drive=setInterval(()=>{const r=window.__havoc.race;if(!r.matchOver)r.ai(r.player);},33);});
  timer=setInterval(async()=>{console.log('Full online race',await host.evaluate(()=>({time:Math.round(window.__havoc.race.time),laps:window.__havoc.race.racers.slice(0,2).map(r=>r.lap)})).catch(()=>null));},30000);
  for(const p of pages)await p.getByRole('heading',{name:'RACE COMPLETE.'}).waitFor({timeout:240000});
  const states=await Promise.all(pages.map(p=>p.evaluate(()=>({time:window.__havoc.race.time,order:window.__havoc.race.standings.map(r=>r.id),humans:window.__havoc.race.racers.slice(0,2).map(r=>({id:r.id,finished:r.finished,laps:r.laps,respawns:r.respawns})),ping:window.__havoc.room.ping}))));
  assert.deepEqual(states[0].order,states[1].order);assert.equal(states[0].time,states[1].time);assert(states[0].humans.every(r=>r.finished>0&&r.laps.length===3));assert.deepEqual(errors,[]);
  await mkdir('artifacts/multiplayer',{recursive:true});await writeFile('artifacts/multiplayer/full-race.json',JSON.stringify({browser:browser.version(),source:'Two independent Chrome contexts, real public signaling and WebRTC; AI test drivers supply inputs for three continuous laps without teleportation or accelerated simulation',states,errors},null,2));console.log('Full online race passed',JSON.stringify(states));
}catch(e){console.error(e);throw e;}finally{clearInterval(timer);for(const p of pages)if(!p.isClosed())await p.evaluate(()=>{clearInterval(window.__drive);window.__havoc?.room?.close();}).catch(()=>{});await browser.close();}
