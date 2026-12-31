import test from 'node:test';
import assert from 'node:assert/strict';
import {Race} from '../src/race.ts';
import {emptyUpgrades,STEP} from '../src/data.ts';
import {barrierContact} from '../src/physics.ts';

type Kind='rear'|'head'|'cross';
function scenario(kind:Kind){
  const race=new Race('viper',emptyUpgrades(),'classic',17,8,4),traffic=race.traffic!,r=race.player,b=r.body;
  for(const other of race.racers.slice(1))other.finished=999;
  const car=kind==='cross'?traffic.cars[0]:traffic.lanes.find(c=>kind==='rear'?c.speed>0:c.speed<0)!;
  race.time='point'in car?car.point.first:car.route.first;
  traffic.sync(race.time);
  const heading=kind==='rear'?car.heading:kind==='head'?car.heading+Math.PI:car.heading+Math.PI/2;
  const fx=Math.cos(heading),fy=Math.sin(heading),sx=-fy,sy=fx;
  const half=(kind==='cross'?car.width:car.length)/2+b.spec.length/2;
  r.s='point'in car?car.point.s:car.s;
  const place=(from:number,to:number,speed:number,offset=0,lateral=0)=>{
    Object.assign(b,{x:car.x+to*fx+offset*sx,y:car.y+to*fy+offset*sy,px:car.x+from*fx+offset*sx,py:car.y+from*fy+offset*sy,heading,previousHeading:heading,vx:fx*speed+sx*lateral,vy:fy*speed+sy*lateral,forwardSpeed:speed,lateralSpeed:lateral,invincible:0});
  };
  const along=()=>((b.x-car.x)*fx+(b.y-car.y)*fy);
  const speed=()=>b.vx*fx+b.vy*fy;
  const collisions=()=>race.events.filter(e=>e.type==='collision'&&e.racer===r.id);
  return {race,traffic,r,b,car,half,place,along,speed,collisions,fx,fy};
}

test('rear-end, head-on and cross-traffic resolve swept high-speed pass-through and separate actual rectangles',()=>{
  for(const k of ['rear','head','cross'] as const){
    const a=scenario(k); const {b,half,traffic,race,place,along,speed,collisions,car}=a;
    place(-half-80,half+80,760);b.boosting=true;
    assert.equal(barrierContact(b,car),null,'endpoint beyond civilian');
    traffic.update(race);
    assert(along()<=-half+1.2,k+' must remain on entry side');
    assert.equal(barrierContact(b,car),null,k+' must separate');
    assert(speed()<600,k+' materially slows at nitro speed');
    assert(b.hp<115,k+' damage');
    assert.equal(collisions().length,1);assert.equal(collisions()[0].impactKind,'traffic');
    assert(Number.isFinite(collisions()[0].value));assert(collisions()[0].value>200);
  }
});
test('relative normal severity gives head-on stronger impact than equal-speed rear-end',()=>{
  const cases=(kind:'rear'|'head')=>{const a=scenario(kind);a.place(-a.half-5,-a.half+5,450);a.traffic.update(a.race);
    return {loss:115-a.b.hp,slow:450-a.speed(),impact:a.collisions()[0]?.value??0};};
  const rear=cases('rear'),head=cases('head');
  assert(rear.loss>0&&head.loss>0);assert(head.impact>rear.impact+100);
  assert(head.slow>=rear.slow);
});
test('successive contact is solid without repeated damage/notice; after separation another hit can damage again',()=>{
  const a=scenario('rear');
  a.place(-a.half-4,-a.half+3,420);a.traffic.update(a.race);
  const hp=a.b.hp;assert(hp<115);assert.equal(a.collisions().length,1);
  for(let i=0;i<120;i++){a.race.time+=STEP;a.place(-a.half-1,-a.half+2,340);a.traffic.update(a.race);assert.equal(barrierContact(a.b,a.car),null);}
  assert.equal(a.b.hp,hp);assert.equal(a.collisions().length,1);
  for(let i=0;i<180;i++){a.race.time+=STEP;a.place(-a.half-140,-a.half-145,-100);a.traffic.update(a.race);}
  a.place(-a.half-5,-a.half+4,440);a.traffic.update(a.race);
  assert(a.b.hp<hp);assert.equal(a.collisions().length,2);
});
test('shielded overlap remains physically solid, while clean adjacent passes and airborne vehicles are unaffected',()=>{
  for(const kind of ['rear','head','cross'] as const){
    const a=scenario(kind);a.b.shieldTime=1;a.place(-a.half-5,-a.half+5,440);a.traffic.update(a.race);
    assert.equal(a.b.hp,115);assert.equal(barrierContact(a.b,a.car),null);assert(a.speed()<440);
    const clear=scenario(kind);clear.place(-clear.half-30,clear.half+30,440,200);clear.traffic.update(clear.race);assert.equal(clear.b.hp,115);assert.equal(clear.collisions().length,0);assert(Math.abs(clear.speed()-440)<1e-6);
    const airborne=scenario(kind);airborne.b.z=30;airborne.place(-airborne.half-30,airborne.half+30,440);airborne.traffic.update(airborne.race);assert.equal(airborne.b.hp,115);assert.equal(airborne.collisions().length,0);assert(airborne.along()>0);
  }
});
test('glancing head-on-side swipe is less severe than full frontal hit and allows tangent motion',()=>{
  const frontal=scenario('head');frontal.place(-frontal.half-8,-frontal.half+8,500);frontal.traffic.update(frontal.race);
  const side=scenario('head');const gap=(side.car.width+side.b.spec.width)/2;
  side.place(-25,-18,500,gap-2,-45);side.traffic.update(side.race);
  assert.equal(barrierContact(side.b,side.car),null);
  assert(side.speed()>frontal.speed()+100);assert(115-side.b.hp<115-frontal.b.hp);
});
test('network traffic impact carries finite outward normal and rejects corrupted feedback metadata', async()=>{
  const {networkRace,snapshot,validSnapshot}=await import('../src/net-state.ts');
  const race=networkRace(['a','b'].map(peer=>({peer,ready:true,car:'viper'})),'a',17,4);
  const event={type:'collision' as const,racer:0,x:1,y:2,value:500,impactKind:'traffic' as const,normalX:-1,normalY:0,impactHeavy:true};
  const wire=snapshot(race,1,[event]);assert(validSnapshot(wire));
  for(const bad of [{normalX:NaN},{normalY:8},{impactHeavy:'bus'},{impactKind:'other'},{type:'lap'}]){
    const broken=structuredClone(wire);Object.assign(broken.events[0],bad);assert.equal(validSnapshot(broken),false,JSON.stringify(bad));
  }
});
test('same vehicle hull: inbound civilian produces higher closing speed than overtaking, with an outward unit normal',async()=>{
  const {resolveTrafficContact}=await import('../src/traffic-contact.ts');
  const {createBody}=await import('../src/physics.ts');
  const {CARS}=await import('../src/data.ts');
  const compare=(vx:number)=>{const b=createBody(CARS[0],emptyUpgrades(),-72,0,0);Object.assign(b,{px:-110,py:0,vx:450,vy:0});const c={x:0,y:0,px:-vx*STEP,py:0,heading:0,length:74,width:37,vx,vy:0,bus:false};const hit=resolveTrafficContact(b,c);assert(hit);assert(Math.abs(Math.hypot(hit.nx,hit.ny)-1)<1e-6);assert(hit.nx<-.99);assert(!barrierContact(b,c));return {closing:hit.speed,remaining:b.vx};};
  const overtaking=compare(110),headOn=compare(-110);assert(headOn.closing>overtaking.closing+200);assert(headOn.remaining<overtaking.remaining);
});
test('armor scales damage to 30%, shield or invincibility expiration never creates delayed damage during the same encounter',()=>{
  const damageCase=(armor:boolean)=>{const a=scenario('rear');if(armor)a.b.armorTime=2;a.place(-a.half-5,-a.half+5,450);a.traffic.update(a.race);return 115-a.b.hp;};
  const ordinary=damageCase(false),armored=damageCase(true);assert(ordinary>0);assert(Math.abs(armored-.3*ordinary)<1e-6);
  for(const protection of ['shieldTime','invincible'] as const){
    const a=scenario('rear');a.place(-a.half-5,-a.half+5,450);a.b[protection]=1;a.traffic.update(a.race);assert.equal(a.b.hp,115);
    a.b[protection]=0;
    for(let i=0;i<120;i++){a.race.time+=STEP;a.place(-a.half-1,-a.half+2,350);a.traffic.update(a.race);assert.equal(a.b.hp,115);}
    assert.equal(a.collisions().length,1);
  }
});
test('very low relative speed while following or being caught by civilian is safe, but the hull still cannot overlap',()=>{
  for(const delta of [-12,8]){
    const a=scenario('rear');a.place(-a.half-2,-a.half+2,a.car.speed+delta);a.traffic.update(a.race);
    assert.equal(a.b.hp,115);assert.equal(a.collisions().length,0);assert.equal(barrierContact(a.b,a.car),null);
  }
});
