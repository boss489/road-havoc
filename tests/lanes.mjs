// Production UI only. Replay the same steering up to the approach warning.
// Times are tenths of a second. Start pairs give [time, steering] (-1 left,
// 1 right, 0 release). Later lists toggle the right key off and on during
// the bend. To pass the bus, first steer left for 0.2 s.
import {selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const out='test-results/lanes/'+(process.argv[2]??'play');
const base='http://127.0.0.1:49716/road-havoc/';
await mkdir(out,{recursive:true});
let chromiumGame;
const report={base,seed:17,frameMs:100,runs:[],errors:[]};
const drives=[
 {region:4,name:'bus',touch:false,alert:'저속 버스',contact:'저속 버스 접촉',
  start:[[30,1],[33,0],[38,-1],[41,0],[45,-1],[46,0],[60,1],[61,0],[64,1],[65,0],[67,1]],
  hit:[69,70,72,73,75,76,77,78,79,80,81,82,83,85,86,88,89,91,92,94,95,96,97,98,99],
  pass:[74,75,79,80,81,82,83,85,86,89,90,91,92,93,94,95,96,98,99]},
 {region:2,name:'sedan',touch:true,alert:'대향차',contact:'대향차 접촉',
  start:[[30,-1],[33,0],[38,1],[41,0],[45,1],[47,0],[50,-1],[51,0],[56,1],[57,0],[59,1],[61,0],[63,1],[64,0],[65,1],[66,0],[67,1]],
  hit:[69,70,72,73,78,79,81,82,84,86,87,88,89,91,92,94,95,97,99],
  pass:[76,77,79,81,82,83,84,86,87,89,90,92,95,96,98]}
];
async function run(d,dodge){
 const {touch,region}=d,label=d.name+(dodge?'-pass':'-hit');
 const controls=new Map([...d.start,...(dodge&&!touch?[[68,-1],[70,1]]:[]),
   ...(dodge?d.pass:d.hit).map((t,i)=>[t,i%2])]);
 const viewport=touch?{width:844,height:390}:{width:1160,height:704};
 chromiumGame=await chromium.launch({args:['--single-process','--in-process-gpu']});
 report.browser=chromiumGame.version();
 const ctx=await chromiumGame.newContext({viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.fulfill({path:'dist/'+(r.request().url().slice(base.length).split('?')[0]||'index.html')}):r.abort());
 const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)report.errors.push(r.url())});
 await p.addInitScript(()=>{
   const raf=requestAnimationFrame.bind(window),now=Date.now;
   let queue=[],time=0;
   Date.now=()=>document.querySelector('.loading-ui')?17:now();
   window.requestAnimationFrame=fn=>document.body?.classList.contains('racing')?queue.push(fn):raf(fn);
   window.advance=count=>{
     for(let i=0;i<count;i++){
       const current=queue;queue=[];time+=100;
       for(const fn of current)fn(time);
     }
   };
   window.inputs=[];
   for(const type of ['pointerdown','pointerup','keydown','keyup'])addEventListener(type,e=>{
     const action=e.code||e.target.closest('[data-control]')?.dataset.control;
     if(action)window.inputs.push([type,action,e.isTrusted,time]);
   },true);
 });
 const js=p.waitForResponse(r=>r.url().includes('/assets/index-')&&r.url().endsWith('.js'));
 await p.goto(base);await p.waitForSelector('.hero-cta');
 const bundle=await js,bytes=await bundle.body();
 assert(bytes.equals(await readFile('dist/'+bundle.url().slice(base.length))));
 report.bundle=bundle.url();report.sha256=createHash('sha256').update(bytes).digest('hex');
 assert.equal(await p.evaluate(()=>!!window.__havoc),false);
 const click=action=>p.locator('[data-action='+action+']').first().click();
 await click('race-menu');await selectCourse(p,region);
 await p.locator('[data-mode=classic]').click();await click('start');await p.waitForSelector('.race-ui');
 const hud=()=>p.evaluate(()=>({time:document.querySelector('#timer').textContent,
   guide:document.querySelector('#guide').innerText,notice:document.querySelector('#race-notice').innerText,
   health:parseFloat(document.querySelector('#health-fill').style.width)}));
 const shot=tag=>p.screenshot({path:out+'/'+label+tag+'.jpg',quality:90});
 const input=async(side,on)=>{
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',
     touchPoints:on?[{id:1,x:side<0?26:viewport.width-26,y:viewport.height*.48}]:[]});
   else await p.keyboard[on?'down':'up'](side<0?'a':'d');
 };
 const row={label,viewport,touch};report.runs.push(row);
 let side=0,previous=-31;
 const photo=dodge?89:(touch?93:88);
 for(const t of [...new Set([...controls.keys(),68,84,photo,100])].sort((a,b)=>a-b)){
   await p.evaluate(n=>window.advance(n),t-previous);previous=t;
   if(t===68)row.warning=await hud();
   if(t===84){row.approach=await hud();if(dodge)await shot('-approach');}
   if(t===photo){row.meeting=await hud();await shot('');}
   if(controls.has(t)){
     if(side)await input(side,false);
     side=controls.get(t);if(side)await input(side,true);
   }
 }
 row.after=await hud();
 if(touch&&dodge){
   const read=()=>p.evaluate(()=>({state:document.querySelector('.nitro-state').textContent,
     fuel:Number(document.querySelector('#nitro-value').textContent),item:document.querySelector('#item-name').textContent}));
   const use=async selector=>{
     const b=await p.locator(selector).boundingBox();
     await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
     await p.evaluate(()=>window.advance(3));
     return read();
   };
   const before=await read(),on=await use('.boost-button'),off=await use('.boost-button'),used=await use('.item-button');
   row.controls={before,on,off,used};
   assert.equal(on.state,'ON');assert.equal(off.state,'OFF');assert(on.fuel<before.fuel);
   assert.notEqual(before.item,'EMPTY');assert.equal(off.item,before.item);assert.equal(used.item,'EMPTY');
 }
 row.inputs=await p.evaluate(()=>window.inputs);
 console.log(label,row.warning,row.meeting,row.after,row.inputs.length);
 await chromiumGame.close();chromiumGame=undefined;
}
try{
 for(const d of drives)for(const dodge of [true,false])await run(d,dodge);
 for(const [i,r] of report.runs.entries()){
   assert(r.inputs.length>10&&r.inputs.every(a=>a[2]));
   const d=drives[Math.floor(i/2)];
   assert(r.warning.guide.includes(d.alert));assert.equal(r.approach.health,100);
   if(i%2===0)assert.equal(r.after.health,100);
   else {assert(r.after.health<100);assert(r.meeting.health>=r.after.health);assert([r.meeting.notice,r.after.notice].some(n=>n.includes(d.contact)));}
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
 await writeFile(out+'/browser.json',JSON.stringify(report,null,2));
 await chromiumGame?.close();
}
