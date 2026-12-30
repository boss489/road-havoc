import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const traffic=process.argv[3]==='traffic',rain=process.argv[3]==='rain',course=rain?6:traffic?2:10;
const base='http://127.0.0.1:49973/road-havoc/',out='test-results/patrol/'+(process.argv[2]||'magma-rooms')+'/';
await mkdir(out,{recursive:true});
const oldRoot='test-results/patrol/build/v8';
await mkdir(oldRoot,{recursive:true});
const source=execFileSync('git',['archive','9248065','--','src','index.html','vite.config.ts','package.json'],{maxBuffer:8e6});
execFileSync('tar',['-x','-C',oldRoot],{input:source});
for(const version of [8,9]){
 await build({root:version===8?oldRoot:'.',publicDir:resolve('public'),logLevel:'error',
  define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},
  build:{outDir:resolve('test-results/patrol/build/bundle-v'+version),emptyOutDir:true}});
}
const launch=()=>chromium.launch({args:['--single-process','--in-process-gpu']});
let b=await launch();
const report={browser:b.version(),base,v8:'9248065',v9:'local',signaling:'Local in-memory PeerJS signaling',cases:[],errors:[]};
const click=(p,action)=>p.locator('[data-action='+action+']').first().click();
const snapshot=p=>p.evaluate(()=>{
 const h=window.__havoc,r=h.room;
 return {region:r.region,status:r.status,match:r.match,hasRace:!!(r.race||h.race),links:r.links.size,members:r.members.map(m=>({peer:m.peer,car:m.car,ready:m.ready})),credits:h.profile.credits,races:h.profile.races};
});
try{
 for(const [hv,gv] of [[8,9],[9,8]]){
 if(hv===9){await b.close();b=await launch();}
 const c=await b.newContext({viewport:{width:980,height:600},serviceWorkers:'block'});
 const item={host:hv,guestVersion:gv,bundles:{},signaling:[],pipes:[]};report.cases.push(item);
 const peers=new Map();
 await c.routeWebSocket('**/*',socket=>{
    const src=new URL(socket.url()).searchParams.get('id');peers.set(src,socket);
    socket.onMessage(raw=>{const msg=JSON.parse(raw);if(msg.dst){item.signaling.push(msg.type);peers.get(msg.dst)?.send(JSON.stringify({...msg,src}));}});
    socket.send(JSON.stringify({type:'OPEN'}));
 });
 async function tab(ver,id){
   const root='test-results/patrol/build/bundle-v'+ver+'/';
   const p=await c.newPage();p.setDefaultTimeout(18000);
   p.on('pageerror',e=>report.errors.push(e.message));
   await p.route('**/*',r=>{
    const url=r.request().url();
    if(new URL(url).hostname==='0.peerjs.com')return r.fulfill({body:id,headers:{'Access-Control-Allow-Origin':'*'}});
    return url.startsWith(base)?r.fulfill({path:root+(url.slice(base.length).split('?')[0]||'index.html')}):r.abort();
   });
   const wait=p.waitForResponse(r=>r.url().includes('/assets/index-')&&r.url().endsWith('.js'));
   await p.goto(base);await p.waitForSelector('.hero-cta');
   const res=await wait,body=await res.body(),file=res.url().slice(base.length);
   assert(body.equals(await readFile(root+file)));
   item.bundles[id]={version:ver,file,sha256:createHash('sha256').update(body).digest('hex')};
   await click(p,'online-menu');return p;
 }
 const host=await tab(hv,'host');
 await click(host,'online-host');await host.waitForFunction(()=>window.__havoc.room?.status==='lobby');
 const code=await host.locator('.room-code strong').textContent();
 await host.locator('#online-region').selectOption(hv===9?String(course):'1');
 async function join(ver,id){
   const g=await tab(ver,id);
   await g.locator('#online-car').selectOption('volt');
   await g.locator('#online-code').fill(code);await click(g,'online-join');
   await host.waitForFunction(id=>window.__havoc.room?.links.has(id),id);
   const connected=await host.waitForFunction(id=>window.__havoc.room?.links.get(id)?.connection.open,id,{timeout:1200}).catch(()=>null);
   item.pipes.push({id,transport:connected?'Local WebRTC':'BroadcastChannel after no ICE'});
   if(!connected)for(const client of [host,g])await client.evaluate(id=>{
    const room=window.__havoc.room,conn=(room.host?room.links.get(id):[...room.links.values()][0]).connection;
    const pipe=new BroadcastChannel('check-'+room.code+id);
    window.wire??=[];pipe.onmessage=e=>{window.wire.push({id,rx:e.data});conn.emit('data',e.data);};
    conn.send=m=>{window.wire.push({id,tx:m});pipe.postMessage(m)};
    conn.dataChannel??={bufferedAmount:0};Object.defineProperty(conn,'open',{value:true,configurable:true});conn.emit('open');
   },id);
   return g;
 }
 const incumbent=await join(hv,'existing');
 await click(incumbent,'online-ready');
 await host.waitForFunction(()=>window.__havoc.room.members.length===2&&window.__havoc.room.members.every(m=>m.ready));
 item.before=await snapshot(host);
 const guest=await join(gv,'mismatch');
 await guest.waitForSelector('#connection-error');item.error=await guest.locator('#connection-error').textContent();
 assert.match(item.error,/게임 버전/);
 await guest.screenshot({path:out+'v'+hv+'-v'+gv+'-error.jpg'});
 await host.waitForFunction(()=>window.__havoc.room.links.size===1);
 item.after=await snapshot(host);
 item.events=await host.evaluate(()=>window.wire?.filter(e=>e.id==='mismatch')||[]);
 item.guest=await guest.evaluate(()=>({room:!!window.__havoc.room,race:!!window.__havoc.race,races:window.__havoc.profile.races}));
 item.incumbent=await incumbent.evaluate(()=>{const r=window.__havoc.room;return {status:r.status,match:r.match,hasRace:!!r.race,members:r.members};});
 assert.deepEqual(item.before,item.after);assert.equal(item.before.status,'lobby');assert.equal(item.before.region,hv===9?course:1);
 assert(!item.before.hasRace&&!item.guest.room&&!item.guest.race&&!item.incumbent.hasRace);
 assert.deepEqual(item.incumbent.members,item.before.members);
 if(item.events.length){
   assert(item.events.some(e=>e.rx?.type==='hello'&&e.rx.version===gv));
   assert(item.events.some(e=>e.tx?.type==='error'));assert(!item.events.some(e=>['lobby','go','start'].includes(e.tx?.type)));
 }
 await host.screenshot({path:out+'v'+hv+'-lobby.jpg'});
 if(hv===9&&rain){
  await click(host,'online-start');
  await incumbent.waitForFunction(()=>window.__havoc.race?.traffic.lanes[0].active,undefined,{timeout:90000});
  item.rain=await Promise.all([host,incumbent].map(p=>p.evaluate(()=>{
    const r=window.__havoc.race;
    return {time:r.time,region:r.track.region,patrol:!!r.patrol,bus:r.traffic.lanes[0]};
  })));
  for(const {time,region,patrol,bus} of item.rain){
    assert(region===6&&!patrol&&bus.active&&bus.bus);
    const {start,end,first}=bus.route;
    assert(Math.abs(bus.s-(start+end)/2-bus.speed*(Math.round(time*120)/120-first))<.01);
  }
  await incumbent.keyboard.down('d');
  await host.waitForFunction(()=>window.__havoc.race.racers[1].input.steer>.5);
  item.receivedRight=true;await incumbent.keyboard.up('d');
 }else if(hv===9&&traffic){
  await click(host,'online-start');
  await incumbent.waitForSelector('#guide.rock-alert');
  const observe=p=>p.evaluate(()=>{
    const {room,race:r}=window.__havoc;
    return {time:r.time,region:r.track.region,car:r.traffic.cars[0],hud:document.querySelector('#guide').textContent,status:room.status};
  });
  item.approach=await Promise.all([host,incumbent].map(observe));
  for(const s of item.approach){
    assert.equal(s.region,course);assert.equal(s.status,'racing');assert(s.car.bus);
    assert.match(s.hud,/버스/);
    assert(Math.abs(s.car.x-(s.car.point.x+(Math.round(s.time*120)/120-s.car.point.first)*142))<.01);
  }
  assert.deepEqual(item.approach[0].car.point,item.approach[1].car.point);
  await incumbent.keyboard.down('d');
  await host.waitForFunction(()=>window.__havoc.race.racers[1].input.steer>.5);
  item.receivedRight=true;await incumbent.keyboard.up('d');
  await incumbent.waitForFunction(()=>window.__havoc.race.time>3.85);
  await incumbent.screenshot({path:out+'guest-bus.jpg'});
  await incumbent.waitForFunction(()=>window.__havoc.race.time>5.35);
  item.exit=await observe(incumbent);assert(item.exit.car.x>item.exit.car.point.x);
  item.lanes=[];
  for(const index of [0,1]){
    await incumbent.waitForFunction(i=>window.__havoc.race.traffic.lanes[i].active,index);
    const samples=await Promise.all([host,incumbent].map(p=>p.evaluate(i=>{
      const r=window.__havoc.race,c=r.traffic.lanes[i];
      return {time:r.time,vehicle:c};
    },index)));
    for(const {time,vehicle:v} of samples){
      assert(v.active);
      const elapsed=Math.round(time*120)/120-v.route.first;
      assert.equal(Math.sign(v.speed),index?1:-1);
      assert(Math.abs(v.s-(v.route.start+v.route.end)/2-v.speed*elapsed)<.01);
    }
    item.lanes.push(samples);
  }
  if(item.pipes[0].transport.startsWith('Broadcast')){
    item.delivery=await incumbent.evaluate(()=>window.wire.flatMap(e=>e.rx?.events||[]).filter(e=>e.text==='버스 접촉'));
  }
 }else if(hv===9){
  await click(host,'online-start');
  await incumbent.waitForSelector('#guide.rock-alert');
  const readSite=p=>p.evaluate(()=>{
    const {room,race:r}=window.__havoc;
    return {status:room.status,time:r.time,region:r.track.region,seed:r.rockfall.seed,site:r.rockfall.sites[0],hud:document.querySelector('#guide').textContent};
  });
  item.warning=await Promise.all([host,incumbent].map(readSite));
  const [h,g]=item.warning;
  for(const s of [h,g]){
   assert.equal(s.status,'racing');assert.equal(s.region,10);
   assert.equal(s.site.remaining,570-Math.round(s.time*120));
   assert.match(s.hud,/낙석/);
  }
  assert.equal(h.seed,g.seed);assert.equal(h.site.x,g.site.x);assert.equal(h.site.y,g.site.y);
  item.mismatchedSeedIgnored=await incumbent.evaluate(()=>{
    const room=window.__havoc.room,prev=room.nextState,tick=room.race.tick;
    const changed={...prev,tick:tick+1,rockSeed:(prev.rockSeed+1)>>>0};
    [...room.links.values()][0].connection.emit('data',changed);
    return room.nextState===prev&&room.race.tick===tick;
  });
  assert(item.mismatchedSeedIgnored);
  await incumbent.keyboard.down('a');
  await host.waitForFunction(()=>window.__havoc.race.racers[1].input.steer<-.5);
  item.receivedLeft=true;await incumbent.keyboard.up('a');
  await incumbent.screenshot({path:out+'guest-warning.jpg'});
  await incumbent.waitForFunction(()=>window.__havoc.race.time>=4.76);
  item.impact=await readSite(incumbent);
  assert(item.impact.site.remaining<=0&&item.impact.site.remaining>=-144);
  if(item.pipes[0].transport.startsWith('Broadcast')){
   item.impacts=await incumbent.evaluate(()=>window.wire.flatMap(e=>e.rx?.events||[]).filter(e=>e.type==='rock'));
   assert.equal(item.impacts.filter(e=>e.x===g.site.x&&e.y===g.site.y).length,1);
  }
 }
 item.passed=true;console.log('PASS',hv,gv,item.error,item.pipes);await c.close();
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(out+'versions.json',JSON.stringify(report,null,2));await b.close()}
