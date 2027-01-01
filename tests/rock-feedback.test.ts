import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP,emptyUpgrades } from '../src/data.ts';
import { Race } from '../src/race.ts';
import { rockAdvice,ROCK_RADIUS } from '../src/rockfall.ts';
const trial=()=>new Race('viper',emptyUpgrades(),'time',1,1,10);
test('Rock advice tracks safe lane, imminent impact and road direction without changing the disk',()=>{
  const r=trial(),k=r.rockfall!,site=k.sites[0],p=r.track.at(site.s-200),b=r.player.body;
  const lane=(lateral:number)=>{Object.assign(b,{x:p.x-Math.sin(p.heading)*lateral,y:p.y+Math.cos(p.heading)*lateral,heading:p.heading,forwardSpeed:300});};
  k.sync(270*STEP);lane(40);
  let cue=rockAdvice(r.track,site,b,p.s);
  assert(!cue.clear&&!cue.urgent);assert.match(cue.text,/오른쪽 낙석 2.5초 · ← 회피/);
  lane(-80);cue=rockAdvice(r.track,site,b,p.s);assert(cue.clear);assert.match(cue.text,/← 유지/);
  k.sync(474*STEP);cue=rockAdvice(r.track,site,b,p.s);assert(cue.urgent&&cue.clear);
  b.heading+=Math.PI;assert(!rockAdvice(r.track,site,b,p.s).clear);
  lane(-400);assert(!rockAdvice(r.track,site,b,p.s).clear);assert.match(rockAdvice(r.track,site,b,p.s).text,/도로 복귀/);
  const left=k.sites[1],q=r.track.at(left.s-200);
  Object.assign(b,{x:q.x-Math.sin(q.heading)*80,y:q.y+Math.cos(q.heading)*80,heading:q.heading});
  assert.match(rockAdvice(r.track,left,b,q.s).text,/왼쪽 낙석 .*→ 유지/);
});
function impact(distance:number,far=false){
  const r=trial(),k=r.rockfall!,site=k.sites[0],b=r.player.body;
  r.player.s=far?site.s-1000:site.s;
  Object.assign(b,{x:site.x+distance,y:site.y,forwardSpeed:350,vx:350,vy:0,invincible:0});
  k.sync(569*STEP);r.time=570*STEP;
  return r;
}
test('A genuine nearby safe pass produces exactly one positive cue, no new reward',()=>{
  const r=impact(ROCK_RADIUS+20),b=r.player.body,old={hp:b.hp,nitro:b.nitro,near:r.player.nearMisses,hits:r.player.hits};
  r.rockfall!.update(r);r.rockfall!.update(r);
  assert.equal(r.events.filter(e=>e.text==='화산암 회피 성공').length,1);
  assert.deepEqual({hp:b.hp,nitro:b.nitro,near:r.player.nearMisses,hits:r.player.hits},old);
});
test('No false celebration for a remote, stationary, or damaged racer; shield is distinct',()=>{
  const cases=[impact(ROCK_RADIUS+262),impact(ROCK_RADIUS+20,true),impact(ROCK_RADIUS+20),impact(0),impact(0)];
  cases[2].player.body.forwardSpeed=0;cases[4].player.body.shieldTime=1;
  cases.forEach(r=>r.rockfall!.update(r));
  for(const r of cases)assert(!r.events.some(e=>e.text==='화산암 회피 성공'));
  assert.equal(cases[3].player.body.hp,89);
  assert(cases[3].events.some(e=>e.text==='화산암 피격'));
  assert.equal(cases[4].player.body.hp,115);
  assert(cases[4].events.some(e=>e.text==='보호막으로 낙석 방어'));
  assert.equal(cases[4].player.nearMisses,0);
});
