// Production preview with a real render clock. Drive via visible controls,
// observe the shipped HUD and restore only files exported by this session.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {total} from '../src/rally.ts';

const base=process.env.ROAD_PRODUCTION_URL||'http://127.0.0.1:4173/';
const out=process.env.OUTPUT_DIR||'test-results/rally';
await mkdir(out,{recursive:true});
const browser=await chromium.launch();
const p=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
p.setDefaultTimeout(30000);
const cdp=await p.context().newCDPSession(p);
const report={browser:browser.version(),touches:0,shots:[],errors:[],drives:[]};
p.on('pageerror',e=>report.errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
p.on('response',r=>{if(r.status()>=400)report.errors.push(r.url());});
await p.exposeFunction('observeTap',(type,trusted)=>{
  if(type!=='touch'||!trusted)report.errors.push('unexpected pointer');
  report.touches++;
});
await p.addInitScript(()=>addEventListener('pointerdown',e=>window.observeTap(e.pointerType,e.isTrusted),true));
async function shot(name){
  if(!name.endsWith('-drive'))await p.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
  await p.screenshot({path:out+'/'+name+'.png'});report.shots.push(name);
}
const profile=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('road-havoc-backup')).profile);
async function tap(selector){
  const button=p.locator(selector).first();
  await button.waitFor();
  const b=await button.boundingBox();
  assert(b.width>=44&&b.height>=44,selector+' '+JSON.stringify(b));
  await button.tap();
}
const action=a=>tap('[data-action='+a+']');
async function reload(offline=false){
  const response=await p.reload();
  if(offline)assert(response.fromServiceWorker());
  await p.waitForSelector('.hero-cta');
  assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');
}
async function drive(actionName,name,inputs){
  await action(actionName);
  await p.waitForSelector('.cup-ui');
  const controls={};
  for(const id of ['brake','right','boost']){
    const b=await p.locator('[data-control='+id+']').boundingBox();
    controls[id]={id:1,x:b.x+b.width/2,y:b.y+b.height/2};
  }
  const row={name,events:[]};
  for(const [seconds,key] of inputs){
    await p.waitForFunction(t=>Number(document.querySelector('#timer')?.innerText.split(':')[1])>=t||document.querySelector('.cup-results'),seconds);
    if(await p.locator('.cup-results').count())break;
    if(key==='shot')await shot(name+'-drive');
    else if(key==='boost')await p.touchscreen.tap(controls.boost.x,controls.boost.y);
    else await cdp.send('Input.dispatchTouchEvent',key==='up'?{type:'touchEnd',touchPoints:[]}:{type:'touchStart',touchPoints:[controls[key]]});
    row.events.push([key,await p.locator('#timer').textContent({timeout:1000}).catch(()=>null)]);
  }
  await p.waitForSelector('.cup-results');
  row.result=await p.locator('.cup-card').innerText();
  report.drives.push(row);console.log(row);
  await shot(name);
  return row.result;
}
try{
  await p.goto(base);await p.waitForSelector('.hero-cta');
  const original=await profile();
  assert.equal(original.races,0);assert.equal(original.credits,2500);
  for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
    await p.setViewportSize({width,height});await shot(width+'-home');
    await action('cup');await shot(width+'-cup');
    await action('close-modal');
  }
  await action('cup');
  await action('cup-double');await p.waitForSelector('.cup-ui');await action('pause');
  await p.waitForSelector('.pause-dialog');await shot('pause');
  const frozen=await p.locator('#timer').innerText();
  await p.waitForTimeout(350);
  assert.equal(await p.locator('#timer').innerText(),frozen);
  await action('resume');await p.waitForSelector('.pause-dialog',{state:'detached'});
  await action('pause');await action('cup');
  assert.deepEqual(await profile(),original);
  assert.match(await drive('cup-start','neon-miss',[[1,'shot']]),/속도 조건 실패/);
  assert.deepEqual(await profile(),original);
  assert.match(await drive('restart','neon',[[2.3,'boost'],[3.6,'shot']]),/다음 경기로/);
  const first=await profile();
  assert.equal(first.cup.current.length,1);assert(!first.cup.current[0].double);
  assert.deepEqual(first,{...original,cup:first.cup});
  await reload();assert.deepEqual(await profile(),first);
  const shortcut=await p.locator('[data-action=cup]').innerText();
  assert.match(shortcut,/랠리 컵 2\/3/);
  assert(shortcut.includes('누적 '+total(first.cup.current).points+'점'));
  await action('cup');await shot('resume');
  assert.match(await p.locator('.cup-plan').innerText(),/2차전 · IRON HARBOR/);
  await action('close-modal');await action('settings');
  const download=p.waitForEvent('download');await action('backup-export');
  const file=await (await download).path();
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')).profile,first);
  await action('close-modal');
  await action('offline');await tap('[data-offline=prepare]');
  await p.waitForSelector('[data-state=ready]');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await action('close-modal');
  await p.context().setOffline(true);await reload(true);
  await action('cup');
  assert.match(await drive('cup-double','harbor-miss',[[2.3,'shot']]),/속도 조건 실패/);
  assert.deepEqual(await profile(),first);
  const harbor=[[3.16,'brake'],[3.94,'up'],[4.35,'boost'],[4.7,'shot']];
  const sand=[[2.83,'right'],[3.24,'up'],[3.65,'shot']];
  async function finish(actionName,name,inputs){
    for(let attempt=1;attempt<=3;attempt++){
      const result=await drive(attempt===1?actionName:'restart',name+attempt,inputs);
      if(!await p.locator('[data-action=restart]').count())return result;
    }
    assert.fail(name+' could not finish');
  }
  assert.match(await finish('restart','harbor',harbor),/다음 경기로/);
  const second=await profile();
  assert.equal(second.cup.current.length,2);assert(second.cup.current[1].double);
  assert.deepEqual(second,{...original,cup:second.cup});
  await action('home');await action('settings');
  const chooser=p.waitForEvent('filechooser');await action('backup-import');
  await (await chooser).setFiles({name:'rally.json',mimeType:'application/json',buffer:await readFile(file)});
  await action('backup-confirm');
  await p.waitForSelector('[data-action=backup-confirm]',{state:'detached'});
  await reload(true);assert.deepEqual(await profile(),first);
  await action('cup');await shot('restored');
  assert.match(await finish('cup-start','restored-harbor',harbor),/다음 경기로/);
  const restored=await profile();
  assert.equal(restored.cup.current.length,2);assert(!restored.cup.current[1].double);
  await reload(true);assert.deepEqual(await profile(),restored);
  await action('cup');assert.equal(await p.locator('[data-action=cup-start]').count(),0);
  assert.match(await drive('cup-double','apex-wall',[[3,'shot']]),/가드레일/);
  assert.deepEqual(await profile(),restored);
  assert.match(await finish('restart','final',sand),/랠리 컵 완주[^]*800 CR/);
  const after=await profile();
  assert.equal(after.cup.best.length,3);assert(after.cup.best[2].double);
  assert.deepEqual(after.cup.current,[]);
  assert.deepEqual(after,{...original,credits:3300,cup:after.cup});
  report.firstCup=after.cup.best;
  await reload(true);assert.deepEqual(await profile(),after);
  await action('cup');await shot('best');
  assert.match(await p.locator('.cup-top').innerText(),new RegExp('최고 '+total(after.cup.best).points+'점'));
  assert.match(await drive('cup-double','replay-neon',[[1.4,'boost']]),/다음 경기로/);
  assert.match(await finish('cup-start','replay-harbor',harbor),/다음 경기로/);
  assert.match(await finish('cup-start','replay-final',sand),/랠리 컵 완주/);
  await reload(true);
  const final=await profile();
  assert.deepEqual(final,{...after,cup:final.cup});
  assert.deepEqual(final.cup.current,[]);
  assert(total(final.cup.best).points>=total(after.cup.best).points);
  report.best=final.cup.best;
  assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
  if(!report.passed)await shot('failure');
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));
  await browser.close();
}
