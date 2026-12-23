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
