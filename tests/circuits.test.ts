import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARS, STEP, emptyUpgrades, type Mode } from '../src/data.ts';
import { CIRCUITS } from '../src/circuits.ts';
import { Track } from '../src/track.ts';
import { Race, type Result } from '../src/race.ts';
import { createBody, neutralInput, stepBody } from '../src/physics.ts';
import { defaults, validateProfile, recordRace, regionUnlocked, bossUnlocked, tourPoints } from '../src/storage.ts';
import { networkRace, snapshot, validSnapshot, applySnapshot } from '../src/net-state.ts';

const result=(mode:Mode,position=1,bestLap=40):Result=>({mode,position,bestLap,time:120,speed:600,drift:0,boosts:0,kills:0,near:0,air:0,base:1000,bonus:0,total:1000,clean:true,noRespawn:true,comeback:false});

test('All ten courses have distinct closed layouts, finite surface heights and complete vehicle assets',()=>{
  const shapes=new Set<string>();
  for(let region=0;region<10;region++){
    const road=new Track(region);shapes.add(JSON.stringify(road.samples.map(p=>[p.x,p.y])));
    assert(road.length>10000&&road.length<24000);assert(road.barriers.length>100);assert.equal(road.shortcut.length,61);
    const a=road.at(0),b=road.at(road.length);assert.equal(a.x,b.x);assert.equal(a.y,b.y);
    for(const p of [...road.samples,...road.shortcut]){assert(Number.isFinite(p.x+p.y+p.heading+p.curvature));assert(p.x>1000&&p.x<5800&&p.y>500&&p.y<5600);assert(road.heightAt(p.x,p.y)>=0);}
    for(const p of road.patches){assert(road.heightAt(p.x,p.y)>0);assert.equal(road.heightAt(p.x+Math.cos(p.heading)*p.length*1.01,p.y+Math.sin(p.heading)*p.length*1.01),0);}
    assert(CARS.some(c=>c.id===CIRCUITS[region].boss.car));
  }
  assert.equal(shapes.size,10);
  for(const c of CARS)assert(existsSync(new URL(`../public/assets/cars/${c.id}.png`,import.meta.url)));
});

test('All eight stock cars finish all ten courses without stuck recovery',()=>{
  for(let region=0;region<10;region++)for(const car of CARS){
    const race=new Race(car.id,emptyUpgrades(),'time',3,8,region);race.playerAutopilot=true;
    while(race.time<260&&!race.player.finished){race.update();race.events.length=0;}
    assert(race.player.finished>0,`${region} ${car.id}: complete three laps`);
    assert.equal(race.player.recoveries,0);assert.equal(race.player.laps.length,3);
  }
});

test('Every region supports full classic/combat grids and its boss with bounded recovery',()=>{
  for(let region=0;region<10;region++)for(const mode of ['classic','combat','boss'] as const){
    const race=new Race('viper',emptyUpgrades(),mode,123+region,12,region);race.playerAutopilot=true;
    while(race.time<360&&!race.racers.every(r=>r.finished)){race.update();race.events.length=0;}
    for(const r of race.racers){assert(r.finished>0,`${region} ${mode} ${r.id}: finish`);assert(r.recoveries<=2,`${region} ${mode} ${r.id}: stuck ${r.recoveries}`);assert(Number.isFinite(r.body.x+r.body.y+r.body.z+r.body.suspension));}
    if(mode==='boss')assert.equal(race.racers[1].name,CIRCUITS[region].boss.name);
  }
});

function overCrest(speed:number,upgrade=0){
  const road=new Track(),p=road.patches.find(p=>p.kind==='crest')!,u=emptyUpgrades();u.suspension=upgrade;
  const b=createBody(CARS[0],u,p.x-Math.cos(p.heading)*240,p.y-Math.sin(p.heading)*240,p.heading);
  b.vx=Math.cos(p.heading)*speed;b.vy=Math.sin(p.heading)*speed;
  let lift=0,movement=0,minTraction=1;
  for(let i=0;i<360;i++){stepBody(b,neutralInput(),STEP,1,0,road);lift=Math.max(lift,b.z);movement+=Math.abs(b.suspension);minTraction=Math.min(minTraction,b.traction);assert(Math.abs(b.groundHeight-road.heightAt(b.x,b.y))<1e-8);}
  return {b,lift,movement,minTraction};
}
test('Road crests affect ride, grip and airtime; suspension reduces movement and reset clears it',()=>{
  const slow=overCrest(220),fast=overCrest(650),tuned=overCrest(220,10);
  assert.equal(slow.lift,0);assert(fast.lift>2&&fast.lift<12);assert(fast.minTraction<.1);assert(slow.minTraction<1);
  assert(tuned.movement<slow.movement*.7);assert.equal(fast.b.z,0);assert.equal(fast.b.nitro,CARS[0].nitro*.65);assert(Math.abs(fast.b.suspension)<.05);
  const race=new Race('viper',emptyUpgrades());Object.assign(race.player.body,{z:4,vz:12,suspension:2,suspensionVelocity:20,roadSlope:.1});race.reset(race.player);
  assert.equal(race.player.body.suspension,0);assert.equal(race.player.body.suspensionVelocity,0);assert.equal(race.player.body.roadSlope,0);
});

test('Legacy profiles retain purchases, tuning and records; invalid region progress is bounded',()=>{
  const p=validateProfile({credits:6000,owned:['viper','volt'],selected:'volt',upgrades:{volt:{engine:4}},best:38,bossWon:true,races:7});
  assert.equal(p.credits,6000);assert.equal(p.upgrades.volt.engine,4);assert.equal(p.tour[0].best,38);assert(regionUnlocked(p,1));assert.equal(p.tour.length,10);
  const broken=validateProfile({selectedRegion:Infinity,tour:[{best:NaN,events:[-4,Infinity,100],boss:'yes'}]});
  assert.equal(broken.selectedRegion,0);assert.deepEqual(broken.tour[0],{best:0,events:[0,0,12],boss:false});
});

test('All tour events unlock each boss and next region; rewards and points cannot be farmed',()=>{
  const p=defaults();p.races=100;assert(!bossUnlocked(p,0));p.paints.bulldog='#ffffff';recordRace(p,4,result('boss'));assert(!p.tour[4].boss);assert(!regionUnlocked(p,1));
  for(let region=0;region<10;region++){
    assert(regionUnlocked(p,region));assert(!bossUnlocked(p,region));
    for(const mode of ['classic','combat','time'] as const)recordRace(p,region,result(mode));
    assert(bossUnlocked(p,region));recordRace(p,region,result('boss',2));assert(!p.tour[region].boss);
    recordRace(p,region,result('boss'));const credits=p.credits;recordRace(p,region,result('boss'));assert.equal(p.credits,credits);
    assert(p.owned.includes(CIRCUITS[region].boss.car));assert(p.cosmetics[CIRCUITS[region].boss.car].includes('armor'));
  }
  assert(p.tour.every(r=>r.boss));assert.equal(tourPoints(p),1050);assert.equal(p.paints.bulldog,'#ffffff');
  recordRace(p,0,result('classic',4,45));assert.equal(p.tour[0].events[0],1);assert.equal(p.tour[0].best,40);
});

test('Regional online snapshots preserve surface state and cannot apply another course',()=>{
  const members=[{peer:'host',car:'viper',ready:true},{peer:'guest',car:'raptor',ready:true}];
  for(let region=0;region<10;region++){
    const host=networkRace(members,'host',7,region),guest=networkRace(members,'guest',7,region);
    Object.assign(host.racers[1].body,{groundHeight:3,suspension:1,suspensionVelocity:2,roadSlope:.02});
    const state=snapshot(host,1,[]);assert(validSnapshot(state));applySnapshot(guest,state);assert.equal(guest.track.region,region);assert.equal(guest.player.body.suspension,1);
    assert(!validSnapshot({...state,region:10}));const old=guest.tick;applySnapshot(guest,{...state,region:(region+1)%10,tick:999});assert.equal(guest.tick,old);
  }
});
