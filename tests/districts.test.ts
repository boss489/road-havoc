import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Race} from '../src/race.ts';
import {emptyUpgrades,STEP, type Mode} from '../src/data.ts';
import {applySnapshot,networkRace,snapshot,validSnapshot,NET_VERSION} from '../src/net-state.ts';
import {CIRCUITS} from '../src/circuits.ts';
import {defaults,validateProfile,nextTour,tourPoints,bossPrize} from '../src/storage.ts';
import {crossingNow} from '../src/traffic.ts';

const race=(region=2,mode:Mode='classic',seed=17)=>new Race('viper',emptyUpgrades(),mode,seed,8,region);
test('Only the four public road events have traffic, never a trial, boss, lesson or volcano',()=>{
  for(let i=0;i<11;i++){
    for(const mode of ['classic','combat','time','boss'] as const){
      const r=race(i,mode);
      assert.equal(!!r.traffic,i>=1&&i<=4&&(mode==='classic'||mode==='combat'));
      assert.equal(!!r.rockfall,i===10);
    }
  }
  assert(!Race.lesson().traffic);
});
test('All junctions are wide, away from the starting grid, pickups, ramps and sharp bends',()=>{
  let n=0;
  for(const i of [1,2,3,4]){
    const r=race(i),t=r.track;
    for(const v of r.traffic!.cars){
      n++;const j=v.point,p=t.at(j.s);
      assert(j.s>1500&&j.s<t.shortcutStart-750);
      assert(p.width>=270&&Math.abs(p.curvature)<.001);
      // Account for oblique approaches. Even at the worst car angle, the
      // projected obstacle leaves at least two stock car widths in total.
      const occupied=126*Math.abs(Math.sin(p.heading))+47*Math.abs(Math.cos(p.heading));
      assert(Math.abs(Math.sin(p.heading))>.95&&p.width-occupied>2*r.player.body.spec.width+60);
      assert(r.pickups.every(a=>Math.abs(a.s-j.s)>190));
      assert(Math.min(j.east-j.x,j.x-j.west)>j.width*.5+250);
    }
  }
  assert.equal(n,6);
});
test('Periodic traffic stays fixed in world space, swaps lane and vehicle beyond the junction and freezes on pause',()=>{
  const r=race(),traffic=r.traffic!,c=traffic.cars[0],j=c.point;
  traffic.sync(j.first-2.3);assert(traffic.ahead(j.s-950));assert(!crossingNow(c));
  traffic.sync(j.first);assert(c.bus&&c.speed>0&&crossingNow(c));
  assert(Math.abs(c.x-j.x)<1);
  const current=structuredClone(c);
  r.paused=true;r.player.body.x+=540;
  for(let i=0;i<80;i++)r.update();
  assert.deepEqual(c,current);
  traffic.sync(j.first+7);assert(!c.visible&&!crossingNow(c));
  traffic.sync(j.first+14);assert(!c.bus&&c.speed<0&&Math.abs(c.speed)>current.speed&&c.y!==current.y);
  traffic.sync(j.first+28);assert(c.bus&&c.speed>0);
  assert.equal(race().traffic!.cars[0].hit,0);
});
test('Vehicle rectangles inflict a single glancing hit and respect a shield, armor, jumps and resets',()=>{
  for(const region of [2,4])for(const state of ['outside','inside','shield','reset','jump','armor','wreck','finished']){
    const r=race(region),b=r.player.body,t=r.traffic!,c=t.cars[0];
    r.time=c.point.first;t.sync(r.time);
    b.invincible=0;
    if(state==='reset')r.reset(r.player);
    if(state==='shield')b.shieldTime=1;
    if(state==='armor')b.armorTime=1;
    if(state==='jump')b.z=22;
    if(state==='wreck')r.player.destroyed=1;
    if(state==='finished')r.player.finished=28;
    Object.assign(b,{x:c.x+(c.length+b.spec.width)/2+(state==='outside'?.01:-.01),y:c.y,heading:-Math.PI/2,vy:-450,forwardSpeed:450});
    const expected=state==='inside'||state==='armor',power=region===2?19:12;
    t.update(r);t.update(r);
    assert.equal(b.hp,115-(expected?power*(state==='armor'?.3:1):0));
    assert.equal(b.forwardSpeed,450*(expected?(c.bus?.64:.76):1));
    assert.equal(r.player.hits,Number(expected));
    assert.equal(r.events.filter(e=>e.type==='collision').length,Number(expected));
    if(state==='shield'){b.shieldTime=0;t.update(r);assert.equal(b.hp,115);}
  }
});
test('Stock VIPER steering avoids both bus and sedan from a normal start',()=>{
  for(const region of [2,4])for(const dodge of [false,true]){
    const r=race(region),b=r.player.body,dir=region===2?-1:1;
    while(r.time<5.4){
      r.player.input.throttle=1;
      r.player.input.steer=dodge?dir*(r.time>3&&r.time<3.3?1:r.time>3.86&&r.time<4.16?-1:0):0;
      r.update();
    }
    assert.equal(r.traffic!.cars[0].hit&1,Number(!dodge));
    assert.equal(b.hp,dodge?115:region===2?96:103);
    assert(r.player.s>r.traffic!.cars[0].point.s+b.spec.length/2);
  }
});
test('v7 derives identical traffic from each host sample, including after a missed snapshot',()=>{
  assert.equal(NET_VERSION,7);
  const members=['a','b'].map(peer=>({peer,ready:true,car:'viper'}));
  for(const region of [1,2,3,4]){
    const h=networkRace(members,'a',121,region),g=networkRace(members,'b',121,region);
    h.paused=false;
    for(const time of [2.9,4.7,5.2,15,19.1,34]){
      while(h.time<time)h.update(STEP);
      const s=snapshot(h,1,h.events.splice(0).slice(-60));
      assert(validSnapshot(s));applySnapshot(g,s);
      const geometry=(r:Race)=>r.traffic!.cars.map(({hit,...visible})=>visible);
      assert.deepEqual(geometry(h),geometry(g));
      assert(Math.abs(g.player.body.hp-h.racers[1].body.hp)<.001);
    }
  }
});
test('v4 keeps previous v1, v2 and v3 records, world title and reward ownership on repeated load',()=>{
  const p=defaults();p.owned.push('bulldog');p.credits=45678;
  for(const [i,t] of p.tour.entries()){
    Object.assign(t,{events:[1,1,1],boss:i<10,best:40+i});
    if(i>0&&i<=4)Object.assign(t,{layoutVersion:3,previousBest:55,archivedBests:{1:61,2:55}});
  }
  const a=validateProfile(p),b=validateProfile(a);
  assert.deepEqual(a,b);
  assert(nextTour(b).complete&&tourPoints(b)===1050&&!bossPrize(b,0));
  assert.equal(b.credits,p.credits);assert.deepEqual(b.owned,p.owned);
  for(const [i,t] of b.tour.entries()){
    if(i>0&&i<=4){
      assert.equal(CIRCUITS[i].layoutVersion,4);assert.equal(t.best,0);
      assert.deepEqual(t.archivedBests,{1:61,2:55,3:40+i});
    }else assert.deepEqual(t,p.tour[i]);
  }
});
