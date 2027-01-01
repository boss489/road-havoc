import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, emptyUpgrades, STEP, tuned } from '../src/data.ts';
import { CIRCUITS } from '../src/circuits.ts';
import { comparison, measure } from '../src/driving-test.ts';
import { defaults, validateProfile } from '../src/storage.ts';
import { surfaces, surfaceList } from '../src/terrain.ts';
import { createBody, neutralInput, stepBody } from '../src/physics.ts';

test('dry rolling speed agrees with eight seconds of real unboosted steps',()=>{
  const parts={...emptyUpgrades(),engine:4,turbo:3};
  for(const car of CARS){
    const b=createBody(tuned(car,parts),parts,0,0,0);
    for(let i=0;i<8/STEP;i++)stepBody(b,{...neutralInput(),throttle:1},STEP,1,0);
    assert.equal(measure(car,parts,'asphalt').speed,Math.round(b.vx*.48));
  }
});

test('real brake, tyre and engine upgrades affect different readings',()=>{
  const stock=emptyUpgrades(),car=CARS[0];
  const dry=measure(car,stock,'asphalt'),ice=measure(car,stock,'ice');
  assert.deepEqual(dry,{speed:261,launch:1.02,braking:.55,recovery:79,hp:115});
  assert.equal(ice.braking,.84);
  assert(ice.recovery<dry.recovery&&ice.launch>dry.launch);
  const brakes=measure(car,{...stock,brakes:6},'ice');
  assert(brakes.braking<ice.braking);
  assert.deepEqual({...brakes,braking:ice.braking},ice);
  const upgraded=measure(car,{...stock,engine:8,tires:6,armor:5},'ice');
  assert(upgraded.speed>ice.speed&&upgraded.launch<ice.launch&&upgraded.recovery>ice.recovery);
  assert.equal(upgraded.hp,ice.hp+60);
});

test('recommendations respect owned cars and tuned stats, including ties and old saves',()=>{
  const p=validateProfile({owned:['viper','bulldog','drift','volt'],upgrades:{viper:{engine:10}}});
  const before=structuredClone(p);
  assert.equal(comparison(p,'phantom',0,'classic').pick.id,'viper');
  assert.equal(comparison(p,'rhino',6,'combat').pick.id,'bulldog');
  assert.equal(comparison(p,'volt',6,'time').pick.id,'drift');
  assert.equal(comparison(p,'drift',5,'boss').pick.id,p.selected);
  assert.deepEqual(p,before);
  p.upgrades.volt.brakes=1;
  const ice=comparison(p,'volt',5,'time');
  assert.equal(ice.kind,'ice');
  assert.equal(ice.pick.id,'volt');
  assert.equal(ice.baseline,'VIPER GT');
  assert.deepEqual(ice.reference,measure(CARS[0],p.upgrades.viper,'ice'));
  assert.equal(comparison(p,'viper',5,'time').baseline,'포장 도로');
  assert.equal(comparison(p,'viper',0,'classic').baseline,'튜닝 전');
  assert(!comparison(defaults(),'viper',0,'classic').compare);
});

test('every course uses an actual low-grip surface, every unowned preview stays stock',()=>{
  const p=defaults();
  for(const i of CIRCUITS.keys()){
    const list=surfaceList(i);
    for(const car of CARS){
      const result=comparison(p,car.id,i,'classic');
      assert(list.includes(result.kind));
      assert.equal(surfaces[result.kind].grip,Math.min(...list.map(k=>surfaces[k].grip)));
      assert.equal(result.pick.id,'viper');
      assert.deepEqual(result.preview.values,measure(car,emptyUpgrades(),result.kind));
      assert(Object.values(result.preview.values).every(v=>Number.isFinite(v)&&v>0));
    }
  }
});
