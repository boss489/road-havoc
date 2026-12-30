import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARS, STEP, emptyUpgrades, type Mode } from '../src/data.ts';
import { CIRCUITS, TOUR_COUNT } from '../src/circuits.ts';
import { elevation } from '../src/terrain.ts';
import { Track } from '../src/track.ts';
import { Race, type Result } from '../src/race.ts';
import { barrierContact, createBody, neutralInput, stepBody } from '../src/physics.ts';
import { defaults, validateProfile, recordRace, regionUnlocked, bossUnlocked, tourPoints } from '../src/storage.ts';
import { networkRace, snapshot, validSnapshot, applySnapshot } from '../src/net-state.ts';

const result=(mode:Mode,position=1,bestLap=40):Result=>({mode,position,bestLap,time:120,speed:600,drift:0,boosts:0,kills:0,near:0,air:0,base:1000,bonus:0,total:1000,clean:true,noRespawn:true,comeback:false});

test('All courses have distinct closed layouts, finite surface heights and complete vehicle assets',()=>{
  const shapes=new Set<string>();
  for(let region=0;region<CIRCUITS.length;region++){
    const road=new Track(region);shapes.add(JSON.stringify(road.samples.map(p=>[p.x,p.y])));
    assert(road.length>10000&&road.length<24000);assert(road.barriers.length>0);assert.equal(road.shortcut.length,61);
    const a=road.at(0),b=road.at(road.length);assert.equal(a.x,b.x);assert.equal(a.y,b.y);
    for(const p of [...road.samples,...road.shortcut]){assert(Number.isFinite(p.x+p.y+p.heading+p.curvature));assert(p.x>1000&&p.x<5800&&p.y>500&&p.y<5600);assert(road.heightAt(p.x,p.y)>=0);}
    for(const p of road.patches){assert(road.heightAt(p.x,p.y)>0);const x=p.x+Math.cos(p.heading)*p.length*1.01,y=p.y+Math.sin(p.heading)*p.length*1.01;assert.equal(road.heightAt(x,y),elevation(region,x,y));}
    assert(CARS.some(c=>c.id===CIRCUITS[region].boss.car));
  }
  assert.equal(shapes.size,CIRCUITS.length);
  for(const c of CARS)assert(existsSync(new URL(`../public/assets/cars/${c.id}.png`,import.meta.url)));
});

test('All eight stock cars finish all courses without stuck recovery',()=>{
  for(let region=0;region<CIRCUITS.length;region++)for(const car of CARS){
    const race=new Race(car.id,emptyUpgrades(),'time',3,8,region);race.playerAutopilot=true;
    while(race.time<260&&!race.player.finished){race.update();race.events.length=0;}
    assert(race.player.finished>0,`${region} ${car.id}: complete three laps`);
    assert.equal(race.player.recoveries,0);assert.equal(race.player.laps.length,3);
  }
});

test('Routes differ in silhouette and beginner courses have forgiving geometry',()=>{
  const roads=CIRCUITS.map((_,i)=>new Track(i));
  const shapes=roads.map(road=>{
    const xs=road.samples.map(p=>p.x),ys=road.samples.map(p=>p.y),minX=Math.min(...xs),minY=Math.min(...ys);
    const width=Math.max(...xs)-minX,height=Math.max(...ys)-minY,scale=Math.max(width,height);
    return Array.from({length:128},(_,i)=>{const p=road.at(road.length*i/128);return {x:(p.x-minX-width/2)/scale,y:(p.y-minY-height/2)/scale};});
  });
  for(let i=0;i<shapes.length;i++)for(let j=i+1;j<shapes.length;j++){
    const rms=Math.sqrt(shapes[i].reduce((sum,p,k)=>sum+(p.x-shapes[j][k].x)**2+(p.y-shapes[j][k].y)**2,0)/128);
    assert(rms>.08,`${i}/${j}: courses must differ by more than small coordinate tweaks`);
  }
  assert(Math.max(...roads.map(r=>r.length))/Math.min(...roads.map(r=>r.length))>1.4);
  for(const road of roads.filter(r=>CIRCUITS[r.region].difficulty===1)){
    assert(road.samples.every(p=>p.width>=330&&Math.abs(p.curvature)<1/250));
  }
  assert(roads[9].samples.some(p=>p.width<=200));
  assert(roads[9].samples.some(p=>Math.abs(p.curvature)>1/150));
});

test('Every redesigned fence closes at the lap seam and only opens on its shortcut verge',()=>{
  for(let region=0;region<CIRCUITS.length;region++){
    const road=new Track(region),a=road.shortcut[0],b=road.shortcut.at(-1)!,length=Math.hypot(b.x-a.x,b.y-a.y),tx=(b.x-a.x)/length,ty=(b.y-a.y)/length;
    const ends=road.barriers.flatMap((r,index)=>[-1,1].map(side=>({index,x:r.x+Math.cos(r.heading)*r.length/2*side,y:r.y+Math.sin(r.heading)*r.length/2*side})));
    const open=ends.filter(p=>!ends.some(q=>p.index!==q.index&&Math.hypot(p.x-q.x,p.y-q.y)<1e-6));
    assert(open.length===2||open.length===4,`${region}: unexpected fence gaps`);
    for(const p of open){
      const along=(p.x-a.x)*tx+(p.y-a.y)*ty,across=-(p.x-a.x)*ty+(p.y-a.y)*tx;
      assert(along>=-1e-6&&along<=length+1e-6&&Math.abs(across)<=a.width/2+29+1e-6,`${region}: exposed fence outside shortcut`);
    }
    for(const p of road.shortcut)for(const lane of [-40,0,40]){
      const body=createBody(CARS[4],emptyUpgrades(),p.x-Math.sin(p.heading)*lane,p.y+Math.cos(p.heading)*lane,p.heading);
      assert(road.barriers.every(rail=>!barrierContact(body,rail)),`${region}: shortcut blocks widest stock car`);
    }
  }
});

test('Shortcut hints follow actual sample distances on unequal control-point spacing',()=>{
  for(let region=0;region<CIRCUITS.length;region++){
    const road=new Track(region);
    for(const p of road.shortcut.slice(1,-1)){
      const near=road.nearest(p.x,p.y);
      if(!near.branch)continue;
      assert(road.samples[near.index].s<=near.s);
      assert(road.samples[(near.index+1)%road.samples.length].s>=near.s);
      const again=road.nearest(p.x,p.y,near.index);
      assert.equal(again.s,near.s);assert.equal(again.distance,0);
    }
  }
});

test('Every region supports full classic/combat grids and its boss with bounded recovery',()=>{
  for(let region=0;region<CIRCUITS.length;region++)for(const mode of ['classic','combat','boss'] as const){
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
  assert.equal(p.credits,6000);assert.equal(p.upgrades.volt.engine,4);assert.equal(p.tour[0].best,38);assert(regionUnlocked(p,1));assert.equal(p.tour.length,CIRCUITS.length);
  const broken=validateProfile({selectedRegion:Infinity,tour:[{best:NaN,events:[-4,Infinity,100],boss:'yes'}]});
  assert.equal(broken.selectedRegion,0);assert.deepEqual(broken.tour[0],{best:0,events:[0,0,12],boss:false});
});

test('Changed layouts archive old lap times while keeping tour progress and tuning',()=>{
  const old=defaults();old.credits=7000;old.upgrades.viper.engine=4;
  old.tour[0]={best:39,events:[1,2,1],boss:true};old.tour[2]={best:31,events:[1,2,3],boss:true};
  const current=validateProfile(old);
  assert.equal(current.tour[0].best,39);assert.equal(current.tour[2].best,0);
  assert.equal(current.tour[2].previousBest,31);assert.equal(current.tour[2].layoutVersion,4);
  assert.deepEqual(current.tour[2].events,[1,2,3]);assert(current.tour[2].boss);
  assert.equal(current.credits,7000);assert.equal(current.upgrades.viper.engine,4);
  recordRace(current,2,result('time',1,45));assert.equal(current.tour[2].best,45);
  const reloaded=validateProfile(current);assert.equal(reloaded.tour[2].best,45);assert.equal(reloaded.tour[2].previousBest,31);
});

test('All tour events unlock each boss and next region; rewards and points cannot be farmed',()=>{
  const p=defaults();p.races=100;assert(!bossUnlocked(p,0));p.paints.bulldog='#ffffff';recordRace(p,4,result('boss'));assert(!p.tour[4].boss);assert(!regionUnlocked(p,1));
  for(let region=0;region<TOUR_COUNT;region++){
    assert(regionUnlocked(p,region));assert(!bossUnlocked(p,region));
    for(const mode of ['classic','combat','time'] as const)recordRace(p,region,result(mode));
    assert(bossUnlocked(p,region));recordRace(p,region,result('boss',2));assert(!p.tour[region].boss);
    recordRace(p,region,result('boss'));const credits=p.credits;recordRace(p,region,result('boss'));assert.equal(p.credits,credits);
    assert(p.owned.includes(CIRCUITS[region].boss.car));assert(p.cosmetics[CIRCUITS[region].boss.car].includes('armor'));
  }
  assert(p.tour.slice(0,TOUR_COUNT).every(r=>r.boss));assert.equal(tourPoints(p),1050);assert.equal(p.paints.bulldog,'#ffffff');
  recordRace(p,0,result('classic',4,45));assert.equal(p.tour[0].events[0],1);assert.equal(p.tour[0].best,40);
});

test('Regional online snapshots preserve surface state and cannot apply another course',()=>{
  const members=[{peer:'host',car:'viper',ready:true},{peer:'guest',car:'raptor',ready:true}];
  for(let region=0;region<CIRCUITS.length;region++){
    const host=networkRace(members,'host',7,region),guest=networkRace(members,'guest',7,region);
    Object.assign(host.racers[1].body,{groundHeight:3,suspension:1,suspensionVelocity:2,roadSlope:.02});
    const state=snapshot(host,1,[]);assert(validSnapshot(state));applySnapshot(guest,state);assert.equal(guest.track.region,region);assert.equal(guest.player.body.suspension,1);
    assert(!validSnapshot({...state,region:CIRCUITS.length}));const old=guest.tick;applySnapshot(guest,{...state,region:(region+1)%CIRCUITS.length,tick:999});assert.equal(guest.tick,old);
  }
});
