import {selectCourse} from './race-course.mjs';
import assert from 'node:assert/strict';import {chromium} from 'playwright';import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.ROAD_DEV_URL||'http://127.0.0.1:5178/',out=process.env.AUDIO_OUTPUT||'test-results/audio';await mkdir(out,{recursive:true});const report={cases:[],errors:[],tracks:{}};
const options={executablePath:process.env.CHROMIUM_PATH||undefined,args:['--single-process','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']};let browser=await chromium.launch(options);
try{const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});await context.addInitScript(()=>{const original=AudioNode.prototype.connect;AudioNode.prototype.connect=function(dest,...args){if(dest===this.context.destination&&this.context instanceof AudioContext){const a=this.context.createAnalyser();a.fftSize=2048;original.call(this,a);original.call(a,dest);window.__audioAnalyser=a;return dest;}return original.call(this,dest,...args);};});
const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));const state=()=>page.evaluate(()=>window.__havoc.audio),wait=(f)=>page.waitForFunction(f,null,{timeout:60000}),tap=(action,filt='')=>page.locator(`[data-action="${action}"]${filt}`).first().tap(),signal=()=>page.evaluate(()=>{const a=window.__audioAnalyser;if(!a)return {peak:0,rms:0};const f=new Float32Array(a.fftSize);a.getFloatTimeDomainData(f);let peak=0,ss=0;for(const x of f){peak=Math.max(peak,Math.abs(x));ss+=x*x;}return {peak,rms:Math.sqrt(ss/f.length)};});
await page.goto(base);await page.waitForSelector('.hero-cta');assert.equal((await state()).context,'none');await tap('settings');await wait(()=>window.__havoc.audio.music?.track==='garage');await page.waitForTimeout(900);report.garage=await signal();assert(report.garage.rms>.001&&report.garage.peak<.98);await page.screenshot({path:out+'/mixer.png'});for(const [name,value] of [['musicVolume','.45'],['engineVolume','.7'],['effectsVolume','.8']])await page.locator(`input[name=${name}]`).fill(value);await page.getByRole('button',{name:'설정 저장'}).tap();await wait(()=>window.__havoc.audio.preferences.musicVolume===.45);await page.reload();await page.waitForSelector('.hero-cta');assert.equal((await state()).preferences.musicVolume,.45);report.cases.push('unlock, garage sound and settings reload');
await tap('race-menu');await tap('start');await page.waitForSelector('.race-ui',{timeout:60000});await wait(()=>Number(document.querySelector('#speed')?.textContent)>30&&window.__havoc.audio.music?.track==='map-0');await page.waitForTimeout(800);report.race=await signal();assert(report.race.rms>.001&&report.race.peak<.98);assert((await state()).driveGain>0);const cdp=await context.newCDPSession(page);for(const [type,x,expected] of [['touchStart',15,'left'],['touchMove',195,'neutral'],['touchMove',375,'right'],['touchEnd',0,'neutral']]){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{id:1,x,y:400}]:[]});await page.waitForFunction(v=>(document.querySelector('.edge-steer.pressed')?.dataset.control??'neutral')===v,expected);}await page.screenshot({path:out+'/race.png'});await tap('pause');await page.waitForTimeout(1000);report.paused={state:await state(),signal:await signal()};assert.equal(report.paused.state.scene,'paused');assert.equal(report.paused.state.driveGain,0);assert(report.paused.signal.rms<.003);await tap('resume');await wait(()=>window.__havoc.audio.scene==='race'&&window.__havoc.audio.driveGain>0);
await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));await wait(()=>window.__havoc.audio.hidden&&window.__havoc.audio.context==='suspended');await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));await wait(()=>!window.__havoc.audio.hidden);await tap('pause');await tap('resume');await wait(()=>window.__havoc.audio.context==='running'&&window.__havoc.audio.driveGain>0);report.cases.push('touch steering, pause/resume, synthetic background/foreground');
const progress=await page.evaluate(()=>{const h=window.__havoc;h.autopilot(true);for(let i=0;i<360&&h.race.player.lap<3&&!h.race.result;i++)h.step(1);return {lap:h.race.player.lap,result:!!h.race.result};});assert.equal(progress.lap,3);await wait(()=>window.__havoc.audio.music?.track==='final');report.final=await state();assert.equal(report.final.cues.final,1);const result=await page.evaluate(()=>{const h=window.__havoc;for(let i=0;i<360&&!h.race.result;i++)h.step(1);return {laps:h.race.player.laps.length,result:h.race.result};});assert.equal(result.laps,3);assert(result.result);await page.locator('.results-card').waitFor({timeout:90000});await wait(()=>window.__havoc.audio.scene==='result'&&window.__havoc.audio.driveGain===0);report.finished=await state();assert.equal(report.finished.cues.finish,1);await page.screenshot({path:out+'/result.png'});report.cases.push('real 3-lap simulation and finish sound exactly once');
// Start a different actual course through the regular menu, then confirm the map music changes.
await tap('home');await tap('race-menu');await selectCourse(page,10);await tap('start');await page.waitForSelector('.race-ui',{timeout:60000});await wait(()=>window.__havoc.audio.music?.track==='map-10'&&window.__havoc.audio.driveGain>0);report.mapSwitch=await state();assert.equal(report.mapSwitch.region,10);await page.screenshot({path:out+'/magma-map.png'});report.cases.push('Sunset Bay to Magma Rift changes course BGM');
await tap('pause');await tap('quit');await tap('home');await tap('race-menu');await selectCourse(page,1);await page.locator('[data-action=mode][data-mode=combat]').tap();await tap('start');await page.waitForSelector('.race-ui',{timeout:60000});await wait(()=>window.__havoc.audio.music?.track==='map-1');await page.evaluate(()=>{const h=window.__havoc;h.autopilot(true);for(let i=0;i<360&&h.race.player.lap<2&&!h.race.result;i++)h.step(1);});await wait(()=>window.__havoc.audio.music?.track==='combat');report.combatTransition=await state();assert.equal(report.combatTransition.region,1);report.cases.push('Neon District combat retains map theme then transitions to combat theme on lap two');
report.tracks=await page.evaluate(async()=>{const {prepareMusicLoop}=await import('/src/audio-mix.ts');const c=window.__audioAnalyser.context,m=await(await fetch('/assets/music/manifest.json')).json(),out={};for(const t of m.tracks){const b=await c.decodeAudioData(await(await fetch('/assets/music/'+t.file)).arrayBuffer());let peak=0,clipped=0;for(let n=0;n<b.numberOfChannels;n++)for(const x of b.getChannelData(n)){peak=Math.max(peak,Math.abs(x));if(Math.abs(x)>=1)clipped++;}const loop=prepareMusicLoop(b,t.loopStart,t.seconds);out[t.id]={peak,clipped,seam:loop.seam,seconds:t.seconds};}return out;});assert.equal(Object.keys(report.tracks).length,15);for(const t of Object.values(report.tracks)){assert(t.peak<1);assert.equal(t.clipped,0);assert(t.seam<.075);}
report.overload=await page.evaluate(async()=>{const {createMixer,createNoise,setMix,VoicePool,effectCue}=await import('/src/audio-voice.ts');const c=new OfflineAudioContext(2,96000,48000),m=createMixer(c,c.destination);setMix(m,c,{volume:1,music:true,musicVolume:1,engineVolume:1,effectsVolume:1});const pool=new VoicePool(c,m.effects,createNoise(c),12);for(let i=0;i<30;i++)pool.play(1,1,0,v=>effectCue(v,'explosion'));pool.play(5,1,0,v=>effectCue(v,'warning'));const stats=pool.stats(),b=await c.startRendering();let peak=0,clipped=0;for(let n=0;n<2;n++)for(const x of b.getChannelData(n)){peak=Math.max(peak,Math.abs(x));if(Math.abs(x)>=1)clipped++;}return {...stats,peak,clipped};});assert(report.overload.preempted>0&&report.overload.dropped>0&&report.overload.active<=12&&report.overload.peak<.98&&report.overload.peak>.05);assert.equal(report.overload.clipped,0);
// Use the real event router and decoded bank. Pause the simulation so no AI
// or UI event can race the deterministic burst or refill the voice pool.
await tap('pause');
report.drivingVoices=await page.evaluate(async()=>{
  const {sound}=await import('/src/audio.ts');
  const {cuts}=await import('/src/samples.ts');
  const start=AudioBufferSourceNode.prototype.start,plays=[];
  AudioBufferSourceNode.prototype.start=function(...args){
    if(args.length===3)plays.push({cut:Object.keys(cuts).find(k=>cuts[k][0]===args[1]),rate:this.playbackRate.value});
    return start.apply(this,args);
  };
  try{
    const b=window.__havoc.race.player.body;
    const send=(type,racer,value=1,item)=>sound.event({type,racer,value,item,x:b.x,y:b.y},b,0);
    sound.beginRace('combat',1);
    for(let id=1;id<=12;id++)send('boost',id);
    send('item',0,1,'nitro');
    send('boost',0);
    send('collision',1,100);
    send('collision',0,420);
    const stats=sound.debug().voices;
    const preferences=sound.debug().preferences;
    sound.settings({...preferences,effectsVolume:0});
    const muted=sound.debug().voices;
    send('collision',0,420);
    sound.settings(preferences);
    sound.beginRace('combat',1);
    // Fill all 12 slots with low-priority cues, including a sampled boost.
    send('boost',1);
    for(let i=0;i<20;i++)send('shot',1);
    const full=sound.debug().voices;
    send('boost',0);
    sound.siren();
    const warnings=sound.debug().voices;
    return {plays,stats,muted,full,warnings};
  }finally{AudioBufferSourceNode.prototype.start=start;}
});
{
  const {plays,stats,muted,full,warnings}=report.drivingVoices;
  assert.deepEqual(plays.map(p=>p.cut),['nitro','nitro','metal','crash','nitro','nitro']);
  assert(plays[2].rate>plays[3].rate);
  assert.equal(stats.active,4);
  assert.equal(muted.active,0);
  assert.equal(full.active,12);
  assert.equal(warnings.active,12);
  assert.equal(warnings.preempted,full.preempted+2);
  await wait(()=>window.__havoc.audio.voices.active===0);
  report.cases.push('single nitro item onset, driver priority, metal and crash cuts, muted and released voices');
}
await browser.close();browser=await chromium.launch(options);const fault=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});await fault.route('**/assets/music/**',r=>r.fulfill({status:503,body:'test music outage'}));const p=await fault.newPage();p.on('pageerror',e=>report.errors.push(e.message));await p.goto(base);await p.waitForSelector('.hero-cta');await p.locator('[data-action=race-menu]').first().tap();await p.locator('[data-action=start]').first().tap();await p.waitForSelector('.race-ui',{timeout:60000});await p.waitForFunction(()=>window.__havoc.audio.music?.failed==='map-0'&&window.__havoc.audio.driveGain>0&&Number(document.querySelector('#speed')?.textContent)>30,null,{timeout:60000});report.failure=await p.evaluate(()=>window.__havoc.audio);await p.screenshot({path:out+'/asset-failure-landscape.png'});report.cases.push('landscape HTTP503 failure remains playable');assert.deepEqual(report.errors,[]);report.passed=true;console.log(JSON.stringify(report,null,2));
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
