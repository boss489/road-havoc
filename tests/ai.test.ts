import test from 'node:test';
import assert from 'node:assert/strict';
import {CARS,emptyUpgrades} from '../src/data.ts';
import {Race} from '../src/race.ts';

test('All eight stock cars finish at least 18% faster than the previous AI, without resets',()=>{
  const baseline=[144.658,145.392,142.358,144.492,149.625,141.192,145.658,141.158];
  CARS.forEach((car,i)=>{const race=new Race(car.id,emptyUpgrades(),'time',1);race.playerAutopilot=true;
    while(race.time<180&&!race.player.finished){race.update();race.events=[];}
    assert(race.player.finished>0&&race.player.finished<baseline[i]*.82,car.id+' pace');
    assert.equal(race.player.respawns,0,car.id+' recovery');assert(race.player.hits<=3,car.id+' collision budget');
  });
});
test('AI saves repair and short-range weapons until they can help',()=>{
  const race=new Race('viper',emptyUpgrades(),'time',1),r=race.player;r.itemCooldown=0;r.item='repair';race.ai(r);assert.equal(r.input.item,false);
  r.body.hp-=60;race.ai(r);assert.equal(r.input.item,true);
  r.item='emp';race.ai(r);assert.equal(r.input.item,false);
  const other=new Race('volt',emptyUpgrades(),'time',1).player;other.id=1;other.body.x+=150;race.racers.push(other);race.ai(r);assert.equal(r.input.item,true);
});

test('A rolling start delays LATE nitro on the same car and grid without changing engine power',()=>{
  function launch(personality:'speedster'|'technical'){
    const race=new Race('viper',emptyUpgrades(),'classic',902,2);
    const rival=race.racers[1],b=rival.body;
    rival.personality=personality;
    race.player.input.throttle=1;
    while(race.time<3&&!b.boosting)race.update();
    assert(b.boosting);
    assert(b.nitro<b.spec.nitro*.65);
    return {time:race.time,speed:b.forwardSpeed,spec:b.spec,style:race.nitroStyle(rival)};
  }
  const rush=launch('speedster'),late=launch('technical');
  assert.equal(rush.style,'RUSH');assert.equal(late.style,'LATE');
  assert.deepEqual(late.spec,rush.spec);
  assert(late.time>rush.time+.25);
  assert(rush.speed<rush.spec.speed*.85&&late.speed>=late.spec.speed*.85);
});

test('GUARD banks a burst, responds to any nearby challenger and spends the reserve on the last straight',()=>{
  const race=new Race('viper',emptyUpgrades(),'combat',1,3);
  const [player,other,guard]=race.racers,b=guard.body;
  assert.equal(race.nitroStyle(guard),'GUARD');
  const p=race.track.at(1000),dx=Math.cos(p.heading),dy=Math.sin(p.heading);
  guard.progress=guard.s=p.s;
  Object.assign(b,{x:p.x,y:p.y,heading:p.heading,vx:375*dx,vy:375*dy,forwardSpeed:375});
  function boost(){race.ai(guard);return guard.input.boost;}
  assert(boost());
  b.nitro=32;assert(!boost());
  b.nitro=33;assert(!boost(),'slow regen must not pulse the boost');
  b.nitro=30;
  const steer=guard.input.steer;
  for(const challenger of [player,other]){
    challenger.progress=guard.progress-110;
    challenger.body.x=p.x-110*dx;challenger.body.y=p.y-110*dy;
    assert(boost());assert.equal(guard.input.steer,steer);
    challenger.destroyed=1;assert(!boost());
  }
  guard.progress=race.track.length*3-500;
  assert(boost());
  b.nitro=8;assert(!boost());
});

test('Rival tactics never force a boost through a blocked lane or change boss, online or player control',()=>{
  const race=new Race('viper',emptyUpgrades(),'classic',1,2);
  const [player,rival]=race.racers;
  assert.equal(race.nitroStyle(player),undefined);
  for(const personality of ['speedster','technical','defensive'] as const){
    rival.personality=personality;
    const b=rival.body,p=race.track.at(1000),dx=Math.cos(p.heading),dy=Math.sin(p.heading);
    rival.s=p.s;
    Object.assign(b,{x:p.x,y:p.y,heading:p.heading,vx:510*dx,vy:510*dy,forwardSpeed:510});
    player.destroyed=1;race.ai(rival);assert(rival.input.boost);
    player.destroyed=0;player.body.x=b.x+90*dx;player.body.y=b.y+90*dy;
    race.ai(rival);assert(!rival.input.boost);assert(rival.input.brake);
  }
  for(const r of [new Race('viper',emptyUpgrades(),'boss',1),new Race('viper',emptyUpgrades(),'classic',1,8,0,true)]){
    assert(r.racers.every(driver=>r.nitroStyle(driver)===undefined));
  }
});
