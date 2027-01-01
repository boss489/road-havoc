import test from 'node:test';
import assert from 'node:assert/strict';
import { gateCrossing, project, sectorPoint } from '../src/sector-geometry.ts';
import { Race } from '../src/race.ts';
import { sectorResult } from '../src/clean-run-view.ts';
import { sectors, medal, medalGoal, nextSector, sectorProgress, recordSector, sectorRecords, type Sector } from '../src/clean-run.ts';
import { defaults, validateProfile, nextTour } from '../src/storage.ts';
import { exportBackup, parseBackup } from '../src/save-backup.ts';
import { emptyUpgrades, STEP } from '../src/data.ts';
import { routes } from './clean-run-route.ts';

const [market,rail,canal,ice,shuttle,gravel,jump,slalom,magma,convoy]=sectors;
function drive(s:Sector,changes:Record<number,string>=routes[s.id]){
  const r=Race.sector(s),p=r.player,run=r.cleanRun!;
  p.input.throttle=1;
  for(let tick=-20;tick<=s.limit*10+1&&!run.done;tick++){
    for(let n=0;n<(tick===-20?2:12);n++){
      r.update();
      assert.equal(p.body.reverseTime,0);
      if(r.patrol){
        assert.equal(r.patrol.phase,'idle');
        if(r.patrol.signal)assert(p.s<r.patrol.site.s-70);
      }
    }
    const change=changes[tick];
    if(!change)continue;
    p.input.steer=change==='left'?-1:Number(change==='right');
    p.input.brake=change==='brake';
    p.input.throttle=p.input.brake?-1:1;
    if(change==='boost')p.input.boost=true;
  }
  assert(run.done);
  return r;
}

for(const s of sectors)test(s.name+' • an untuned free car earns gold with real 120 Hz inputs',()=>{
  const r=drive(s),run=r.cleanRun!,p=r.player;
  assert.equal(run.fault,undefined);assert.equal(medal(s,run.time),'GOLD');
  assert(run.split>0&&run.split<run.time);
  if(s===jump||s===slalom||s===magma||s===convoy)assert(project(sectorPoint(r.track,s,s.end),p.body).along>=0);
  else assert(p.progress>=s.end);
  assert.equal(p.hits+p.respawns,0);assert.equal(r.racers.length,1);
  assert.equal(r.track.region,s.region);assert.equal(!!r.traffic,s!==magma);assert.deepEqual(r.pickups.map(p=>p.kind),s===jump?['jump']:[]);
  assert.deepEqual(p.body.upgrades,emptyUpgrades());assert.equal(p.body.spec.id,'viper');
  const final=structuredClone(run);
  r.reset(p);r.update();
  assert.deepEqual(structuredClone(run),final);assert.equal(r.result,null);
});

test('unsafe crossings end at the stop line, before a walker or patrol interaction',()=>{
  for(const change of [{8:'right',11:'release'},{0:'boost',5:'right',8:'release'}]){
    const r=drive(canal,change);
    assert.equal(r.cleanRun!.fault,'signal');
    assert(r.patrol!.walking);assert.equal(r.patrol!.unit.opacity,0);
    assert(Math.hypot(r.player.body.x-r.patrol!.site.x,r.player.body.y-r.patrol!.site.y)>65);
  }
  for(const change of [{},{0:'boost'}])assert.equal(drive(market,change).cleanRun!.fault,'yield');
});

test('traffic, rails, reset, timeouts and missed gates never create a record',()=>{
  const p=defaults(),before=structuredClone(p);
  for(const [r,reason] of [[drive(rail,{9:'right',13:'release'}),'bus'],[drive(rail,{}),'wall'],
    [drive(rail,{0:'brake',32:'release',43:'right',46:'release'}),'lane'],
    [drive(market,{0:'brake'}),'timeout']] as const){
    assert.equal(r.cleanRun!.fault,reason);recordSector(p,r.cleanRun!);
  }
  const r=Race.sector(rail),run=r.cleanRun!;
  r.reset(r.player);assert.equal(run.fault,'reset');recordSector(p,run);
  const miss=Race.sector(market);miss.time=9;miss.traffic!.sync(miss.time);
  miss.player.progress=miss.player.s=market.end;miss.cleanRun!.update(miss);
  assert.equal(miss.cleanRun!.fault,'route');recordSector(p,miss.cleanRun!);
  assert.deepEqual(p,before);
});

test('pause freezes the crossing clock, retry resets the signal and split',()=>{
  const r=Race.sector(canal);r.player.input.throttle=1;
  for(let n=0;n<360;n++)r.update();
  const state=[r.time,r.player.s,r.patrol!.signalRemaining];
  r.paused=true;for(let n=0;n<480;n++)r.update();
  assert.deepEqual([r.time,r.player.s,r.patrol!.signalRemaining],state);
  r.paused=false;r.update();assert(r.time>state[0]);
  const retry=Race.sector(canal);
  assert.equal(retry.time,0);assert.equal(retry.cleanRun!.split,0);
  assert(retry.patrol!.signalRemaining>state[2]);
});

test('legacy mid-Tour backup, free records and repeated settlement preserve unrelated progress',()=>{
  const legacy=defaults();legacy.credits=0;legacy.races=8;legacy.harbor.intro=true;
  legacy.bossWon=legacy.tour[0].boss=true;legacy.tour[1].events=[2,0,1];legacy.selectedRegion=1;
  legacy.tour[6].archivedBests={3:39};legacy.tour[6].best=36;
  legacy.owned.push('volt');legacy.selected='volt';legacy.upgrades.volt={...emptyUpgrades(),engine:6};
  legacy.settings.musicVolume=.43;legacy.club.claimed=['first-finish'];legacy.club.progress['rain-safe']=1;
  const backup=exportBackup(legacy);delete (backup.profile as Partial<typeof legacy>).sectors;
  const p=parseBackup(JSON.stringify(backup)).profile;
  assert.deepEqual(p,legacy);assert.deepEqual(nextTour(p),nextTour(legacy));
  const slow=drive(market,{30:'brake',64:'release'}).cleanRun!;
  recordSector(p,slow);assert.equal(medal(market,slow.time),'BRONZE');
  const silver=drive(canal,{8:'right',11:'release',17:'brake',49:'release',53:'right',55:'release'}).cleanRun!;
  assert.equal(medal(canal,silver.time),'SILVER');
  for(const s of sectors){
    const run=drive(s).cleanRun!;
    recordSector(p,run);recordSector(p,run);recordSector(p,slow);
    assert.deepEqual(p.sectors[s.id],{time:run.time,split:run.split});
  }
  const saved=parseBackup(JSON.stringify(exportBackup(p))).profile;
  assert.deepEqual(saved,p);
  assert.deepEqual(saved,{...legacy,credits:5150,sectors:p.sectors});
  assert.deepEqual(validateProfile(saved),saved);
});

test('malformed times and unrelated keys are discarded independently',()=>{
  assert.deepEqual(sectorRecords({market:{time:5,split:3},rail:{time:2,split:2},canal:{time:Infinity,split:3},fake:{time:4,split:2}}),{market:{time:5,split:3}});
  assert.deepEqual(sectorRecords({rail:{time:4,split:NaN},canal:{time:12,split:3}}),{});
});

test('ice box needs a continuous stationary hold on the lake, never time spent paused or rolling',()=>{
  const r=Race.sector(ice),p=r.player,run=r.cleanRun!;
  assert.equal(r.track.material(ice.split),'ice');
  assert.equal(r.track.material(ice.zoneEnd),'ice');
  p.input.throttle=1;
  while(r.time<2.2)r.update();
  const start=p.s;
  assert.equal(r.track.material(start),'ice');
  p.input.brake=true;
  while(!run.done&&run.stopped<.3)r.update();
  assert(p.s-start>170&&p.s>=ice.split&&p.s<=ice.zoneEnd);
  assert.equal(p.body.forwardSpeed,0);
  assert.equal(run.split,0);
  const partial=run.stopped;
  r.paused=true;
  for(let i=0;i<120;i++)r.update();
  assert.equal(run.stopped,partial);
  r.paused=false;p.input.brake=false;r.update();
  assert.equal(run.stopped,0);
  p.input.brake=true;
  while(!run.done&&!run.split)r.update();
  assert(run.stopped>=ice.hold-1e-6&&run.split>4.5);
  assert.equal(Race.sector(ice).cleanRun!.stopped,0);
});

test('snow gate requires an active shuttle pass, gravel requires speed all the way downhill',()=>{
  const snow=drive(shuttle),bus=snow.traffic!.lanes[0];
  assert.equal(bus.route.kind,'shuttle');assert(bus.active);
  assert.equal(snow.track.material(shuttle.split),'snow');
  assert(bus.s<shuttle.split-(bus.length+snow.player.body.spec.length)/2);
  const downhill=drive(gravel),road=downhill.track;
  assert.equal(road.material(gravel.start),'dirt');
  assert.equal(road.material(gravel.split),'gravel');
  assert.equal(road.material(gravel.end),'gravel');
  assert(downhill.player.boosts>0);
  assert(downhill.cleanRun!.slowest>=gravel.minSpeed);
  const a=road.at(gravel.split),b=road.at(gravel.end);
  assert(road.heightAt(a.x,a.y)-road.heightAt(b.x,b.y)>40);
});

test('missed stops, late or unsafe passes and losing speed after the gate pay nothing',()=>{
  const p=defaults(),before=structuredClone(p);
  for(const [race,fault] of [
    [drive(ice,{}),'overshoot'],[drive(ice,{22:'brake',40:'release'}),'overshoot'],
    [drive(ice,{7:'right',8:'release',24:'brake'}),'outside'],
    [drive(ice,{12:'brake'}),'timeout'],[drive(shuttle,{0:'brake'}),'behind'],
    [drive(shuttle,{18:'left',22:'release'}),'bus'],
    [drive(gravel,{19:'right',33:'release'}),'speed'],
    [drive(gravel,{...routes.gravel,45:'brake'}),'speed']
  ] as const){
    const run=race.cleanRun!;
    assert.equal(run.fault,fault);
    if(fault==='speed')assert(run.split>0&&run.slowest<gravel.minSpeed);
    recordSector(p,run);
  }
  assert.deepEqual(p,before);
});

test('Cliff Edge measures first ground contact along the shortcut and requires a clean exit',()=>{
  const r=drive(jump),run=r.cleanRun!,ramp=r.track.shortcut[14];
  assert.equal(r.pickups[0].x,ramp.x);
  assert.equal(r.pickups[0].y,ramp.y);
  assert(r.player.airTime>.7&&r.player.body.z===0);
  assert(run.takeoff!>0&&run.takeoff!<run.split);
  // Race.airTime samples z before the pickup starts the flight.
  assert(Math.abs(run.touchdown!.air-r.player.airTime-STEP)<1e-6);
  assert(run.touchdown!.distance>=jump.split&&run.touchdown!.distance<=jump.zoneEnd);
  assert(run.boostAt!>=jump.boostStart&&run.boostAt!<=jump.boostEnd);
  assert.equal(r.player.boosts,1);
  assert(project(ramp,r.player.body).along>=jump.end);
  assert.equal(r.player.laps.length,0);
  // The ramp is still available in the ordinary race along with all items.
  const classic=new Race('viper',emptyUpgrades(),'classic',1,8,jump.region);
  assert(classic.pickups.some(p=>p.kind==='item')&&classic.pickups.some(p=>p.kind==='jump'));
  assert.equal(classic.cleanRun,undefined);
});

test('pausing in the air freezes the flight, retry clears all cues, and driving past a missing ramp cannot score',()=>{
  const r=Race.sector(jump),run=r.cleanRun!,b=r.player.body;
  r.player.input.throttle=1;
  while(!run.done&&r.time<1.3)r.update();
  r.player.input.boost=true;
  while(!run.done&&b.z<10)r.update();
  assert(!run.done&&run.takeoff&&b.z>0&&!run.split);
  const state=[b.x,b.y,b.z,b.vz,r.time];
  r.paused=true;
  for(let i=0;i<120;i++)r.update();
  assert.deepEqual([b.x,b.y,b.z,b.vz,r.time],state);
  r.paused=false;while(!run.done)r.update();
  assert(run.split>0&&run.time>run.split);
  const retry=Race.sector(jump),next=retry.cleanRun!;
  assert.equal(next.takeoff,undefined);assert.equal(next.touchdown,undefined);
  assert.equal(next.boostAt,undefined);assert.equal(next.split,0);
  retry.pickups=[];retry.player.input.throttle=1;
  while(!next.done)retry.update();
  assert.equal(next.fault,'ramp');
});

test('slalom gates use forward swept crossings, including the actual side at the line',()=>{
  const r=drive(slalom),road=r.track,point=road.at(slalom.start),end=road.at(slalom.end);
  assert.equal(r.cleanRun!.gatesPassed,3);
  assert(road.heightAt(end.x,end.y)-road.heightAt(point.x,point.y)>180);
  assert.equal(r.traffic!.lanes.length,0);
  assert(new Race('viper',emptyUpgrades(),'classic',1,8,slalom.region).traffic!.lanes.length>0);
  const gate={...point,heading:0,x:0,y:0};
  const body={...r.player.body,px:-2,py:16,x:6,y:24};
  assert.equal(gateCrossing(gate,body),18); // outside, even though y ends inside
  assert.equal(gateCrossing(gate,{...body,px:2,x:-6}),undefined);
  assert.equal(gateCrossing(gate,{...body,px:0}),undefined);
});

test('short, long and lateral misses, bad exits and each missed slalom gate pay nothing',()=>{
  const p=defaults(),before=structuredClone(p);
  for(const [r,fault,gates] of [
    [drive(jump,{}),'short',0],[drive(jump,{0:'boost'}),'short',0],
    [drive(jump,{20:'boost'}),'long',0],
    [drive(jump,{13:'boost',17:'right',19:'release'}),'edge',0],
    [drive(jump,{13:'boost',28:'right',30:'release'}),'exit',0],
    [drive(slalom,{}),'gate',0],
    [drive(slalom,{15:'left',17:'release',22:'right',25:'release'}),'gate',1],
    [drive(slalom,{15:'left',17:'release',22:'right',27:'release',35:'left',39:'release'}),'gate',2],
    [drive(slalom,{15:'left',17:'release',22:'right',27:'release',35:'left',41:'release'}),'wall',3]
  ] as const){
    const run=r.cleanRun!;
    assert.equal(run.fault,fault);assert.equal(run.gatesPassed,gates);
    if(fault==='exit'||gates>=2)assert(run.split>0);
    if(fault==='short')assert(run.touchdown!.distance<jump.split);
    if(fault==='long')assert(run.touchdown!.distance>jump.zoneEnd);
    assert.equal(run.time,0);
    recordSector(p,run);
  }
  assert.deepEqual(p,before);
});

test('six-sector saves can replay, improve, restore and resettle without paying twice',()=>{
  const p=defaults();p.credits=0;
  for(const s of sectors.slice(0,6))recordSector(p,drive(s).cleanRun!);
  assert.equal(p.credits,2950);
  const old=exportBackup(p),restored=parseBackup(JSON.stringify(old)).profile;
  assert.deepEqual(restored,p);
  const slow=drive(jump,{22:'boost'}).cleanRun!;
  assert.equal(medal(jump,slow.time),'SILVER');
  recordSector(restored,slow);
  const gold=drive(jump).cleanRun!;
  recordSector(restored,gold);
  recordSector(restored,drive(slalom).cleanRun!);
  const again=parseBackup(JSON.stringify(exportBackup(restored))).profile;
  for(const s of [jump,slalom])recordSector(again,drive(s).cleanRun!);
  recordSector(again,slow);
  assert.deepEqual(again,restored);assert.equal(again.credits,4000);
  assert.equal(again.sectors.jump!.time,gold.time);
  assert.deepEqual(parseBackup(JSON.stringify(old)).profile,p);
  assert.deepEqual(sectorRecords({...again.sectors,jump:{time:8,split:2},slalom:{time:6,split:0}}),p.sectors);
});

test('the progress strip follows course order and counts only the best medal per sector',()=>{
  const records=defaults().sectors;
  assert.equal(sectorProgress(records).cleared,0);
  records.canal={time:canal.silver,split:3};
  records.market={time:market.limit,split:5};
  records.ice={time:ice.gold,split:3};
  const progress=sectorProgress(records);
  assert.equal(progress.cleared,3);
  assert.equal(progress.gold,1);
  assert.deepEqual(progress.medals.slice(0,4),['BRONZE',undefined,'SILVER','GOLD']);
  for(const s of sectors)records[s.id]={time:s.silver,split:1};
  assert.equal(sectorProgress(records).allGold,false);
  for(const s of sectors)records[s.id]={time:s.gold,split:1};
  assert.equal(sectorProgress(records).allGold,true);
});

test('unfinished runs, first clears and attainable medals guide the next drive',()=>{
  const records=defaults().sectors;
  assert.equal(nextSector(records,'unknown').sector,market);
  assert.equal(nextSector(records,'jump').sector,jump);
  records.market={time:market.limit,split:4};
  assert.equal(nextSector(records).sector,rail);
  for(const s of sectors)records[s.id]={time:s.gold,split:1};
  assert(!medalGoal(jump,jump.gold));
  assert.deepEqual(medalGoal(jump,jump.silver),{name:'GOLD',gap:.5});
  assert.deepEqual(medalGoal(market,10.02),{name:'SILVER',gap:.02});
  assert.equal(nextSector(records).sector,market);
  records.market!.time=10.02;
  records.ice!.time=6.63;
  assert.equal(nextSector(records).sector,market);
  records.market!.time=9.99;
  assert.equal(nextSector(records).sector,ice);
  assert(nextSector(records,'slalom').retry);
});

test('miss feedback measures actual lateral error, first brake and landing distance',()=>{
  const miss=drive(slalom,{}).cleanRun!;
  assert(miss.gateCorrection!<0);
  const again=drive(slalom,{15:'left',17:'release',22:'right',25:'release'}).cleanRun!;
  assert(again.gateCorrection!>0);
  assert.equal(drive(ice,{}).cleanRun!.brakeAt,undefined);
  assert(drive(ice).cleanRun!.brakeAt!>0);
  const text=(run:typeof miss)=>sectorResult(run,{},undefined,true,false);
  assert.match(text(miss),/왼쪽으로 [\d.]+ m/);
  assert.match(text(again),/오른쪽으로 [\d.]+ m/);
  assert.match(text(drive(ice,{}).cleanRun!),/브레이크를 누르지/);
  assert.match(text(drive(jump,{}).cleanRun!),/m 부족/);
});

test('pace compares the prior winning pair, including a slower finish segment on a new best',()=>{
  const profile=defaults(),slow=drive(jump,{22:'boost'}).cleanRun!,fast=drive(jump).cleanRun!;
  recordSector(profile,slow);
  const before=profile.sectors.jump;
  recordSector(profile,fast);
  const result=sectorResult(fast,profile.sectors,before,true,true);
  assert.match(result,/이전 최고 4\.13초 대비/);
  assert.match(result,/중간 2\.71초.*−0\.38초/);
  assert.match(result,/후반 1\.06초.*\+0\.02초/);
  assert.match(result,/결승 3\.77초.*−0\.36초/);
  assert.match(result,/후반 · 착지 후/);
  const replay=sectorResult(slow,profile.sectors,profile.sectors.jump,true,true);
  assert.match(replay,/중간 3\.09초.*\+0\.38초/);
  assert.match(replay,/후반 1\.04초.*−0\.02초/);
  assert.match(replay,/결승 4\.13초.*\+0\.36초/);
  assert.match(replay,/전반 · 파란 화살표/);
});

test('pace skips missing or invalid comparisons and reports exact ties without a false lead',()=>{
  const profile=defaults(),run=drive(ice).cleanRun!;
  recordSector(profile,run);
  const best=profile.sectors.ice;
  const result=sectorResult(run,profile.sectors,best,true,true);
  assert.equal(result.match(/±0\.00초/g)?.length,3);
  assert.match(result,/동률/);
  const later=drive(ice,{22:'brake',53:'release'}).cleanRun!;
  assert.match(sectorResult(later,profile.sectors,best,true,true),/후반 4\.54초.*\+2\.30초/);
  const first=sectorResult(run,profile.sectors,undefined,true,true);
  assert.match(first,/다시 도전하면/);
  for(const html of [first,sectorResult(run,profile.sectors,best,true,false),
    sectorResult(run,profile.sectors,best,false,true),sectorResult(drive(ice,{}).cleanRun!,profile.sectors,best,true,true)]){
    assert.doesNotMatch(html,/pace-delta/);
  }
});

test('Magma dodge requires actual proximity, correct lane at impact, and a central finish; failures pay nothing',()=>{
  const p=defaults(),before=structuredClone(p);
  const hit=drive(magma,{});assert.equal(hit.cleanRun!.fault,'rockHit');assert(hit.player.body.hp<hit.player.body.maxHp);
  const distant=drive(magma,{0:'brake'});assert.equal(distant.cleanRun!.fault,'rockMiss');
  const exit=drive(magma,{25:'left',28:'release',32:'right',35:'release'});assert.equal(exit.cleanRun!.fault,'rockExit');assert(exit.cleanRun!.split>0);
  for(const r of [hit,distant,exit])recordSector(p,r.cleanRun!);
  assert.deepEqual(p,before);
  const clear=drive(magma);assert.equal(clear.cleanRun!.fault,undefined);assert.equal(clear.player.hits,0);
  assert.equal(clear.rockfall!.sites[0].first,magma.impactTick);
  assert.equal(new Race('viper',emptyUpgrades(),'time',1,1,10).rockfall!.sites[0].first,570);
  recordSector(p,clear.cleanRun!);recordSector(p,clear.cleanRun!);
  assert.equal(p.credits,before.credits+magma.reward);
  assert.deepEqual(parseBackup(JSON.stringify(exportBackup(p))).profile,p);
});

test('Pine Village counts two live passes before the merge, only on the closed climb',()=>{
  const r=drive(convoy),run=r.cleanRun!,road=r.track;
  const a=road.at(convoy.start),b=road.at(convoy.end);
  assert(road.heightAt(b.x,b.y)-road.heightAt(a.x,a.y)>260);
  assert.equal(r.traffic!.cars.length,0);
  assert.deepEqual(r.traffic!.lanes.map(c=>[c.route.kind,c.active,c.pass]),[['utility',true,0],['utility',true,0]]);
  assert.equal(run.trucksPassed,2);
  const normal=new Race('viper',emptyUpgrades(),'classic',1,8,convoy.region);
  assert.equal(normal.traffic!.cars.length,1);
  assert(normal.traffic!.lanes[0].bus&&normal.traffic!.lanes[1].speed<0);

  const profile=defaults();
  for(const s of sectors.slice(0,9))recordSector(profile,drive(s).cleanRun!);
  const prior=structuredClone(profile);
  assert.equal(nextSector(profile.sectors).sector,convoy);
  recordSector(profile,run);
  const faster=drive(convoy,{...routes.convoy,29:'boost',40:'right',43:'release',48:'release'}).cleanRun!;
  assert(faster.time>0&&faster.time<run.time&&faster.split<run.split);
  recordSector(profile,faster);recordSector(profile,run);
  assert.deepEqual(parseBackup(JSON.stringify(exportBackup(profile))).profile,{
    ...prior,credits:prior.credits+600,sectors:{...prior.sectors,convoy:{time:faster.time,split:faster.split}}
  });
});

test('a late, partial, colliding or unobserved pass and a missed merge cannot pay',()=>{
  const profile=defaults(),before=structuredClone(profile);
  for(const [changes,fault,count] of [
    [{},'passLane',0],[{0:'brake'},'convoyLate',0],
    [{20:'right',22:'release',27:'left',29:'release'},'truck',0],
    [{...routes.convoy,35:'right',37:'release'},'passLane',1],
    [{...routes.convoy,48:'release'},'merge',2]
  ] as const){
    const run=drive(convoy,changes).cleanRun!;
    assert.equal(run.fault,fault);assert.equal(run.trucksPassed,count);
    assert.equal(run.split>0,fault==='merge');recordSector(profile,run);
  }
  const r=Race.sector(convoy),run=r.cleanRun!;
  const skip=r.track.at(convoy.split);
  Object.assign(r.player.body,{x:skip.x,y:skip.y});
  run.update(r);assert.equal(run.fault,'convoyLate');recordSector(profile,run);
  assert.deepEqual(profile,before);
});
