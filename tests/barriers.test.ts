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
  assert(barrierContact(b,rail));b.z=10;assert.equal(barrierContact(b,rail),null);
  b.z=0;b.x=150;assert.equal(barrierContact(b,rail),null,'no invisible wall beyond the opening');
});
