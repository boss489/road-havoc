import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyUpgrades,STEP,type Mode} from '../src/data.ts';
import {Race} from '../src/race.ts';
import {networkRace} from '../src/net-state.ts';
import {patrolRoute} from './patrol-route.ts';
import {barrierContact} from '../src/physics.ts';

const single=(i=6,mode:Mode='classic')=>new Race('viper',emptyUpgrades(),mode,17,1,i);

test('10 additional lanes have an open passing side, clear sight and separation from track features',()=>{
  let total=0;
  for(const i of [0,5,6,7,8,9]){
    const r=single(i),t=r.track,traffic=r.traffic!;
    assert.equal(traffic.cars.length,i===6?1:0);
    total+=traffic.lanes.length;
    for(const c of traffic.lanes){
      const {first}=c.route;
      for(let n=0;n<=100;n++){
        traffic.sync(first+(n/100-.5)*c.duration);
        const p=t.at(c.s);
        assert(p.s>=1500&&Math.abs(p.curvature)<.0021&&p.width>=230);
        assert(!['water','ice'].includes(t.material(c.s)));
        assert(p.width/2+Math.abs(c.offset)-c.width/2>130);
        assert(r.pickups.every(x=>Math.hypot(c.x-x.x,c.y-x.y)>150));
        assert(r.hazards.every(x=>Math.hypot(c.x-x.x,c.y-x.y)>155));
        assert(t.shortcut.every(x=>Math.hypot(c.x-x.x,c.y-x.y)>450));
        assert(!r.patrol||Math.abs(c.s-r.patrol.site.s)>1600);
      }
    }
  }
  assert.equal(total,10);
});

test('Walkers and patrols only exist in local urban classic and combat',()=>{
  for(let i=0;i<=10;i++){
    for(const mode of ['classic','combat','time','boss'] as const){
      const allowed=(i===1||i===6)&&(mode==='classic'||mode==='combat');
      assert.equal(!!single(i,mode).patrol,allowed);
    }
    const online=networkRace([{peer:'p',ready:true,car:'viper'}],'p',17,i);
    assert(!online.patrol);
    assert.equal(!!online.traffic,i!==10);
  }
  assert(!Race.lesson().patrol);
});

// Isolate each body/curb boundary without running unrelated combat or AI.
function encounter(speed=410,offset=0,mode:Mode='classic'){
  const r=single(6,mode),w=r.patrol!,p=r.player,b=p.body;
  r.countdown=0;r.time=7.6;
  const {x,y,heading,s}=w.site;
  p.s=p.progress=p.previousS=s;
  Object.assign(b,{x:x-Math.sin(heading)*offset,y:y+Math.cos(heading)*offset,
    heading,vx:speed*Math.cos(heading),vy:speed*Math.sin(heading),forwardSpeed:speed,invincible:0});
  return r;
}
function advance(r:Race,n:number){
  for(let i=0;i<n;i++){r.time+=STEP;r.patrol!.update(r,STEP);}
}
test('Both zebra signals precede the first step and the AI plans a clear side',()=>{
  for(const i of [1,6]){
    const r=single(i),w=r.patrol!,s=w.site.s,first=i===1?23.7:7.6;
    r.time=first-5.7;w.update(r,STEP);
    assert(w.approaching(s-1400)&&!w.walking);
    assert((w.avoid(s-560,500)??0)>0);
    assert(!w.approaching(s-1550));
    advance(r,276);assert(w.walking&&w.signal);
    assert(Math.abs(w.site.curvature)<.0005);
    assert(r.traffic!.cars.every(c=>Math.abs(c.point.s-s)>1100));
    assert(r.pickups.every(p=>Math.abs(p.s-s)>600));
  }
});
test('Clear lane, stationary yielding, airborne and recovery are safe at a crossing',()=>{
  for(const r of [encounter(420,32),encounter(0),encounter(),encounter()]){
    const b=r.player.body;
    if(b.forwardSpeed===410){
      b.z=23;r.patrol!.update(r,STEP);
      b.z=0;b.invincible=1;
    }
    r.patrol!.update(r,STEP);assert.equal(r.patrol!.phase,'idle');
    assert.equal(b.hp,b.maxHp);
  }
});
test('One contact gives way immediately without damage, inventory changes, rewards or a second call',()=>{
  for(const mode of ['classic','combat'] as const){
    const r=encounter(410,27,mode),w=r.patrol!,p=r.player;
    p.item='shield';
    const before=structuredClone(p);
    w.update(r,STEP);
    assert.equal(w.phase,'dispatch');assert(!w.signal);
    assert(!barrierContact(p.body,w.person));
    assert.deepEqual(p,before);assert(!r.events.length);
    const pos=w.unit.s;
    advance(r,60);
    assert(w.unit.s>pos&&w.unit.s<=p.s-92);
    assert.equal(w.phase,'dispatch');
    advance(r,50);assert.equal(w.phase,'chase');
    assert.deepEqual(p,before);
    w.reset();advance(r,10);assert.equal(w.phase,'idle');
  }
});
test('Patrol follows continuously, needs proximity, penalizes once, then releases',()=>{
  const r=encounter(),w=r.patrol!,b=r.player.body;w.update(r,STEP);
  for(let i=0;i<310;i++){
    const {x,y}=w.unit;
    advance(r,1);
    assert(Math.hypot(w.unit.x-x,w.unit.y-y)<6);
  }
  assert.equal(w.phase,'chase');assert(w.heat>.3&&w.heat<1);
  const during=structuredClone(w);
  r.paused=true;for(let i=0;i<200;i++)r.update();
  assert.deepEqual(structuredClone(w),during);
  r.paused=false;advance(r,130);
  assert.equal(w.phase,'caught');assert(b.forwardSpeed<226);
  assert.equal(b.hp,b.maxHp);assert.equal(r.player.hits,0);
  advance(r,230);assert.equal(w.phase,'clear');assert.equal(w.unit.opacity,0);
  const speed=b.forwardSpeed;
  advance(r,205);assert.equal(w.phase,'idle');assert.equal(b.forwardSpeed,speed);
});
test('Sustained separation ends pursuit without capture or extra scoring',()=>{
  const r=encounter(),w=r.patrol!,b=r.player.body;
  w.update(r,STEP);
  for(let i=0;i<260;i++){
    const q=r.track.at(r.player.s+750*STEP);
    r.player.s=q.s;b.x=q.x;b.y=q.y;
    advance(r,1);
  }
  assert.equal(w.phase,'clear');assert.equal(w.heat,0);assert.equal(b.forwardSpeed,410);
  assert.equal(r.player.kills,0);assert.equal(r.player.nearMisses,0);
});
test('Recovery, new race, wreck and finish clear every active patrol indicator',()=>{
  for(const end of ['reset','wreck','finish']){
    const r=encounter(),w=r.patrol!;
    advance(r,125);assert(w.pursuing&&w.unit.opacity>0);
    if(end==='reset')r.reset(r.player);
    if(end==='wreck'){r.player.destroyed=1;advance(r,1);}
    if(end==='finish')r.finish();
    assert(!w.pursuing&&!w.signal&&!w.message&&!w.heat&&!w.unit.opacity);
  }
  assert.equal(single().patrol!.phase,'idle');
});

test('Rain City replay reaches the crosswalk after the bus and separates yielding, capture and escape',()=>{
  for(const scenario of ['avoid','catch','escape']){
    const route=patrolRoute(scenario);
    const r=new Race('viper',emptyUpgrades(),scenario==='escape'?'combat':'classic',17,8,6);
    const w=r.patrol!,input=r.player.input;
    const phases=new Set<string>();
    input.throttle=1;
    for(let t=-30;t<=route.end;t++){
      // RoadScene uses 16.67 ms on the first frame, then the replay advances 100 ms.
      for(let frame=0;frame<(t===-30?2:12);frame++)r.update();
      phases.add(w.phase);
      if(t===59){
        assert(r.traffic!.ahead(r.player.s)?.bus);
        assert(!w.approaching(r.player.s));
      }
      if(t===200)assert(w.approaching(r.player.s));
      if(t===218){
        assert.equal(w.phase,scenario==='avoid'?'idle':'dispatch');
        assert.equal(r.player.body.hp,r.player.body.maxHp);
      }
      if(route.controls.has(t))input.steer=route.controls.get(t)!;
      if(route.brake.has(t)){
        input.brake=route.brake.get(t)!;
        input.throttle=input.brake?-1:1;
      }
      if(route.boost.includes(t))input.boost=!input.boost;
      input.item=t===route.item;
    }
    assert(r.player.s>w.site.s);
    assert.equal(phases.has('chase'),scenario!=='avoid');
    assert.equal(phases.has('caught'),scenario==='catch');
    assert.equal(phases.has('clear'),scenario!=='avoid');
  }
});
