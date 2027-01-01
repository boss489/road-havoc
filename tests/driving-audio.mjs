// Run after npm run build. Exercise the shipped subpath with an empty profile,
// observing Web Audio after each sample's gain and after the master limiter.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base='http://127.0.0.1:49974/road-havoc/',out='test-results/driving-audio';
await mkdir(out,{recursive:true});
const report={errors:[],runs:[]};

function probe(){
  const next=new WeakMap(),connect=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start;
  const meters=[],events=[],touches=[];
  function meter(node,name){
    const analyser=node.context.createAnalyser();
    analyser.fftSize=4096;
    connect.call(node,analyser);
    meters.push({analyser,name});
  }
  AudioNode.prototype.connect=function(dest,...args){
    next.set(this,dest);
    if(dest===this.context.destination){
      window.ctx=this.context;
      meter(this,'output');
    }
    return connect.call(this,dest,...args);
  };
  AudioBufferSourceNode.prototype.start=function(when=0,offset=0,...args){
    const b=this.buffer;
    const name=b?.duration.toFixed(3);
    if(['2.220','5.100','2.274'].includes(name)){
      const data=b.getChannelData(0);
      const gain=this.loop?next.get(next.get(this)):next.get(this);
      // Nearby cars can play the same cut, at an attenuated per-voice gain.
      const driverBoost=!this.loop&&offset===.618854&&next.get(gain).gain.value===1;
      meter(gain,driverBoost?'driverBoost':name);
      events.push({name,offset,loop:this.loop,driverBoost,seam:Math.abs(data.at(-1)-data[0]),
        delayMs:1000*Math.max(0,when-this.context.currentTime)});
    }
    return start.call(this,when,offset,...args);
  };
  addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')touches.push(e.target.closest('button')?.dataset.control??e.target.closest('button')?.dataset.action);
  },true);
  window.readMix=()=>{
    const peaks={};
    for(const {analyser,name} of meters){
      if(analyser.context!==window.ctx)continue;
      const a=new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(a);
      peaks[name]=Math.max(peaks[name]??0,Math.max(...a),-Math.min(...a));
    }
    return {events,touches,peaks};
  };
}

async function run(fault){
  const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
  const row={fault,requests:[]};
  report.runs.push(row);
  report.browser=browser.version();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    page.on('pageerror',error=>report.errors.push(error.message));
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(!url.startsWith(base))return route.abort();
      const file=url.slice(base.length).split('?')[0]||'index.html';
      if(file.startsWith('sound/')){
        row.requests.push(file);
        if(fault)return route.fulfill({status:404,body:'missing sample'});
      }
      return route.fulfill({path:'dist/'+file});
    });
    await page.addInitScript(probe);
    const tap=action=>page.locator('[data-action='+action+']').first().tap();
    const shot=tag=>page.screenshot({path:out+'/'+tag+'.png'});
    const read=()=>page.evaluate(()=>window.readMix());
    const save=async()=>{
      await page.getByRole('button',{name:'설정 저장'}).tap();
      await page.locator('#settings-form').waitFor({state:'detached'});
    };
    await page.goto(base);
    await page.locator('.hero-cta').waitFor();
    assert.equal(await page.evaluate(()=>typeof window.__havoc),'undefined');
    if(!fault)await shot('home');
    await tap('settings');
    await page.locator('[name=music]').uncheck();
    await page.locator('[name=volume]').fill('0');
    await save();
    await page.reload();
    await tap('settings');
    assert.equal(await page.locator('[name=volume]').inputValue(),'0');
    assert.equal(await page.locator('[name=music]').isChecked(),false);
    await page.waitForTimeout(350);
    row.muted=(await read()).peaks.output;
    assert.equal(row.muted,0);
    await page.locator('[name=volume]').fill('0.55');
    await save();
    await tap('continue');
    await page.locator('[data-action=skip]').waitFor();
    if(!fault)await shot('lesson');
    await tap('skip');
    await page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>55);
    await page.locator('.boost-button').tap();
    await page.waitForFunction(()=>document.querySelector('.nitro-state').textContent==='ON');
    await page.waitForFunction(()=>window.readMix().peaks.output>.01);
    if(!fault)await page.waitForFunction(()=>window.readMix().peaks.driverBoost>.001);
    row.drive=await read();
    assert(row.drive.peaks.output<.98);
    assert(row.drive.touches.includes('continue')&&row.drive.touches.includes('boost'));
    assert.deepEqual([...new Set(row.requests)].sort(),['sound/drive.mp3','sound/rev.mp3','sound/roadbed.mp3']);
    if(fault)assert.equal(row.drive.events.length,0);
    else{
      for(const name of ['2.220','5.100']){
        const loops=row.drive.events.filter(e=>e.name===name&&e.loop);
        assert.equal(loops.length,1);
        assert(loops[0].seam<.01&&row.drive.peaks[name]>.0001);
      }
      const driver=row.drive.events.filter(e=>e.driverBoost);
      assert.equal(driver.length,1);
      assert(driver[0].delayMs<1);
      await shot('nitro');
    }
    await tap('pause');
    await page.waitForTimeout(750);
    row.paused=(await read()).peaks;
    assert(row.paused.output<.0001);
    await page.evaluate(()=>window.ctx.suspend());
    await tap('resume');
    await page.waitForFunction(()=>window.ctx.state==='running'&&window.readMix().peaks.output>.01);
    await page.evaluate(()=>{
      dispatchEvent(new PageTransitionEvent('pagehide'));
      dispatchEvent(new PageTransitionEvent('pageshow'));
    });
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.ctx.state),'running');
    await page.evaluate(()=>window.ctx.close());
    await tap('pause');
    await tap('resume');
    await page.waitForFunction(()=>window.ctx.state==='running'&&window.readMix().peaks.output>.01);
    if(!fault)await page.waitForFunction(()=>window.readMix().peaks['2.220']>.001);
    row.recreated=await read();
    await page.reload();
    await page.locator('.hero-cta').waitFor();
    assert.doesNotMatch(await page.locator('.hero-cta').innerText(),/첫 레이스 시작/);
    row.passed=true;
  }finally{await browser.close();}
}

try{
  await run(false);
  await run(true);
  assert.deepEqual(report.errors,[]);
  console.log('Production mobile driving audio, mute, recovery and synth fallback passed.');
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
