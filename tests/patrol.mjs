// Replay trusted browser inputs in a production build. The seed and frame
// clock are fixed, with no reads or writes to race internals.
import {selectCourse} from './race-course.mjs';
import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const out='test-results/patrol/'+(process.argv[2]??'play');
const base='http://127.0.0.1:49973/road-havoc/';
await mkdir(out,{recursive:true});
let chromiumGame;
const report={base,seed:17,frameMs:100,runs:[],errors:[]};

async function run(scenario,width,height){
 const region=6,touch=width<1000,label=scenario+'-'+width,viewport={width,height};
 const safe=scenario==='avoid',caught=scenario==='catch',fast=scenario==='escape';
 const controls=new Map();
 function pulse(times,side){times.forEach((t,i)=>controls.set(t,i%2?0:side));}
 pulse([-30,2,9,10,17,18,22,23,27,28,32,33,36,37],1);
 if(safe){
   pulse([42,43,44,47,48,51,52,58,59,61,63,64,66,68],1);
   pulse([70,90],-1);
 }else{
   pulse([40,43,45,47,48,50,51,57,58,60,62,63,66,67],1);
   pulse([68,69,70,74,75,77,80,81,85,86,88,89,93,94,98,99,101,103,104,105,107,108],-1);
 }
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
 await p.locator(fast?'[data-mode=combat]':'[data-mode=classic]').click();await click('start');await p.waitForSelector('.race-ui');
 const hud=()=>p.evaluate(()=>({time:document.querySelector('#timer').textContent,
   guide:document.querySelector('#guide').innerText,notice:document.querySelector('#race-notice').innerText,
   state:document.querySelector('.nitro-state').textContent,fuel:Number(document.querySelector('#nitro-value').textContent),
   item:document.querySelector('#item-name').textContent,health:parseFloat(document.querySelector('#health-fill').style.width)}));
 const shot=tag=>p.screenshot({path:out+'/'+label+tag+'.jpg',quality:90});
 const input=async(side,on)=>{
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',
     touchPoints:on?[{id:1,x:side<0?26:viewport.width-(width===568?110:26),y:viewport.height*.48}]:[]});
   else await p.keyboard[on?'down':'up'](side<0?'a':'d');
 };

 const row={label,viewport,touch,samples:{}};report.runs.push(row);
 const tap=async selector=>{
   if(selector.includes('restart'))await p.locator(selector).evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   const b=await p.locator(selector).boundingBox();
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
 };
 let side=0;
 const end=caught?134:fast?111:scenario==='reset'?83:84;
 for(let t=-30;t<=end;t++){
   await p.evaluate(()=>window.advance(1));
   if(t===64||t===78&&fast){
     const issues=await p.evaluate(()=>{
       const a=['#guide','.boost-button','.item-button','.drift-button'].map(q=>[q,document.querySelector(q).getBoundingClientRect()]);
       return a.flatMap(([name,r])=>{
         const conflicts=a.filter(([other,b])=>name!==other&&Math.min(r.right,b.right)>Math.max(r.left,b.left)+1&&Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)+1);
         return r.left<0||r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1||conflicts.length?[name]:[];
       });
     });
     assert.deepEqual(issues,[]);
   }
   if(t===59||t===64||t>=66&&t%2===0){
     const sample=row.samples[t]=await hud();
     if(t===64||t===68||t===84||t===100&&caught||t===102&&caught||t===104&&caught||t===90&&fast||[94,110,128].includes(t)&&caught||fast&&t===78)await shot('-'+t);
     if(t===64||t%10===0)console.log(label,t,sample.time,sample.guide,sample.health,sample.item,sample.state);
   }
   if(controls.has(t)){
     if(side)await input(side,false);
     side=controls.get(t);if(side)await input(side,true);
   }
   if(caught&&t===69)await p.keyboard.down('s');
   if(caught&&t===80)await p.keyboard.up('s');
   if(fast){
     if(t===68||t===85)await tap('.boost-button');
     if(t===72)await tap('.item-button');
   }
 }
 row.after=await hud();
 if(scenario==='reset'){
   await tap('[data-action=pause]');await p.waitForSelector('.pause-options');
   await p.evaluate(()=>window.advance(12));row.paused=await hud();
   await tap('[data-action=resume]');await p.evaluate(()=>window.advance(5));row.resumed=await hud();
   await tap('[data-action=pause]');await p.waitForSelector('.pause-options');
   await tap('[data-action=restart]');await p.waitForSelector('.pause-options',{state:'detached'});
   await p.waitForSelector('.race-ui');await p.evaluate(()=>window.advance(5));row.restarted=await hud();
 }
 row.inputs=await p.evaluate(()=>window.inputs);
 await chromiumGame.close();chromiumGame=undefined;
}
try{
 const list=[['catch',1160,704],['escape',844,390],['avoid',390,844],['reset',568,320],['avoid',320,568]];
 for(const [name,w,h] of list)if(!process.argv[3]||process.argv[3]===name)await run(name,w,h);
 for(const r of report.runs){
   const s=r.samples;
   assert(r.inputs.length>10&&r.inputs.every(a=>a[2]));
   assert.match(s[59].guide,/보행자/);
   if(r.label.startsWith('avoid')){
     assert(Object.values(s).every(a=>!a.guide.includes('위험')));
     assert.equal(s[70].health,100);assert.equal(s[70].guide,'');
   }
   else assert.match(s[68].guide,/경찰 출동/);
   if(r.label.startsWith('catch')){
     assert.match(s[94].guide,/위험 2/);assert.match(s[110].guide,/검거 · 감속/);assert.match(s[128].guide,/해제/);
   }
   if(r.label.startsWith('escape')){
     assert.equal(s[72].state,'ON');assert.equal(s[86].state,'OFF');assert(s[72].fuel<s[68].fuel);
     assert.notEqual(s[72].item,'EMPTY');assert.equal(s[76].item,'EMPTY');
     assert(Object.values(s).some(a=>a.guide.includes('해제')));
   }
   if(r.restarted){
     assert.equal(r.restarted.time,'00:00.00');
     assert.equal(r.after.time,r.paused.time);assert.match(r.resumed.guide,/위험/);assert.equal(r.restarted.guide,'');
   }
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
 await writeFile(out+'/browser.json',JSON.stringify(report,null,2));
 await chromiumGame?.close();
}
