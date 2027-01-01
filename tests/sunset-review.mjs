import {selectCourse} from './race-course.mjs';
import { chromium } from 'playwright';
import { build } from 'vite';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const phase=process.argv[2]||'after',production=phase==='production';
assert(['before','after','duel','mobile','friends','tour','goals','production','live'].includes(phase));
const output='artifacts/improvements/sunset-bay/'+phase;
const root=production?'dist':'test-results/sunset-review-'+phase;
const base='http://127.0.0.1:5198/road-havoc/';
await mkdir(output,{recursive:true});
if(!production)await build({define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},build:{outDir:root}});
const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
const context=await browser.newContext({viewport:{width:1100,height:700},hasTouch:true,serviceWorkers:'block'});
const page=await context.newPage();
if(production)await page.addInitScript(()=>{
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=async function(data){
    const audio=await decode.call(this,data);window.audioCheck=[audio.duration,this.state];return audio;
  };
});
const report={phase,base,browser:browser.version(),loaded:[],errors:[]};
page.setDefaultTimeout(12000);
page.on('pageerror',error=>report.errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')report.errors.push(message.text())});
await context.route('**/*',async route=>{
  const url=route.request().url();
  if(phase==='friends'&&new URL(url).hostname==='0.peerjs.com')return route.fulfill({body:'review-guest',headers:{'Access-Control-Allow-Origin':'*'}});
  if(!url.startsWith(base))return route.abort();
  const name=url.slice(base.length).split('?')[0]||'index.html';
  try{await route.fulfill({path:root+'/'+name});if(!report.loaded.includes(name))report.loaded.push(name);}
  catch{report.errors.push(name);await route.abort();}
});
const shot=name=>page.screenshot({path:output+'/'+name+'.jpg',quality:86});
const click=action=>page.locator('[data-action="'+action+'"]').first().click();
const ready=()=>page.waitForSelector('.race-ui');
const profile=()=>page.evaluate(()=>window.__havoc.profile);
async function home(){
  await page.reload();await page.waitForSelector('.hero-cta');
}
async function playLesson(){
  await click('continue');await ready();await shot('lesson');
  await page.waitForFunction(()=>window.__havoc.race.time>=.36);
  await page.keyboard.down('d');await page.keyboard.down('Space');
  await page.waitForFunction(()=>document.querySelector('#guide').textContent.includes('파란 부스터 준비'));
  await shot('release');
  await page.keyboard.up('Space');await page.keyboard.up('d');
  await page.waitForFunction(()=>window.__havoc.race.player.body.miniBoost>0);
  report.practice=await page.evaluate(()=>({keys:window.keyLog,boost:window.__havoc.race.player.body.miniBoost}));
  await page.waitForFunction(()=>!window.__havoc.race.practice);
  report.startClicks=1;
  const fresh=await profile();assert.equal(fresh.races,0);assert.equal(fresh.credits,2500);assert(fresh.harbor.intro);
  await harbor();
  await page.evaluate(async()=>{const game=window.__havoc;game.profile.harbor.intro=false;await game.save()});
  await home();await click('continue');await click('skip');
  await page.waitForFunction(()=>!window.__havoc.race.practice);
  assert.deepEqual(await profile(),fresh);report.skipClicks=2;
  await page.evaluate(()=>window.__havoc.race.countdown=0);
  await page.keyboard.down('a');
  await page.waitForFunction(()=>window.__havoc.race.player.input.steer===-1);
  await page.evaluate(()=>{
    addEventListener('blur',event=>window.focusLost=event.isTrusted,{once:true});
    document.body.appendChild(document.createElement('iframe')).contentWindow.focus();
  });
  await page.keyboard.up('a');
  await page.waitForSelector('.pause-dialog');
  const location=()=>page.evaluate(()=>{const race=window.__havoc.race;return [race.time,race.player.body.x,race.player.body.y]});
  const paused=await location();
  assert(await page.evaluate(()=>window.focusLost));
  await page.evaluate(()=>document.querySelector('iframe').remove());
  assert.deepEqual(await location(),paused);await click('resume');
  await page.waitForFunction(()=>window.__havoc.race.player.input.steer===0);
  report.pause={paused,resumed:await location()};
  await page.evaluate(()=>{
    const game=window.__havoc,race=game.race;
    game.autopilot();
    while(!race.result&&race.time<200){race.update();race.events.length=0;}
  });
  await page.waitForSelector('.results-card');
  await shot('finish');report.firstFinish=await page.evaluate(()=>window.__havoc.race.result);
  assert.equal((await profile()).races,1);
}
async function harbor(){
  await page.evaluate(()=>{
    const game=window.__havoc,race=game.race,scene=game.scene;
    race.paused=true;game.goto(.432);race.countdown=0;race.time=16;
    scene.cameraAngle=-race.player.body.heading-Math.PI/2+.38;
    scene.updateCamera(0,1,true);scene.drawCar(race.player,0,1);scene.drawTrackObjects();scene.onFrame(race,60);scene.renderer.render(scene.world,scene.camera);
  });
  await shot('harbor');
}
async function quick(mode,region='0'){
  await click('race-menu');
  assert.equal(await page.locator('.race-course article').count(),11);
  await selectCourse(page,region);
  await page.locator('[data-mode="'+mode+'"]').click();
  await click('start');await ready();
}
async function duel(){
  report.duels=[];
  for(const [mode,dodge] of [['boss',false],['boss',true],['combat',true]]){
    await home();await quick(mode);
    await page.waitForFunction(()=>window.__havoc.scene.views.every(view=>view.body.getObjectByName('painted-car').material.map.image?.width));
    await page.evaluate(()=>{
      const game=window.__havoc,race=game.race;
      race.paused=true;race.countdown=0;race.time=10;
      for(const driver of race.racers){
        const point=race.track.at(race.track.length*.025-driver.id*145);
        Object.assign(driver,{s:point.s,previousS:point.s,progress:point.s,hint:-1,gate:1});
        Object.assign(driver.body,{x:point.x,px:point.x,y:point.y,py:point.y,heading:point.heading,previousHeading:point.heading,forwardSpeed:370,vx:Math.cos(point.heading)*370,vy:Math.sin(point.heading)*370,invincible:0});
      }
      window.stepDuel=(count,dodge)=>{
        race.paused=false;
        for(let tick=0;tick<count;tick++){
          race.player.input.throttle=1;
          race.player.input.steer=dodge?(race.time<11.12?1:race.time<11.45?-1:0):0;
          race.update();
        }
        race.paused=true;
        const scene=game.scene;
        scene.cameraAngle=-race.player.body.heading-Math.PI/2+.38;
        scene.updateCamera(0,1,true);for(const driver of race.racers)scene.drawCar(driver,0,1);
        scene.drawTrackObjects();scene.onFrame(race,60);scene.renderer.render(scene.world,scene.camera);
        const charge=race.sunset.charge;
        return {phase:charge?.phase,lane:charge?.lane,hp:race.player.body.hp,remaining:charge?.remaining};
      };
    });
    const warning=await page.evaluate(()=>window.stepDuel(94,false));
    assert.equal(warning.phase,'warning');
    if(dodge)await shot(mode+'-warning');
    const rush=await page.evaluate(dodge=>window.stepDuel(54,dodge),dodge);
    assert.equal(rush.phase,'rush');assert.equal(rush.lane,warning.lane);
    const result=await page.evaluate(dodge=>window.stepDuel(94,dodge),dodge);
    report.duels.push({mode,dodge,warning,rush,result});
    await shot(mode+(dodge?'-evade':'-hit'));
    assert.equal(result.phase,dodge?'recovery':'hit');
    assert(dodge?result.hp===warning.hp:result.hp<warning.hp);
    if(mode==='combat'){
      const counter=await page.evaluate(()=>{
        const game=window.__havoc;game.setItem('shock');game.race.player.input.item=true;window.stepDuel(2,false);
        return game.race.sunset.achieved;
      });
      assert(counter);await shot('counter');
    }
  }
}
async function mobile(){
  await page.setViewportSize({width:390,height:844});await shot('portrait');
  await click('settings');assert.equal(await page.locator('[name=itemButton]').count(),0);
  await page.locator('#settings-form button[type=submit]').click();await page.waitForSelector('.modal',{state:'detached'});
  await home();assert((await profile()).settings.itemButton);
  await page.setViewportSize({width:844,height:390});await quick('combat');
  const cdp=await context.newCDPSession(page);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  report.mobile=[];
  for(const [width,height] of [[844,390],[1280,800]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{
      const game=window.__havoc,race=game.race;
      race.countdown=0;game.setItem('shield');window.uses=0;
      const scene=game.scene,previous=window.originalEvent??=scene.onEvent;
      scene.onEvent=event=>{if(event.type==='item'&&event.racer===0)window.uses++;previous(event)};
    });
    const steer={x:32,y:height*.52,id:1};
    const item=await page.locator('[data-control=item]').boundingBox();
    const press={x:item.x+item.width/2,y:item.y+item.height/2,id:2};
    await touch('touchStart',[steer]);await touch('touchStart',[steer,press]);
    await page.waitForFunction(()=>window.uses===1&&window.__havoc.race.player.input.steer===-1);
    await shot('steer-item-'+width);
    const guide=await page.locator('#guide').boundingBox();
    assert(guide.x+guide.width<item.x&&item.width>=44);
    await touch('touchEnd',[]);
    await page.waitForFunction(()=>window.__havoc.race.player.input.steer===0);
    await page.evaluate(()=>window.__havoc.setItem('repair'));
    const boost=page.locator('[data-control=boost]');await boost.tap();await boost.tap();
    const state=await page.evaluate(()=>[window.uses,window.__havoc.race.player.item]);
    assert.deepEqual(state,[1,'repair']);
    report.mobile.push({width,height,item,guide,state});
  }
}
async function checkpoint(win=true){
  await ready();
  await page.evaluate(win=>{
    const game=window.__havoc,race=game.race,player=race.player;
    race.time=120;race.countdown=0;player.laps=[39,41];player.lastLap=80;
    player.lap=3;player.gate=race.track.gates*3;player.progress=race.track.length*3;
    if(!win)race.racers[1].finished=119;
    race.progress(player,player.s,0,290);race.update();
    game.scene.resultDelay=1.7;
  },win);
  await page.waitForSelector('.results-card');
  const total=await page.evaluate(()=>window.__havoc.race.result.total);
  await page.evaluate(()=>window.__havoc.scene.onFinish(window.__havoc.race));
  return total;
}
async function tour(){
  report.prizes=[];
  const clean=await profile();
  await page.evaluate(async()=>{const game=window.__havoc;game.profile.credits=7400;await game.save()});
  await home();await click('garage');await page.locator('[data-action=view-car][data-car=bulldog]').click();
  await click('buy-car');await page.locator('[data-action=tuning][data-car=bulldog]').click();
  await page.locator('[data-action=upgrade][data-part=engine]').click();
  await page.waitForFunction(()=>window.__havoc.profile.credits===400);
  await home();const purchased=await profile();
  assert.equal(purchased.selected,'bulldog');assert.equal(purchased.upgrades.bulldog.engine,1);
  report.purchase={credits:purchased.credits,selected:purchased.selected,engine:purchased.upgrades.bulldog.engine};
  for(const owned of [false,true]){
    await page.evaluate(async({owned,clean})=>{
      const game=window.__havoc;
      Object.assign(game.profile,clean,{credits:7400,races:4,selected:'volt',owned:owned?['viper','volt','bulldog']:['viper','volt'],
        upgrades:{volt:{engine:4},bulldog:{turbo:3}},paints:{volt:'#ffffff'},selectedRegion:4});
      game.profile.settings.controls='drag';delete game.profile.settings.itemButton;delete game.profile.harbor;
      game.profile.tour[0].best=38;game.profile.tour[0].events=[5,7,1];game.profile.best=38;
      await game.save();
    },{owned,clean});
    await home();
    const old=await profile();
    assert.equal(old.harbor.best,0);assert.equal(old.settings.controls,'drag');assert.equal(old.upgrades.volt.engine,4);
    assert.equal(old.selectedRegion,4);assert.equal(old.selected,'volt');assert.equal(old.tour[0].best,38);assert.equal(old.credits,7400);
    assert.match(await page.locator('.hero-cta').textContent(),/JACK IRON/);
    const hint=await page.locator('.hero-description').textContent();
    assert.equal(hint.includes('보유'),owned);await shot(owned?'owned':'unowned');
    await click('continue');
    if(!owned){
      const amount=await checkpoint(false);
      assert.equal((await profile()).credits,old.credits+amount);assert(!(await profile()).bossWon);
      await shot('loss');await click('restart');
    }
    const start=(await profile()).credits,amount=await checkpoint(),saved=await profile();
    assert.equal(saved.credits,start+amount+1500);assert(saved.tour[0].boss);
    assert.equal(saved.owned.filter(id=>id==='bulldog').length,1);
    assert.equal(saved.upgrades.bulldog.turbo,owned?3:0);
    assert.deepEqual(saved.cosmetics.bulldog,['armor','bumper']);
    await shot(owned?'first-owned':'first-unowned');
    await click('restart');const repeat=await checkpoint(),balance=saved.credits+repeat;
    await home();assert.equal((await profile()).credits,balance);
    report.prizes.push({owned,hint,start,amount,afterFirst:saved.credits,repeat,balance});
    await click('continue');await shot('trial');await page.locator('[data-action=close-modal]').last().click();
    const canceled=await profile();assert.equal(canceled.selected,'volt');assert.deepEqual(canceled.upgrades,saved.upgrades);
    await click('continue');await click('trial');await ready();
    assert.deepEqual(await page.evaluate(()=>[window.__havoc.race.player.body.spec.id,window.__havoc.race.track.region]),['bulldog',1]);
    await page.keyboard.press('Escape');await click('quit');await click('home');
    assert.equal((await profile()).selected,'volt');
  }
  await click('garage');await page.locator('[data-action=view-car][data-car=bulldog]').click();
  assert.match(await page.locator('.car-details').textContent(),/6,500 CR · JACK IRON/);await shot('garage');
  await page.locator('[data-action=tuning][data-car=bulldog]').click();
  const balance=(await profile()).credits;await page.locator('[data-color="#292c35"]').click();
  await page.waitForFunction(()=>window.__havoc.profile.paints.bulldog==='#292c35');
  assert.equal((await profile()).credits,balance);
  await page.evaluate(async()=>{
    const game=window.__havoc;
    for(const entry of game.profile.tour.slice(0,4))entry.boss=true;
    game.profile.tour[4].events=[3,0,1];game.profile.selectedRegion=0;
    await game.save();
  });
  await home();await shot('returning');await click('continue');await ready();
  assert.deepEqual(await page.evaluate(()=>[window.__havoc.race.track.region,window.__havoc.race.mode]),[4,'combat']);
  await home();
  await page.evaluate(async()=>{const game=window.__havoc;for(const entry of game.profile.tour)entry.boss=true;await game.save()});
  await home();assert.match(await page.locator('.hero-description').textContent(),/월드 챔피언/);
}
async function friends(){
  const peers=new Map();
  report.signaling=[];
  await context.routeWebSocket('**/*',socket=>{
    const src=new URL(socket.url()).searchParams.get('id');peers.set(src,socket);
    socket.onMessage(raw=>{
      const message=JSON.parse(raw);if(!message.dst)return;
      report.signaling.push(message.type);peers.get(message.dst)?.send(JSON.stringify({...message,src}));
    });
    socket.send(JSON.stringify({type:'OPEN'}));
  });
  const guest=await context.newPage();guest.setDefaultTimeout(10000);
  await guest.goto(base);await guest.setViewportSize({width:844,height:390});
  await page.evaluate(()=>window.__havoc.profile.upgrades.viper.engine=9);
  await click('online-menu');await click('online-host');
  await page.waitForFunction(()=>window.__havoc.room?.status==='lobby');
  const code=await page.locator('.room-code strong').textContent();
  assert.match(code,/^[A-HJ-NP-Z2-9]{8}$/);
  await page.locator('#online-region').selectOption('1');await shot('room');
  await guest.locator('[data-action=online-menu]').click();
  await guest.locator('#online-car').selectOption('volt');
  const input=guest.locator('#online-code'),join=guest.locator('[data-action=online-join]');
  await input.fill('000');await join.click();await guest.waitForSelector('.toast');
  await input.fill(code.toLowerCase());await join.click();
  await page.waitForFunction(()=>window.__havoc.room?.links.size===1);
  report.transport='WebRTC with in-memory signaling';
  if(!await guest.locator('[data-action=online-ready]').isVisible()&&!await guest.waitForSelector('[data-action=online-ready]',{timeout:3500}).catch(()=>false)){
    report.transport='Test BroadcastChannel after no ICE connection; NOT live WebRTC';
    for(const client of [page,guest])await client.evaluate(()=>{
      const room=window.__havoc.room,connection=[...room.links.values()][0].connection;
      const pipe=new BroadcastChannel('sunset-review-'+room.code);
      pipe.onmessage=event=>connection.emit('data',event.data);
      connection.send=message=>pipe.postMessage(message);
      connection.dataChannel??={bufferedAmount:0};
      Object.defineProperty(connection,'open',{value:true});
      connection.emit('open');
    });
  }
  await guest.waitForSelector('[data-action=online-ready]');
  await guest.screenshot({path:output+'/guest.jpg'});
  await guest.locator('[data-action=online-ready]').click();
  await click('online-start');
  await guest.waitForFunction(()=>window.__havoc.room?.status==='racing');
  await guest.keyboard.down('a');
  await page.waitForFunction(()=>window.__havoc.race?.racers[1].input.steer===-1);
  await guest.keyboard.up('a');
  await page.waitForFunction(()=>window.__havoc.race.time>.2);
  const nitro=guest.locator('[data-control=boost]');
  await nitro.tap();
  await page.waitForFunction(()=>window.__havoc.race.racers[1].input.boost&&window.__havoc.race.racers[1].body.boosting);
  await guest.waitForSelector('.boost-button.active');
  await nitro.tap();
  await page.waitForFunction(()=>!window.__havoc.race.racers[1].input.boost&&!window.__havoc.race.racers[1].body.boosting);
  await guest.waitForSelector('.boost-button[aria-pressed=false]');
  await page.evaluate(()=>Object.assign(window.__havoc.race.racers[1],{item:'shield',itemCooldown:0}));
  await guest.waitForSelector('.item-button.loaded');
  await guest.locator('[data-control=item]').tap();
  await page.waitForFunction(()=>window.__havoc.race.racers[1].body.shieldTime>0);
  report.guestControls=['nitro on','nitro off','shield used'];
  report.drivers=await page.evaluate(()=>window.__havoc.race.racers.slice(0,2).map(driver=>[driver.body.spec.id,driver.body.upgrades.engine]));
  assert.deepEqual(report.drivers,[['viper',0],['volt',0]]);
  assert.equal(await guest.evaluate(()=>window.__havoc.race.track.region),1);
  await shot('friends-race');
  await page.evaluate(()=>{
    const game=window.__havoc;
    for(const driver of game.race.racers.slice(0,2))driver.finished=game.race.time;
  });
  await guest.waitForSelector('.online-results');
  await page.waitForSelector('.online-results');
  assert.equal((await profile()).credits,2500);assert.equal((await profile()).races,0);
}
async function goals(){
  await quick('classic');
  for(const mode of ['classic','combat','time']){
    assert.equal(await page.evaluate(()=>window.__havoc.race.mode),mode);
    await checkpoint();
    assert.match(await page.locator('.goal-result').textContent(),/미달성/);
    await click('continue');await ready();
  }
  assert.equal(await page.evaluate(()=>window.__havoc.race.mode),'boss');
  report.failedGoals=(await profile()).tour[0].events;
  await home();await quick('classic');
  await page.evaluate(()=>{
    const game=window.__havoc,race=game.race;
    race.countdown=0;race.time=12;game.goto(.47);
    const driver=race.player,other=race.racers[1],body=other.body,point=race.track.at(driver.s+30);
    driver.body.invincible=0;
    Object.assign(other,{s:point.s,previousS:point.s,progress:point.s,gate:driver.gate,hint:-1});
    Object.assign(body,{x:point.x-Math.sin(point.heading)*75,y:point.y+Math.cos(point.heading)*75,heading:point.heading,invincible:0});
    game.step(.3);
  });
  await page.waitForSelector('#guide.ready');await shot('pass');
  await checkpoint();assert((await profile()).harbor.classic);
  await home();await quick('time');
  async function sector(reset,slow){
    return page.evaluate(({reset,slow})=>{
      const game=window.__havoc,race=game.race;
      race.countdown=0;race.time=10;game.goto(.42);game.autopilot();
      if(slow){race.player.body.vx*=.375;race.player.body.vy*=.375;}
      while(!race.sunset.entered&&race.time<12)race.update();
      if(reset)race.reset(race.player);
      while(race.sunset.entered&&race.time<16)race.update();
      return race.sunset.best;
    },{reset,slow});
  }
  assert.equal(await sector(true,false),0);
  await page.waitForFunction(()=>document.querySelector('#guide').textContent.includes('구간 무효'));await shot('invalid');
  await page.keyboard.press('Escape');await click('restart');await ready();
  const first=await sector(false,true);assert(first>0);await checkpoint();
  await shot('baseline');assert.equal((await profile()).harbor.best,first);
  await click('restart');await ready();
  const second=await sector(false,false);assert(second>0&&second<first);
  await checkpoint();await shot('improved');
  await home();assert.equal((await profile()).harbor.best,second);
  report.harbor={first,second};
}
async function live(){
  await page.setViewportSize({width:720,height:405});
  await page.evaluate(()=>window.__havoc.profile.settings.quality='low');
  await quick('boss');
  const start=Date.now();
  await page.waitForFunction(()=>window.__havoc.race.time>.3);
  await page.keyboard.down('Shift');await page.waitForSelector('.speed-lines.boosting');
  await page.keyboard.up('Shift');
  await page.evaluate(()=>window.__havoc.autopilot());
  await page.waitForFunction(()=>window.__havoc.race.time>5,null,{timeout:30000});
  await shot('lap-1');
  await page.waitForFunction(()=>window.__havoc.race.player.lap===2,null,{timeout:200000});
  await shot('lap-2');
  await page.waitForFunction(()=>window.__havoc.race.player.lap===3,null,{timeout:200000});
  await shot('lap-3');
  await page.waitForSelector('.results-card',{timeout:200000});
  report.live=await page.evaluate(()=>({keys:window.keyLog,laps:window.__havoc.race.player.laps,
    result:window.__havoc.race.result,frames:window.__havoc.scene.frameCount,credits:window.__havoc.profile.credits}));
  report.wallSeconds=(Date.now()-start)/1000;
  assert.equal(report.live.laps.length,3);assert.equal(report.live.credits,2500+report.live.result.total);
  await shot('finish');
  const reward=await page.locator('.reward').boundingBox(),actions=await page.locator('.result-actions').boundingBox();
  assert(reward.y+reward.height<=actions.y&&actions.y+actions.height<=405);
}
async function verifyBuild(){
  const html=await readFile('dist/index.html','utf8');
  assert(html.includes(new URL(report.build).pathname.split('/').at(-1)));
  const worker=await readFile('dist/sw.js','utf8');
  const files=JSON.parse(worker.match(/const FILES=(\[.*?\]);/)[1]);
  report.cacheFiles=files.length;
  for(const path of files){
    assert(path.startsWith('./'));
    assert((await readFile('dist/'+path)).length);
  }
  assert.equal(await page.evaluate(()=>typeof window.__havoc),'undefined');
  await quick('classic');
  await page.waitForFunction(()=>window.audioCheck&&Number(document.querySelector('#speed').textContent)>20);
  await page.keyboard.down('Shift');await page.keyboard.down('d');
  await page.waitForSelector('.speed-lines.boosting');
  await shot('drive');
  report.production=await page.evaluate(()=>({
    sound:window.audioCheck,keys:window.keyLog,speed:document.querySelector('#speed').textContent,
    webgl:!!document.querySelector('#game canvas').getContext('webgl2')
  }));
  assert(report.production.webgl&&report.production.sound[0]>0&&report.production.sound[1]==='running');
  for(const asset of ['garage.webp','cars/viper.png','environment.png','environment-details.webp','night-drive.wav'])assert(report.loaded.includes('assets/'+asset));
  await page.keyboard.up('d');await page.keyboard.up('Shift');
  await page.keyboard.press('Escape');await click('resume');
  await home();await quick('time','9');
  assert.match(await page.locator('#section-name').textContent(),/CHAMPION/);
  await shot('quick-final');
  assert(report.loaded.every(path=>files.includes('./'+path)));
}
try{
  await page.goto(base);
  await page.waitForSelector('.hero-cta');
  await page.evaluate(()=>document.fonts.ready);
  if(['before','after','production'].includes(phase))await shot('home');
  report.build=await page.evaluate(()=>document.querySelector('script[type=module]').src);
  await page.evaluate(()=>{window.keyLog=[];addEventListener('keydown',event=>window.keyLog.push([event.code,event.isTrusted]))});
  if(phase==='before'){
    await click('race-menu');await click('start');await ready();report.startClicks=2;
    await page.waitForFunction(()=>window.__havoc.race.time>.3);
    await page.keyboard.down('d');await page.keyboard.down('Shift');
    await page.waitForFunction(()=>window.__havoc.race.player.input.steer===1&&window.__havoc.race.player.body.boosting);
    report.input=await page.evaluate(()=>[window.keyLog,window.__havoc.race.player.input]);
    await page.keyboard.up('d');await page.keyboard.up('Shift');await shot('drive');await harbor();
  }
  if(phase==='after')await playLesson();
  if(production)await verifyBuild();
  if(phase==='live')await live();
  if(phase==='goals')await goals();
  if(phase==='friends')await friends();
  if(phase==='tour')await tour();
  if(phase==='mobile')await mobile();
  if(phase==='duel')await duel();
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}finally{
  await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));await browser.close();
}
