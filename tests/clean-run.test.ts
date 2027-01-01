import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../src/race.ts';
import { sectors, medal, recordSector, sectorRecords, type Sector } from '../src/clean-run.ts';
import { defaults, validateProfile, nextTour } from '../src/storage.ts';
import { exportBackup, parseBackup } from '../src/save-backup.ts';
import { emptyUpgrades } from '../src/data.ts';
import { routes } from './clean-run-route.ts';

const [market,rail,canal]=sectors;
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
    p.input.steer=Number(change==='right');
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
  assert(run.split>0&&run.split<run.time&&p.progress>=s.end);
  assert.equal(p.hits+p.respawns,0);assert.equal(r.racers.length,1);
  assert.equal(r.track.region,6);assert(r.traffic);assert.equal(r.pickups.length,0);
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
  assert.deepEqual(saved,{...legacy,credits:1350,sectors:p.sectors});
  assert.deepEqual(validateProfile(saved),saved);
});

test('malformed times and unrelated keys are discarded independently',()=>{
  assert.deepEqual(sectorRecords({market:{time:5,split:3},rail:{time:2,split:2},canal:{time:Infinity,split:3},fake:{time:4,split:2}}),{market:{time:5,split:3}});
  assert.deepEqual(sectorRecords({rail:{time:4,split:NaN},canal:{time:12,split:3}}),{});
});
