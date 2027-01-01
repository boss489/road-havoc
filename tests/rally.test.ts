import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../src/race.ts';
import { stages, legPoints, total, nextDouble, recordLeg, validateCup, freshCup } from '../src/rally.ts';
import { defaults, validateProfile } from '../src/storage.ts';
import { parseBackup, exportBackup } from '../src/save-backup.ts';
import { emptyUpgrades } from '../src/data.ts';
import { project } from '../src/sector-geometry.ts';

const inputs:Record<number,string>[]=[{24:'boost'},{33:'brake',40:'boost'},{29:'right',33:'release'}];
function drive(index:number,double=false,actions=inputs[index]){
  const s=stages[index],r=Race.rallyStage(s,double),run=r.rally!,p=r.player;
  p.input.throttle=1;
  for(let tick=-20;tick<=s.limit*10+1&&!run.done;tick++){
    for(let i=0;i<(tick===-20?2:12);i++)r.update();
    const action=actions[tick];
    if(!action)continue;
    p.input.steer=action==='right'?1:0;
    p.input.throttle=action==='brake'?-1:1;
    p.input.brake=action==='brake';
    if(action==='boost')p.input.boost=true;
  }
  assert(run.done);
  return r;
}

for(const [i,s] of stages.entries())test(s.title+' · two painted checkpoints and both bonuses with 120 Hz stock controls',()=>{
  const r=drive(i),leg=r.rally!.result!;
  assert.equal(r.rally!.fault,undefined);
  assert.equal(r.track.region,s.region);
  assert.equal(r.player.body.spec.id,'viper');
  assert.deepEqual(r.player.body.upgrades,emptyUpgrades());
  assert.equal(r.traffic,undefined);assert.equal(r.cleanRun,undefined);
  assert.equal(r.result,null);assert.equal(r.pickups.length,0);
  assert(leg.split>0&&leg.time>leg.split&&leg.time<=s.pace);
  assert(project(r.track.at(s.end),r.player.body).along>=0);
  assert.equal(legPoints(leg),20);
  assert.equal(legPoints({...leg,double:true}),40);
  r.reset(r.player);r.update();assert.deepEqual(r.rally!.result,leg);
});

test('radar misses, a missed corner, timeout and interrupted runs never consume double or credit a finish',()=>{
  const p=defaults(),before=structuredClone(p);
  for(const [i,reason] of ['radar','radar','wall'].entries()){
    const run=drive(i,true,{}).rally!;
    assert.equal(run.fault,reason);recordLeg(p,run);
  }
  const timeout=drive(0,true,{0:'brake'}).rally!;
  assert.equal(timeout.fault,'timeout');recordLeg(p,timeout);
  const r=Race.rallyStage(stages[0],true);
  r.paused=true;r.update();assert.equal(r.tick,0);
  r.paused=false;r.reset(r.player);assert.equal(r.rally!.fault,'reset');recordLeg(p,r.rally!);
  const skipped=Race.rallyStage(stages[0],true);
  skipped.player.progress=skipped.player.s=stages[0].end;
  skipped.rally!.update(skipped);assert.equal(skipped.rally!.fault,'route');
  assert.deepEqual(p,before);
});

test('order, one double, reload and backup preserve the whole checkpoint without affecting Tour or the garage',()=>{
  const p=defaults();p.credits=0;p.selectedRegion=5;p.owned.push('volt');p.selected='volt';
  p.upgrades.volt=emptyUpgrades();p.upgrades.viper.engine=8;
  p.sectors.ice={time:7.1,split:4};p.tour[0].events=[1,2,0];
  const before=structuredClone(p);
  const first=drive(0).rally!,second=drive(1).rally!,last=drive(2,true).rally!;
  recordLeg(p,second);assert.deepEqual(p,before);
  recordLeg(p,first);recordLeg(p,first);
  assert.equal(p.cup.current.length,1);assert.equal(nextDouble(p.cup.current),'choice');
  const loaded=validateProfile(p);
  assert.deepEqual(loaded,p);recordLeg(loaded,second);
  assert.equal(nextDouble(loaded.cup.current),'forced');
  const restored=parseBackup(JSON.stringify(exportBackup(loaded))).profile;
  assert.deepEqual(restored,loaded);
  recordLeg(restored,drive(2,false).rally!);assert.deepEqual(restored,loaded);
  recordLeg(restored,last);recordLeg(restored,last);
  assert.deepEqual(restored,{...before,credits:800,cup:{current:[],best:[first.result,second.result,last.result]}});
  assert.equal(total(restored.cup.best).points,80);
  assert.deepEqual(parseBackup(JSON.stringify(exportBackup(restored))).profile,restored);
});

test('points outrank elapsed time, ties prefer the quicker series, and replays never pay twice',()=>{
  const p=defaults();
  function play(boostAt:number,doubleAt:number){
    recordLeg(p,drive(0,doubleAt===0,{[boostAt]:'boost'}).rally!);
    assert.equal(nextDouble(p.cup.current),doubleAt===0?'used':'choice');
    if(doubleAt===0)recordLeg(p,drive(1,true).rally!);
    assert.equal(p.cup.current.length,1);
    for(let i=1;i<3;i++)recordLeg(p,drive(i,doubleAt===i).rally!);
    assert.equal(p.credits,3300);
    return total(p.cup.best);
  }
  const early=play(8,0);assert.equal(early.points,68);
  const saved=play(8,1);assert.equal(saved.points,74);
  const perfect=play(28,2);assert.equal(perfect.points,80);assert(perfect.time>saved.time);
  const faster=play(24,1);assert(faster.time<perfect.time);
  assert.deepEqual(play(28,2),faster);
  assert.deepEqual(play(8,0),faster);
});

test('v1 saves without a cup migrate and malformed checkpoints cannot inject stage scores or multipliers',()=>{
  const p=defaults(),legacy=exportBackup(p);
  delete (legacy.profile as Partial<typeof p>).cup;
  assert.deepEqual(parseBackup(JSON.stringify(legacy)).profile,p);
  const one=drive(0,true).rally!.result!,two=drive(1).rally!.result!,three=drive(2).rally!.result!;
  const best=[one,two,three];
  for(const current of [[two],[one,one],[one,{...two,double:true}],best,[null],[{...one,time:NaN}],
    [{...one,reading:200}],[{...one,split:one.time}],[{...one,double:'yes'}]]){
    assert.deepEqual(validateCup({current,best}),{current:[],best});
  }
  assert.deepEqual(validateCup({current:[{...one,points:5000}],best:[one,two]}),{current:[one],best:[]});
  assert.deepEqual(validateCup({best:[{...one,double:false},two,three]}),freshCup());
});
