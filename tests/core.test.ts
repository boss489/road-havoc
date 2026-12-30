import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, STEP, emptyUpgrades, tuned, PARTS, ITEMS } from '../src/data.ts';
import { createBody, neutralInput, stepBody, obbContact, resolveCollision, sweptContact, damage } from '../src/physics.ts';
import { Race } from '../src/race.ts';
import { track } from '../src/track.ts';
import { defaults, validateProfile } from '../src/storage.ts';
test('Tap to Steer is the default without replacing saved steering preferences',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
  try{
    Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:(query:string)=>({matches:query==='(pointer: coarse)'})});
    assert.equal(defaults().settings.controls,'buttons');
    assert.equal(validateProfile({settings:{controls:'invalid'}}).settings.controls,'buttons');
    for(const controls of ['buttons','drag','joystick'])assert.equal(validateProfile({settings:{controls}}).settings.controls,controls);
    Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:false})});
    assert.equal(defaults().settings.controls,'buttons');
    assert.equal(validateProfile({settings:{controls:'joystick'}}).settings.controls,'joystick');
    Reflect.deleteProperty(globalThis,'matchMedia');
    assert.equal(defaults().settings.controls,'buttons');
  }finally{if(original)Object.defineProperty(globalThis,'matchMedia',original);else Reflect.deleteProperty(globalThis,'matchMedia');}
});
test('Missing or malformed steering falls back independently of other saved preferences',()=>{
  const settings={...defaults().settings,music:false,volume:.35,autoThrottle:false,controlHeight:45,quality:'low'};
  const {controls,...rest}=settings;
  assert.equal(controls,'buttons');
  for(const saved of [rest,...[null,'unknown',['drag'],['joystick'],{toString:null}].map(controls=>({...rest,controls}))]){
    const profile=validateProfile({credits:9200,settings:saved});
    assert.deepEqual(profile.settings,settings);
    assert.equal(profile.credits,9200);
  }
});
test('Acceleration, brake and nitro change velocity without changing mass',()=>{
  const a=createBody(CARS[0],emptyUpgrades(),0,0,0),b=createBody(CARS[0],emptyUpgrades(),0,0,0),input={...neutralInput(),throttle:1};
  for(let i=0;i<720;i++){stepBody(a,input,STEP,1,0);stepBody(b,{...input,boost:true},STEP,1,0);}assert(b.x>a.x*1.15);assert(b.nitro<a.nitro);
  const speed=a.forwardSpeed;for(let i=0;i<180;i++)stepBody(a,{...neutralInput(),brake:true},STEP,1,0);assert(a.forwardSpeed<speed*.2);
});
test('Brake overrides automatic throttle and nitro, and holds a stationary car still',()=>{
  for(const initialSpeed of [0,350]){
    const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=initialSpeed;const nitro=b.nitro;
    for(let i=0;i<360;i++)stepBody(b,{...neutralInput(),throttle:1,brake:true,boost:true},STEP,1,0);
    const stopped=b.x;
    for(let i=0;i<120;i++)stepBody(b,{...neutralInput(),throttle:1,brake:true,boost:true},STEP,1,0);
    assert.equal(b.forwardSpeed,0);assert.equal(b.x,stopped);assert.equal(b.nitro,nitro);assert.equal(b.boosting,false);
    if(initialSpeed===0)assert.equal(b.x,0);
  }
});
test('Releasing and reversing steering responds without a second long rotation delay',()=>{
  for(const speed of [100,300,500])for(const next of [0,-1]){
    const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=speed;
    for(let i=0;i<60;i++)stepBody(b,{...neutralInput(),throttle:1,steer:1},STEP,1,0);
    const heading=b.heading;
    for(let i=0;i<(next===0?60:18);i++)stepBody(b,{...neutralInput(),throttle:1,steer:next},STEP,1,0);
    if(next===0){assert.ok((b.heading-heading)*180/Math.PI<10,`release at ${speed}`);assert.ok(Math.abs(b.angularVelocity)<.02);}
    else assert.ok(b.angularVelocity<0,`countersteer at ${speed}`);
  }
});
test('Human brake stops first, then reverses slowly; releasing resumes forward without reverse nitro',()=>{
  for(const spec of CARS)for(const surface of [1,.54]){
    const b=createBody(spec,emptyUpgrades(),0,0,0);b.vx=350;
    const reverse={...neutralInput(),throttle:-1,brake:true,boost:true,drift:true},fuel=b.nitro;
    for(let i=0;i<36;i++)stepBody(b,reverse,STEP,surface,0);
    assert(b.forwardSpeed>0);assert.equal(b.reverseTime,0,'No reverse countdown at racing speed');
    for(let i=0;i<480;i++)stepBody(b,reverse,STEP,surface,0);
    assert(b.forwardSpeed<-40&&b.forwardSpeed>=-100,spec.id);assert(!b.boosting&&!b.drifting);assert(b.nitro>=fuel);
    assert.equal(b.reverseTime,.4);
    for(let i=0;i<240;i++)stepBody(b,{...neutralInput(),throttle:1},STEP,surface,0);
    assert(b.forwardSpeed>100);assert.equal(b.reverseTime,0);
  }
});
test('Reverse hold cancels on release and reset; reverse steering follows wheel direction',()=>{
  const reverse={...neutralInput(),throttle:-1,brake:true};
  const b=createBody(CARS[0],emptyUpgrades(),0,0,0);
  for(let i=0;i<24;i++)stepBody(b,reverse,STEP,1,0);
  assert.equal(b.x,0);assert(b.reverseTime>0&&b.reverseTime<.4);
  stepBody(b,neutralInput(),STEP,1,0);assert.equal(b.reverseTime,0);
  for(let i=0;i<24;i++)stepBody(b,reverse,STEP,1,0);assert.equal(b.x,0);
  for(let i=0;i<120;i++)stepBody(b,reverse,STEP,1,0);
  for(let i=0;i<60;i++)stepBody(b,{...reverse,steer:1},STEP,1,0);
  assert(b.heading<-.1);assert(b.angularVelocity<0);
  const race=new Race('viper',emptyUpgrades(),'time',42);race.player.body=b;race.reset(race.player);
  assert.equal(b.reverseTime,0);assert.equal(b.forwardSpeed,100);
});
test('Coasting comes to rest without rolling resistance reversing the car',()=>{
  const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=.02;
  for(let i=0;i<120;i++){stepBody(b,neutralInput(),STEP,1,0);assert.ok(b.forwardSpeed>=0);}
  assert.equal(b.forwardSpeed,0);
});
test('Drift separates heading from velocity, charges on curves and recovers grip',()=>{
  const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=370;
  for(let i=0;i<200;i++)stepBody(b,{...neutralInput(),throttle:1,steer:.5,drift:true},STEP,1,.003);
  assert(Math.abs(b.driftAngle)>.2);assert(b.driftCharge>.5);assert(b.forwardSpeed>150);
  stepBody(b,{...neutralInput(),throttle:1},STEP,1,0);assert(b.miniBoost>0);
  for(let i=0;i<240;i++)stepBody(b,{...neutralInput(),throttle:1},STEP,1,0);assert(Math.abs(b.lateralSpeed)<10);
});
test('Straight-line weaving cannot farm drift rewards',()=>{
  const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=400;const nitro=b.nitro;
  for(let i=0;i<1000;i++)stepBody(b,{...neutralInput(),throttle:1,steer:Math.sin(i*.025)*.4,drift:i%200<190},STEP,1,0);
  assert.equal(b.driftCharge,0);assert.equal(b.nitro,nitro);
});
test('OBB collisions transfer momentum and heavier vehicles receive less impulse',()=>{
  const a=createBody(CARS[0],emptyUpgrades(),0,0,0),b=createBody(CARS[4],emptyUpgrades(),60,0,0);a.vx=500;a.invincible=b.invincible=0;
  const contact=obbContact(a,b);assert(contact);resolveCollision(a,b,contact);assert(b.vx>0);assert(a.vx<500);assert(a.hp<a.maxHp);assert(b.hp<b.maxHp);
  b.shieldTime=2;const hp=b.hp;damage(b,100);assert.equal(b.hp,hp);
});
test('Upgrades are bounded and invalid persisted ownership/currency is rejected',()=>{
  const p=validateProfile({credits:Infinity,selected:'missing',owned:['viper','bad'],upgrades:{viper:{engine:999,armor:-2}},settings:{volume:5}});
  assert.equal(p.credits,2500);assert.equal(p.selected,'viper');assert.deepEqual(p.owned,['viper']);assert.equal(p.upgrades.viper.engine,10);assert.equal(p.upgrades.viper.armor,0);assert.equal(p.settings.volume,1);
  const u=emptyUpgrades();for(const part of PARTS)u[part]=10;const b=tuned(CARS[0],u);assert(b.hp>CARS[0].hp&&b.speed>CARS[0].speed&&b.grip>CARS[0].grip&&b.nitro>CARS[0].nitro);
});
test('Reverse crossing and teleporting past checkpoints cannot finish a lap',()=>{
  const race=new Race('viper',emptyUpgrades(),'time',1),r=race.player;
  r.progress=track.length-10;r.previousS=track.length-10;r.gate=1;
  race.progress(r,10,0,290);assert.equal(r.laps.length,0);assert.equal(r.finished,0);assert(r.progress<track.length/2);
  r.progress=10;r.previousS=10;r.gate=1;race.progress(r,track.length-10,0,290);assert(r.progress<10);assert.equal(r.laps.length,0);
});
test('Repair, EMP, shield and respawn obey combat rules',()=>{
  const race=new Race('viper',emptyUpgrades(),'combat',2),r=race.player;r.body.hp=20;r.item='repair';r.itemCooldown=0;race.useItem(r);assert.equal(r.body.hp,85);assert.equal(r.item,null);
  const enemy=race.racers[1];enemy.body.x=r.body.x+50;enemy.body.y=r.body.y;enemy.body.invincible=0;r.item='emp';r.itemCooldown=0;race.useItem(r);assert(enemy.body.empTime>0);
  r.body.hp=0;race.countdown=0;race.update();assert(r.destroyed>0);for(let i=0;i<300;i++)race.update();assert(r.body.hp>0);assert(r.body.invincible>0);
});
test('Swept OBB catches a vehicle passing completely through another in one step',()=>{
  const a=createBody(CARS[0],emptyUpgrades(),200,0,0),b=createBody(CARS[1],emptyUpgrades(),0,0,0);a.px=-200;
  assert.equal(obbContact(a,b),null);const hit=sweptContact(a,b);assert(hit&&hit.time>0&&hit.time<1);assert(hit.nx>0);
});
test('Every item can be acquired and consumed, and disabled electronics block use',()=>{
  for(const item of ITEMS){const race=new Race('viper',emptyUpgrades(),'combat',3),r=race.player;r.item=item;r.itemCooldown=0;r.body.hp=20;race.useItem(r);assert.equal(r.item,null,item+' should consume its slot');assert(r.itemCooldown>0);if(item==='repair')assert(r.body.hp>20);if(item==='gun')assert(race.projectiles.length>1);if(item==='missile'||item==='multi')assert(race.projectiles.some(p=>p.type==='missile'));if(item==='mine'||item==='oil'||item==='airstrike')assert(race.hazards.some(h=>h.type===item));}
  const race=new Race('viper',emptyUpgrades(),'classic',1),r=race.player;r.item='missile';r.itemCooldown=0;r.body.empTime=2;race.useItem(r);assert.equal(r.item,'missile');assert.equal(race.projectiles.length,0);
});
test('Item effects identify the consumed item exactly once and blocked use emits no effect',()=>{
  for(const item of ITEMS){
    const race=new Race('viper',emptyUpgrades(),'combat',3),r=race.player;
    r.item=item;r.itemCooldown=0;race.useItem(r);race.useItem(r);
    const events=race.events.filter(e=>e.type==='item');
    assert.equal(events.length,1,item);assert.equal(events[0].item,item);assert.equal(events[0].racer,0);assert.ok(events[0].text);
  }
  for(const blocked of ['cooldown','emp','destroyed']){
    const race=new Race('viper',emptyUpgrades(),'classic',1),r=race.player;r.item='shield';r.itemCooldown=blocked==='cooldown'?1:0;r.body.empTime=blocked==='emp'?1:0;r.destroyed=blocked==='destroyed'?1:0;
    race.useItem(r);assert.equal(r.item,'shield');assert.equal(race.events.length,0);
  }
});
test('Collecting a supply capsule reports its awarded item and world position',()=>{
  const race=new Race('viper',emptyUpgrades(),'classic',1),r=race.player,p=race.pickups.find(p=>p.kind==='item')!;
  race.countdown=0;r.body.x=r.body.px=p.x;r.body.y=r.body.py=p.y;r.hint=-1;race.update();
  const event=race.events.find(e=>e.type==='pickup'&&e.racer===0)!;
  assert.ok(r.item);assert.equal(event.item,r.item);assert.equal(event.x,p.x);assert.equal(event.y,p.y);assert.ok(p.cooldown>0);
  race.update();assert.equal(race.events.filter(e=>e.type==='pickup'&&e.racer===0).length,1);
});
test('Boss charge has a warning before its protected boost',()=>{
  const race=new Race('viper',emptyUpgrades(),'boss',8);race.countdown=0;race.playerAutopilot=true;
  while(!race.sunset?.charge&&race.time<7)race.update();assert.equal(race.sunset?.charge?.phase,'warning');assert(race.events.some(e=>e.text==='IRON CHARGE · DODGE'));assert.equal(race.racers[1].body.shieldTime,0);
  for(let tick=0;tick<143;tick++)race.update();
  assert.equal(race.racers[1].body.shieldTime,0);
  race.update();assert(race.racers[1].body.shieldTime>0);assert(race.racers[1].body.boostTime>0);
});
test('A solo time trial completes and records a bounded continuous ghost',()=>{
  const race=new Race('viper',emptyUpgrades(),'time',4);race.playerAutopilot=true;
  while(!race.result&&race.time<240){race.update();race.events.length=0;}
  assert(race.result);assert.equal(race.result.position,1);assert(race.ghostFrames.length>1000&&race.ghostFrames.length<2500);
  assert(race.ghostFrames.every((frame,i)=>frame.every(Number.isFinite)&&(i===0||frame[0]>race.ghostFrames[i-1][0])));
});

test('Nitro surges within one second and respects brake/EMP',()=>{
  for(const car of CARS){
    const make=()=>{const b=createBody(car,emptyUpgrades(),0,0,0);b.vx=400;b.nitro=car.nitro;return b;};
    const normal=make(),nitro=make(),item=make(),disabled=make();item.boostTime=3;disabled.empTime=3;
    const gas={...neutralInput(),throttle:1};
    for(let i=0;i<120;i++){stepBody(normal,gas,STEP,1,0);stepBody(nitro,{...gas,boost:true},STEP,1,0);stepBody(item,gas,STEP,1,0);stepBody(disabled,{...gas,boost:true},STEP,1,0);}
    assert(nitro.forwardSpeed>normal.forwardSpeed*1.35,car.id+' one-second surge');
    assert.equal(item.forwardSpeed,nitro.forwardSpeed);assert.equal(disabled.forwardSpeed,normal.forwardSpeed);
    const speed=nitro.forwardSpeed,fuel=nitro.nitro;stepBody(nitro,{...gas,boost:true,brake:true},STEP,1,0);
    assert(!nitro.boosting&&nitro.forwardSpeed<speed);assert(nitro.nitro>=fuel);
  }
});

test('Releasing nitro lets drag remove excess speed without an instant velocity cut',()=>{
  const b=createBody(CARS[0],emptyUpgrades(),0,0,0);b.vx=820;b.nitro=100;
  stepBody(b,{...neutralInput(),throttle:1,boost:true},STEP,1,0);const speed=b.forwardSpeed,fuel=b.nitro;
  stepBody(b,{...neutralInput(),throttle:1},STEP,1,0);
  assert(!b.boosting&&b.forwardSpeed<speed&&b.forwardSpeed>speed*.99);assert.equal(b.nitro,fuel);
  for(let i=0;i<1200;i++)stepBody(b,{...neutralInput(),throttle:1},STEP,1,0);
  assert(b.forwardSpeed<b.spec.speed*1.09);
});
