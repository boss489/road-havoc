import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, emptyUpgrades } from '../src/data.ts';
import { CIRCUITS, MAGMA_RIFT, validRegion } from '../src/circuits.ts';
import { Race } from '../src/race.ts';
import { ROCK_RADIUS, ROCK_SCAR, ROCK_WARNING } from '../src/rockfall.ts';
import { bossPrize, bossUnlocked, defaults, nextTour, regionUnlocked, tourPoints, validateProfile } from '../src/storage.ts';
import { NET_VERSION, applySnapshot, networkRace, snapshot, validSnapshot } from '../src/net-state.ts';

const trial=(seed=17)=>new Race('viper',emptyUpgrades(),'time',seed,1,MAGMA_RIFT);

test('Magma bonus is independent of 10 existing layouts, rewards and championship',()=>{
  const p=defaults();
  assert.equal(MAGMA_RIFT,10);
  assert(validRegion(10)&&!validRegion(11)&&!validRegion(10.5));
  assert(regionUnlocked(p,10)&&!regionUnlocked(p,1));
  const initial=nextTour(p);
  Object.assign(p.tour[10],{best:45,events:[1,1,1]});
  assert.deepEqual(nextTour(p),initial);
  assert.equal(tourPoints(p),0);
  assert(!bossUnlocked(p,10)&&!bossPrize(p,10));
  p.tour=p.tour.slice(0,10);
  p.tour.forEach((e,i)=>Object.assign(e,{best:40+i,events:[1,1,1],boss:true}));
  p.bossWon=true;p.owned.push('bulldog');p.credits=35450;p.upgrades.viper.engine=4;
  const migrated=validateProfile(p);
  assert.deepEqual(migrated.tour.slice(0,10),p.tour);
  assert.equal(migrated.tour[10].best,0);
  assert.deepEqual(migrated.owned,p.owned);
  assert.equal(migrated.credits,p.credits);
  assert.equal(migrated.upgrades.viper.engine,4);
  assert(nextTour(migrated).complete);
  assert.equal(tourPoints(migrated),1050);
  assert(!bossPrize(migrated,0)&&!bossPrize(migrated,9));
  for(let i=0;i<10;i++){
    assert.equal(CIRCUITS[i].layoutVersion,i===0?1:i<=7?4:3);
    assert.equal(new Race('viper',emptyUpgrades(),'time',1,1,i).rockfall,undefined);
  }
});

test('Fixed rock sites leave a drivable lane and clear gates, grid and shortcut',()=>{
  const r=trial(),t=r.track,sites=r.rockfall!.sites;
  assert.equal(sites.length,5);
  for(const [i,p] of sites.entries()){
    const segment=t.length/t.gates;
    assert(Math.abs(p.s-Math.round(p.s/segment)*segment)>500);
    assert(p.s<t.shortcutStart-700||p.s>t.shortcutEnd+700);
    assert(p.s-(sites[i-1]?.s??0)>1500&&t.length-p.s>1500);
    for(let d=-ROCK_RADIUS;d<=ROCK_RADIUS;d+=4){
      const a=t.at(p.s+d),safe=-Math.sign(p.lane)*(a.width/2-34);
      const distance=Math.hypot(a.x-Math.sin(a.heading)*safe-p.x,a.y+Math.cos(a.heading)*safe-p.y);
      assert(distance>ROCK_RADIUS+34);
    }
  }
});

test('Warning starts exactly 300 ticks early, stays at one world point, freezes on pause',()=>{
  const r=trial(),rocks=r.rockfall!,p=rocks.sites[0],fixed=[p.x,p.y];
  r.player.input.throttle=1;
  while(rocks.tick<269)r.update();
  assert(!rocks.ahead(r.player.s));r.update();
  assert.equal(p.remaining,ROCK_WARNING);assert.equal(rocks.ahead(r.player.s),p);
  r.paused=true;for(let i=0;i<100;i++)r.update();
  assert.equal(rocks.tick,270);assert.equal(p.remaining,300);r.paused=false;
  while(rocks.tick<569)r.update();
  assert.deepEqual([p.x,p.y],fixed);assert.equal(r.player.body.hp,115);
  r.update();assert.equal(p.remaining,0);assert.equal(r.player.body.hp,89);
  assert.equal(r.events.filter(e=>e.type==='rock'&&e.x===p.x&&e.y===p.y).length,1);
  assert.equal(trial().rockfall!.sites[0].remaining,570);
});

function atImpact(distance:number){
  const r=trial(),p=r.rockfall!.sites[0];
  Object.assign(r.player.body,{x:p.x+distance,y:p.y,vx:300,vy:0,forwardSpeed:300,invincible:0});
  r.rockfall!.sync(569*STEP);r.time=570*STEP;
  return r;
}
test('Impact disk uses car centre, hits once, leaves a harmless scar then clears',()=>{
  for(const d of [0,ROCK_RADIUS-.01,ROCK_RADIUS,ROCK_RADIUS+.01]){
    const r=atImpact(d),b=r.player.body,k=r.rockfall!,site=k.sites[0];
    const inside=d<=ROCK_RADIUS;
    k.update(r);k.update(r);
    assert.equal(b.hp,inside?89:115);assert.equal(b.vx,inside?300*.68:300);
    assert.equal(b.forwardSpeed,b.vx);assert.equal(r.player.hits,Number(inside));
    b.x=site.x;
    for(let i=1;i<=ROCK_SCAR;i++){r.time=(570+i)*STEP;k.update(r);}
    assert.equal(b.hp,inside?89:115);assert.equal(site.remaining,-ROCK_SCAR);
    r.time+=STEP;k.update(r);assert(site.remaining>ROCK_WARNING);
    assert.equal(r.events.filter(e=>e.type==='rock'&&e.x===site.x).length,1);
  }
});

test('Shield, post-reset protection, armor, airborne and finished racers are respected',()=>{
  for(const protect of ['shieldTime','reset','armorTime','airborne','finished','wreck']){
    const r=atImpact(0),b=r.player.body,p=r.rockfall!.sites[0];
    if(protect==='reset'){r.reset(r.player);b.x=p.x;b.y=p.y;}
    else if(protect==='airborne')b.z=20;
    else if(protect==='finished')r.player.finished=12;
    else if(protect==='wreck')r.player.destroyed=1;
    else b[protect as 'armorTime'|'shieldTime']=1;
    const v=b.forwardSpeed;r.rockfall!.update(r);
    assert.equal(b.hp,protect==='armorTime'?115-26*.3:115);
    assert.equal(b.forwardSpeed,protect==='armorTime'?v*.68:v);
  }
});

test('Time trial fixes the sequence. Other events use a separate seed and AI steers away',()=>{
  const run=(seed:number)=>new Race('viper',emptyUpgrades(),'classic',seed,8,10);
  assert.deepEqual(run(1).rockfall!.sites,run(1).rockfall!.sites);
  assert.notDeepEqual(run(1).rockfall!.sites,run(2).rockfall!.sites);
  const r=trial(),k=r.rockfall!,b=r.player.body;
  assert.deepEqual(k.sites,trial(234).rockfall!.sites);
  r.time=3.8;k.sync(r.time);
  const s=k.sites[0].s-400,p=r.track.at(s);r.player.s=s;
  Object.assign(b,{x:p.x,y:p.y,heading:p.heading,vx:Math.cos(p.heading)*400,vy:Math.sin(p.heading)*400,forwardSpeed:400});
  r.ai(r.player);assert(r.player.input.steer<-.2);
});

test('v11 host and guest share warning, impact and clearing ticks, reject wrong course or seed',()=>{
  const members=['host','guest'].map(peer=>({peer,car:'viper',ready:true}));
  const host=networkRace(members,'host',42,10),guest=networkRace(members,'guest',42,10);
  assert.equal(NET_VERSION,11);
  host.paused=false;
  for(const tick of [270,474,570,715]){
    while(host.rockfall!.tick<tick)host.update();
    const s=snapshot(host,1,host.events.splice(0));
    assert(validSnapshot(s));
    assert(!validSnapshot({...s,rockSeed:undefined})&&!validSnapshot({...s,region:9})&&!validSnapshot({...s,region:11}));
    const prev=guest.tick;
    applySnapshot(guest,{...s,rockSeed:12});assert.equal(guest.tick,prev);
    applySnapshot(guest,s);assert.deepEqual(guest.rockfall!.sites,host.rockfall!.sites);
    assert.equal(guest.tick,host.tick);
  }
  assert.equal(guest.events.filter(e=>e.type==='rock'&&e.x===host.rockfall!.sites[0].x).length,1);
});

test('Driver alert filters unreachable last-instant strikes without changing the disk',()=>{
  const k=trial().rockfall!,p=k.sites[0];
  k.sync(558*STEP);
  assert.equal(k.ahead(p.s-2200),p);
  assert.equal(k.alert(p.s-2200,550),undefined);
  k.sync(270*STEP);
  assert.equal(k.alert(p.s-2350,1050),p);
  k.sync(520*STEP);
  assert.equal(k.alert(p.s-860,300),p);
  k.sync(570*STEP);
  assert.equal(k.alert(p.s,300),undefined);
});
