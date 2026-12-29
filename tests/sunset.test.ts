import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyUpgrades } from '../src/data.ts';
import { Race } from '../src/race.ts';
import { harborEntry, harborExit } from '../src/sunset.ts';
import { awardRace, bossUnlocked, defaults, nextTour, validateProfile } from '../src/storage.ts';

test('Goal prompts expire on race time even with changing text, idle frames and resume',()=>{
  const state=new Race('viper',emptyUpgrades(),'time',1,1).sunset!;
  assert.equal(state.prompt('start',.1,'intro'),'intro');
  assert.equal(state.prompt('start',2.21,'intro'),'');
  for(let frame=0;frame<360;frame++){
    const time=frame/120;
    assert.equal(state.prompt('sector',10+time,String(time)),time<2.2?String(time):'');
  }
  assert.equal(state.prompt('result',13,'best'),'best');
  assert.equal(state.prompt('result',16,'best'),'');
  assert.equal(state.prompt('start',20,'intro'),'');
  assert.equal(state.prompt('sector',32,'next lap'),'next lap');
  assert.equal(state.prompt('achieved',33,'done'),'done');
  assert.equal(state.prompt('achieved',40,'done'),'');
});

test('Lesson uses a real blue drift, not a timed award or a race result',()=>{
  const race=Race.lesson(),driver=race.player;
  race.countdown=0;driver.input.throttle=1;
  for(let tick=0;tick<131;tick++){
    driver.input.drift=tick>=64;driver.input.steer=Number(driver.input.drift);race.update();
  }
  assert(driver.body.driftCharge>.4&&driver.body.driftCharge<1.25);
  driver.input.drift=false;race.update();assert.equal(driver.body.miniBoost,.45);
  driver.finished=1;race.update();assert.equal(race.result,null);assert.deepEqual(race.ghostFrames,[]);
});

test('Only a close on-road pass counts, not destruction, recovery or a change before the exit',()=>{
  const race=new Race('viper',emptyUpgrades(),'classic',12,2),[driver,rival]=race.racers;
  const state=race.sunset!;
  driver.body.invincible=rival.body.invincible=0;driver.body.forwardSpeed=340;
  const pass=(distance:number)=>{
    driver.s=driver.progress=distance;rival.progress=distance+5;
    state.passes(race);driver.progress+=10;state.passes(race);
  };
  pass(harborExit-100);assert(!state.achieved);
  rival.destroyed=1;pass(harborExit+30);assert(!state.achieved);
  rival.destroyed=0;rival.progress=driver.progress+5;state.passes(race);
  race.reset(rival,false);state.passes(race);assert(!state.achieved);
  rival.body.invincible=0;rival.body.x=driver.body.x;rival.body.y=driver.body.y+60;
  pass(harborExit+60);assert(state.achieved);
});

test('Harbor clock discards reset, detour, backwards and discontinuous runs; best survives reload',()=>{
  const race=new Race('viper',emptyUpgrades(),'time'),driver=race.player,state=race.sunset!;
  function sample(position:number,invalid=false){
    const previous=driver.s;driver.s=position;race.time+=.2;state.sector(race,previous,invalid);
  }
  for(const kind of ['reset','detour','reverse','jump','clean']){
    driver.s=harborEntry-10;sample(harborEntry+5);assert(state.entered);
    if(kind==='reset')race.reset(driver);
    if(kind==='detour')sample(harborEntry+10,true);
    if(kind==='reverse')sample(harborEntry+2);
    if(kind==='jump')sample(harborExit);
    for(let position=harborEntry+65;position<harborExit+60;position+=60)sample(position);
    assert.equal(state.best>0,kind==='clean');
  }
  race.finish();const user=defaults();awardRace(user,0,race.result!);
  const loaded=validateProfile(user);assert.equal(loaded.harbor.best,state.best);
  for(const sector of [3,1.3,0])awardRace(loaded,0,{...race.result!,sector});
  assert.equal(loaded.harbor.best,1.3);
});

test('All optional goals can fail without locking Jack; legacy, trial and final destinations follow tour progress',()=>{
  const user=defaults();assert(nextTour(user).intro);
  for(const mode of ['classic','combat','time'] as const){
    assert.equal(nextTour(user).mode,mode);
    const race=new Race('viper',emptyUpgrades(),mode);race.finish();awardRace(user,0,race.result!);
  }
  assert(bossUnlocked(user,0));assert.equal(nextTour(user).mode,'boss');
  assert.equal(nextTour(validateProfile({races:5})).mode,'boss');
  const boss=new Race('viper',emptyUpgrades(),'boss');boss.finish();awardRace(user,0,boss.result!);
  assert(nextTour(user).trial);user.selectedRegion=9;assert.equal(nextTour(user).region,1);
  user.tour.forEach(entry=>entry.boss=true);assert(nextTour(user).complete);
  user.harbor.classic=true;assert.equal(nextTour(user).mode,'combat');
});

test('Both escape lanes occupied prevent a charge, also at the end of the warning',()=>{
  const race=new Race('viper',emptyUpgrades(),'combat',1,4);
  const [,attacker,,right]=race.racers;
  for(const [index,driver] of race.racers.entries()){
    const point=race.track.at(index===1?650:800),offset=[0,0,-85,85][index];
    driver.progress=driver.s=point.s;driver.body.forwardSpeed=320;
    driver.body.x=point.x-Math.sin(point.heading)*offset;driver.body.y=point.y+Math.cos(point.heading)*offset;
  }
  const state=race.sunset!;race.time=5;state.attack(race,0);assert.equal(state.charge,undefined);
  right.progress+=550;state.attack(race,0);assert(state.charge);
  right.progress-=550;state.attack(race,1.2);assert.equal(state.charge,undefined);
  assert.equal(attacker.body.ramTime,0);
});

test('A pause freezes the warning; only the marked combat opponent can be countered after a dodge',()=>{
  const race=new Race('viper',emptyUpgrades(),'combat',2,3);
  const [driver,target,other]=race.racers;
  race.countdown=0;race.time=10;
  for(const car of race.racers){
    const point=race.track.at(race.track.length*.025-car.id*145);
    Object.assign(car,{s:point.s,previousS:point.s,progress:point.s,gate:1});
    Object.assign(car.body,{x:point.x,y:point.y,heading:point.heading,forwardSpeed:370,vx:Math.cos(point.heading)*370,vy:Math.sin(point.heading)*370,invincible:0});
  }
  driver.input.throttle=1;race.update();
  const state=race.sunset!,charge=state.charge!;
  race.paused=true;race.update(2);assert.equal(charge.remaining,1.2);race.paused=false;
  for(let tick=1;tick<=240;tick++){
    driver.input.steer=tick>93&&tick<134?1:tick>134&&tick<174?-1:0;
    race.update();assert.equal(charge.lane,0);
  }
  assert.equal(charge.phase,'recovery');assert.equal(charge.remaining,1.5);
  race.hit(driver,other,10);assert(!state.achieved);race.hit(driver,target,10);assert(state.achieved);
  for(let tick=0;tick<180;tick++)race.update();
  assert.equal(state.charge,undefined);
});
