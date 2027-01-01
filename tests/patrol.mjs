// Replay trusted browser inputs in a production build. The seed and frame
// clock are fixed, with no reads or writes to race internals.
import {patrolRoute} from './patrol-route.ts';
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
 const caught=scenario==='catch',fast=scenario==='escape';
 const route=patrolRoute(scenario),{controls,end}=route;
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
 const brake=async on=>{
   if(!touch)return p.keyboard[on?'down':'up']('s');
   const b=await p.locator('.drift-button').boundingBox();
   const point={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
   // Double tap and hold is the normal touch brake.
   if(on)await p.touchscreen.tap(point.x,point.y);
   await cdp.send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',touchPoints:on?[point]:[]});
   if(on)assert(await p.locator('.drift-button.secondary-pressed').count());
 };
 for(let t=-30;t<=end;t++){
   await p.evaluate(()=>window.advance(1));
   if(t===200||t===230&&fast){
     const issues=await p.evaluate(()=>{
       const a=['#guide','.boost-button','.item-button','.drift-button'].map(q=>[q,document.querySelector(q).getBoundingClientRect()]);
       return a.flatMap(([name,r])=>{
         const conflicts=a.filter(([other,b])=>name!==other&&Math.min(r.right,b.right)>Math.max(r.left,b.left)+1&&Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)+1);
         return r.left<0||r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1||conflicts.length?[name]:[];
       });
     });
     assert.deepEqual(issues,[]);
   }
   if(t===59||t>=194){
     const sample=row.samples[t]=await hud();
     if([200,218,224].includes(t)||caught&&[244,264,280].includes(t)||fast&&[230,246].includes(t))await shot('-'+t);
     if(t===59||t%10===0||t===218)console.log(label,t,sample.time,sample.guide,sample.health,sample.item,sample.state);
   }
   if(route.brake.has(t))await brake(route.brake.get(t));
   if(controls.has(t)){
     if(side)await input(side,false);
     side=controls.get(t);if(side)await input(side,true);
   }
   if(route.boost.includes(t))await tap('.boost-button');
   if(t===route.item)await tap('.item-button');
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
   assert.match(s[59].guide,/버스/);
   assert.match(s[200].guide,/보행자/);
   if(r.label.startsWith('avoid')){
     assert(Object.values(s).every(a=>!a.guide.includes('위험')));
     assert.equal(s[224].health,100);assert.equal(s[224].guide,'');
   }
   else assert.match(s[218].guide,/경찰 출동/);
   if(r.label.startsWith('catch')){
     assert.match(s[244].guide,/위험 2/);assert.match(s[264].guide,/검거 · 감속/);assert.match(s[280].guide,/해제/);
   }
   if(r.label.startsWith('escape')){
     assert.equal(s[223].state,'ON');assert.equal(s[246].state,'OFF');assert(s[223].fuel<s[218].fuel);
     assert.notEqual(s[223].item,'EMPTY');assert.equal(s[228].item,'EMPTY');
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
