import test from 'node:test';
import assert from 'node:assert/strict';
import {CARS,emptyUpgrades,STEP} from '../src/data.ts';
import {barrierContact,createBody} from '../src/physics.ts';
import {Race} from '../src/race.ts';
import {track} from '../src/track.ts';

test('Angled stock cars stop at the visible rail at boosted speed, retaining their tangential momentum',()=>{
  const rail=track.barriers[7],nx=-Math.sin(rail.heading),ny=Math.cos(rail.heading);
  for(const car of CARS)for(const angle of [Math.PI/6,Math.PI/4,Math.PI/2]){
    const race=new Race(car.id,emptyUpgrades(),'time',1),r=race.player;
    const b=r.body=createBody(car,emptyUpgrades(),rail.x-nx*110,rail.y-ny*110,rail.heading+angle);
    b.invincible=0;b.vx=Math.cos(b.heading)*900;b.vy=Math.sin(b.heading)*900;
    race.countdown=0;
    for(let i=0;i<45;i++){
      race.update(STEP);
      assert.equal(barrierContact(b,rail),null,car.id+' overlapping guardrail');
      assert((b.x-rail.x)*nx+(b.y-rail.y)*ny<0,car.id+' crossed guardrail');
    }
    assert(r.hits>0,car.id+' must collide');assert(b.hp<b.maxHp);
    if(angle<Math.PI/2)assert(b.vx*Math.cos(rail.heading)+b.vy*Math.sin(rail.heading)>100,'glancing contact must not glue the car to the rail');
  }
});

test('Guardrail contact uses finite endpoints and permits airborne clearance',()=>{
  const rail={x:0,y:0,heading:0,length:200,width:5.6},b=createBody(CARS[0],emptyUpgrades(),0,20,0);
  assert(barrierContact(b,rail));b.z=6;b.jumpCooldown=.4;assert(barrierContact(b,rail),'A low road hop cannot pass through a guardrail');b.z=10;b.jumpCooldown=2;assert.equal(barrierContact(b,rail),null);
  b.z=0;b.x=150;assert.equal(barrierContact(b,rail),null,'no invisible wall beyond the opening');
});

test('Every fence joint is closed except the four ends bordering the shortcut mouths',()=>{
  const endpoints=track.barriers.flatMap((r,index)=>[-1,1].map(side=>({index,x:r.x+Math.cos(r.heading)*r.length/2*side,y:r.y+Math.sin(r.heading)*r.length/2*side})));
  const open=endpoints.filter(p=>!endpoints.some(q=>p.index!==q.index&&Math.hypot(p.x-q.x,p.y-q.y)<1e-6));
  assert.equal(open.length,4,'Only the two intentional shortcut openings have free ends');
  const a=track.shortcut[0],b=track.shortcut.at(-1)!,length=Math.hypot(b.x-a.x,b.y-a.y),tx=(b.x-a.x)/length,ty=(b.y-a.y)/length;
  for(const p of open){
    const along=(p.x-a.x)*tx+(p.y-a.y)*ty,across=-(p.x-a.x)*ty+(p.y-a.y)*tx;
    assert(along>0&&along<length);
    assert(Math.abs(Math.abs(across)-(a.width/2+29))<1e-6,'Fence ends meet the shortcut verge');
  }
});

test('All cars can use the full shortcut lane without a fence across the ramp or exit',()=>{
  for(const car of CARS)for(const p of track.shortcut)for(const lane of [-40,0,40]){
    const b=createBody(car,emptyUpgrades(),p.x-Math.sin(p.heading)*lane,p.y+Math.cos(p.heading)*lane,p.heading);
    assert(track.barriers.every(rail=>!barrierContact(b,rail)),`${car.id}: blocked shortcut lane ${lane} at ${p.s}`);
  }
});

test('All stock cars slide past both narrowing fence joints without catching an end cap',()=>{
  for(const car of CARS)for(const side of [-1,1])for(const speed of [300,900]){
    const a=track.samples[342],end=track.samples[351],edge=(a.width/2+29)*side;
    const ax=a.x-Math.sin(a.heading)*edge,ay=a.y+Math.cos(a.heading)*edge;
    const bx=end.x-Math.sin(end.heading)*edge,by=end.y+Math.cos(end.heading)*edge,heading=Math.atan2(by-ay,bx-ax),tx=Math.cos(heading),ty=Math.sin(heading);
    const race=new Race(car.id,emptyUpgrades(),'time',42),r=race.player;
    const b=r.body=createBody(car,emptyUpgrades(),bx-tx*100+ty*side*24,by-ty*100-tx*side*24,heading);
    b.vx=tx*speed;b.vy=ty*speed;b.invincible=0;r.input.throttle=1;race.countdown=0;const x=b.x,y=b.y;
    for(let i=0;i<120;i++){race.update(STEP);race.events=[];}
    assert(b.forwardSpeed>150&&((b.x-x)*tx+(b.y-y)*ty)>200,`${car.id}: joint snag on side ${side} at ${speed}`);
  }
});
