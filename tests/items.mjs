import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const directory='artifacts/items';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({headless:true});
const report={browser:browser.version(),source:'Playwright Chromium, mobile viewport, native E-key input; development fixtures select items and position cars',items:[],errors:[]};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,recordVideo:{dir:directory,size:{width:390,height:844}}});
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
  await page.getByRole('button',{name:'레이스 시작',exact:true}).click();await page.getByRole('button',{name:'출발선으로',exact:true}).click();await page.waitForFunction(()=>!!window.__havoc?.race);
  await page.evaluate(()=>{
    const h=window.__havoc,r=h.race;h.profile.settings.autoThrottle=false;r.countdown=0;
    for(const other of r.racers.slice(1))other.destroyed=999;
    window.__prepareItem=()=>{
      h.goto(.078);const b=r.player.body;b.vx=b.vy=b.forwardSpeed=0;b.hp=50;b.invincible=0;
      for(const key of ['shieldTime','armorTime','ramTime','boostTime','miniBoost','empTime','oilTime'])b[key]=0;
      r.projectiles=[];r.hazards=[];r.events=[];for(const fx of h.scene.itemEffects)fx.object.removeFromParent();h.scene.itemEffects=[];r.paused=false;
    };
    window.__prepareItem();
  });
  await page.waitForTimeout(800);await page.screenshot({path:`${directory}/supply-capsules.png`});
  await page.evaluate(()=>{
    const h=window.__havoc,r=h.race,p=r.pickups.find(p=>p.kind==='item'),b=r.player.body;
    b.x=b.px=p.x;b.y=b.py=p.y;r.player.hint=-1;
  });
  await page.waitForFunction(()=>window.__havoc.race.player.item&&!window.__havoc.scene.pickupViews[0].visible&&document.querySelector('.item-button').classList.contains('charging'));
  const pickup=await page.evaluate(()=>({item:window.__havoc.race.player.item,hidden:!window.__havoc.scene.pickupViews[0].visible,charging:document.querySelector('.item-button').classList.contains('charging')}));assert(pickup.item&&pickup.hidden&&pickup.charging);report.pickup=pickup;
  const items=await page.evaluate(()=>window.__havoc.items);
  for(const item of items){
    await page.evaluate(item=>{window.__prepareItem();window.__havoc.setItem(item);},item);await page.waitForTimeout(80);
    const hud=await page.locator('.item-button').evaluate(el=>({label:el.getAttribute('aria-label'),path:el.querySelector('path').getAttribute('d'),color:el.style.getPropertyValue('--item-color')}));
    await page.keyboard.press('e');await page.waitForTimeout(item==='emp'||item==='shock'?300:180);
    const state=await page.evaluate(item=>{const h=window.__havoc;h.race.paused=true;return {consumed:h.race.player.item===null,active:h.scene.itemEffects.some(f=>f.event.type==='item'&&f.event.item===item)};},item);
    assert(state.consumed&&state.active,item);assert(hud.label&&hud.path&&hud.color);report.items.push({item,...state,hud});
    await page.screenshot({path:`${directory}/${item}.png`});
  }
  assert.equal(new Set(report.items.map(i=>i.hud.path)).size,14);
  // Run the actual delayed airstrike impacts and then verify transient cleanup.
  await page.evaluate(()=>{window.__prepareItem();const h=window.__havoc;h.setItem('airstrike');window.__impacts=0;const previous=h.scene.onEvent;h.scene.onEvent=e=>{if(e.type==='explosion'&&e.item==='airstrike')window.__impacts++;previous(e);};});
  await page.keyboard.press('e');await page.waitForFunction(()=>window.__impacts===3,{},{timeout:12000});
  assert.equal(await page.evaluate(()=>window.__impacts),3);await page.screenshot({path:`${directory}/airstrike-impact.png`});
  await page.waitForFunction(()=>window.__havoc.scene.itemEffects.length===0,{},{timeout:10000});assert.equal(await page.evaluate(()=>window.__havoc.scene.itemEffects.length),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  report.airstrikeImpacts=3;report.cleanup=true;report.overflow=false;
  // LOW quality has a bounded effect queue, and a fresh race clears old effects and pickup sprites.
  const low=await page.evaluate(async()=>{
    const h=window.__havoc;h.profile.settings.quality='low';const b=h.race.player.body;
    for(let i=0;i<70;i++)h.scene.effect({type:'item',item:'shield',x:b.x,y:b.y,value:1,racer:0});
    const count=h.scene.itemEffects.length,oldViews=h.scene.pickupViews.slice();await h.start();
    return {count,newEffects:h.scene.itemEffects.length,views:h.scene.pickupViews.length,pickups:h.race.pickups.length,oldDestroyed:oldViews.every(v=>!v.parent)};
  });assert.equal(low.count,20);assert.equal(low.newEffects,0);assert.equal(low.views,low.pickups);assert(low.oldDestroyed);report.low=low;
  assert.deepEqual(report.errors,[]);await context.close();
  await page.video().saveAs(`${directory}/items-demo.webm`);
  await page.video().delete();
}finally{await writeFile(`${directory}/playwright-report.json`,JSON.stringify(report,null,2));await browser.close();}
console.log('Item checks passed:',report.items.length,'items, pickup, 3 airstrike impacts, cleanup, LOW cap, restart, mobile layout.');
