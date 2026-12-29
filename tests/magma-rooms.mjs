import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:46371/road-havoc/',out='artifacts/improvements/magma-rift/'+(process.argv[2]||'rooms')+'/';
await mkdir(out,{recursive:true});
const oldRoot='test-results/magma-rift/v5';
await mkdir(oldRoot,{recursive:true});
const source=execFileSync('git',['archive','66cee0b','--','src','index.html','vite.config.ts','package.json'],{maxBuffer:8e6});
execFileSync('tar',['-x','-C',oldRoot],{input:source});
for(const version of [5,6]){
 await build({root:version===5?oldRoot:'.',publicDir:resolve('public'),logLevel:'error',
  define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},
  build:{outDir:resolve('test-results/magma-rift/bundle-v'+version),emptyOutDir:true}});
}
const launch=()=>chromium.launch({args:['--single-process','--in-process-gpu']});
let b=await launch();
const report={browser:b.version(),base,v5:'66cee0b',v6:'local',signaling:'Local in-memory PeerJS signaling',cases:[],errors:[]};
const click=(p,action)=>p.locator('[data-action='+action+']').first().click();
const snapshot=p=>p.evaluate(()=>{
 const h=window.__havoc,r=h.room;
 return {region:r.region,status:r.status,match:r.match,hasRace:!!(r.race||h.race),links:r.links.size,members:r.members.map(m=>({peer:m.peer,car:m.car,ready:m.ready})),credits:h.profile.credits,races:h.profile.races};
});
try{
 for(const [hv,gv] of [[5,6],[6,5]]){
 if(hv===6){await b.close();b=await launch();}
 const c=await b.newContext({viewport:{width:980,height:600},serviceWorkers:'block'});
 const item={host:hv,guest:gv,bundles:{},signaling:[],pipes:[]};report.cases.push(item);
 const peers=new Map();
 await c.routeWebSocket('**/*',socket=>{
    const src=new URL(socket.url()).searchParams.get('id');peers.set(src,socket);
    socket.onMessage(raw=>{const msg=JSON.parse(raw);if(msg.dst){item.signaling.push(msg.type);peers.get(msg.dst)?.send(JSON.stringify({...msg,src}));}});
    socket.send(JSON.stringify({type:'OPEN'}));
 });
 async function tab(ver,id){
   const root='test-results/magma-rift/bundle-v'+ver+'/';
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
 await host.locator('#online-region').selectOption(hv===6?'10':'1');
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
 assert.deepEqual(item.before,item.after);assert.equal(item.before.status,'lobby');assert.equal(item.before.region,hv===6?10:1);
 assert(!item.before.hasRace&&!item.guest.room&&!item.guest.race&&!item.incumbent.hasRace);
 assert.deepEqual(item.incumbent.members,item.before.members);
 if(item.events.length){
   assert(item.events.some(e=>e.rx?.type==='hello'&&e.rx.version===gv));
   assert(item.events.some(e=>e.tx?.type==='error'));assert(!item.events.some(e=>['lobby','go','start'].includes(e.tx?.type)));
 }
 await host.screenshot({path:out+'v'+hv+'-lobby.jpg'});
 if(hv===6){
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
