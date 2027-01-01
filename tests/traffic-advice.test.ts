import test from 'node:test';
import assert from 'node:assert/strict';
import {Race} from '../src/race.ts';
import {emptyUpgrades} from '../src/data.ts';
import {laneAdvice,crossingAdvice} from '../src/traffic-advice.ts';

function layout(speedSign:number){
  const race=new Race('viper',emptyUpgrades(),'classic',4,1,4),t=race.traffic!;
  const car=t.lanes.find(c=>Math.sign(c.speed)===speedSign)!;t.sync(car.route.first);
  const s=car.s-380,p=race.track.at(s),b=race.player.body;
  const place=(offset:number,sideVelocity=0,angle=0,speed=300)=>{
    Object.assign(b,{x:p.x-Math.sin(p.heading)*offset,y:p.y+Math.cos(p.heading)*offset,
      heading:p.heading+angle,vx:Math.cos(p.heading)*speed-Math.sin(p.heading)*sideVelocity,
      vy:Math.sin(p.heading)*speed+Math.cos(p.heading)*sideVelocity});
    return laneAdvice(race.track,car,b,s);
  };
  return {race,car,p,b,s,place};
}

test('real occupied lane and vehicle direction control arrow; maintain only on the clear side',()=>{
  const following=layout(1),oncoming=layout(-1);
  assert.match(following.place(60).text,/↑ 저속 버스 .*← 회피/);
  assert.match(following.place(-65).text,/← 유지/);
  assert.equal(following.place(-65).clear,true);
  assert.match(oncoming.place(-65).text,/↓ 대향차 .*→ 회피|↓ 대향차 .*감속/);
  assert.match(oncoming.place(65).text,/→ 유지/);
  assert.equal(oncoming.place(65).clear,true);
  assert.match(oncoming.place(65).text,/\d\.\d초/);
  assert(oncoming.place(65).until<following.place(-65).until);
});
test('do not call an off-road, backward-facing or sliding driver clear',()=>{
  const {place,p}=layout(1);
  assert.match(place(-p.width*.5-10).text,/도로 복귀/);
  assert.equal(place(-65,200).clear,false);
  assert.equal(place(-65,0,Math.PI).clear,false);
  assert.equal(place(-65,0,0,-100).clear,false);
});
test('a crossing warning estimates time to tail clearance and urges braking at conflicting arrival',()=>{
  const race=new Race('viper',emptyUpgrades(),'classic',1,1,6),t=race.traffic!,car=t.cars[0],b=race.player.body;
  const s=car.point.s-360,p=race.track.at(s);Object.assign(b,{vx:Math.cos(p.heading)*300,vy:Math.sin(p.heading)*300});
  t.sync(car.point.first-1);
  const warning=crossingAdvice(race.track,car,b,s);assert.match(warning.text,/버스 .*감속/);assert(warning.urgent);
  t.sync(car.point.first+.4);
  const later=crossingAdvice(race.track,car,b,s);assert(later.until<warning.until);assert.match(later.text,/감속/);
  assert.equal(later.clear,false);
});

import {TrafficPass} from '../src/traffic-pass.ts';
test('civilian pass feedback is earned once after a close actual pass, never by contact, teleport or appearing alongside',()=>{
  const a=new TrafficPass();
  // Advance from before the nose to behind the tail in successive frames.
  const sequence=(state:TrafficPass,pass=0,side=85,drive=true)=>[150,100,50,0,-50,-100].map(along=>state.sample(pass,true,along,side,70,40,drive));
  assert.equal(sequence(a).filter(Boolean).length,1);
  assert.equal(sequence(a).filter(Boolean).length,0);
  assert.equal(sequence(a,1).filter(Boolean).length,1);
  const hit=new TrafficPass();hit.contact(0);assert.equal(sequence(hit).filter(Boolean).length,0);
  assert.equal(sequence(new TrafficPass(),0,200).filter(Boolean).length,0);
  assert.equal(sequence(new TrafficPass(),0,85,false).filter(Boolean).length,0);
  const teleport=new TrafficPass();teleport.sample(0,true,150,85,70,40,true);assert.equal(teleport.sample(0,true,-100,85,70,40,true),false);
  const adjacent=new TrafficPass();for(const x of [50,0,-50,-100])assert(!adjacent.sample(0,true,x,85,70,40,true));
});

test('actual traffic update emits clean pass events without altering stats, nitro or hp; a touched hull cannot earn it',()=>{
  for(const speedSign of [-1,1]){
    for(const scrape of [false,true]){
      const {race,car,b}=layout(speedSign),traffic=race.traffic!;
      traffic.cars=[];traffic.lanes=[car];race.time=car.route.first;
      let previous={x:b.x,y:b.y},nitro=b.nitro;
      for(let i=0;i<=90;i++){
        race.time=car.route.first+i/120;traffic.sync(race.time);
        const distance=-150+i*3.6,p=race.track.at(car.s+distance);
        const side=scrape&&Math.abs(distance)<15?car.offset:-Math.sign(car.offset)*65;
        const x=p.x-Math.sin(p.heading)*side,y=p.y+Math.cos(p.heading)*side;
        Object.assign(b,{x,y,px:i?previous.x:x,py:i?previous.y:y,heading:p.heading,previousHeading:p.heading,
          vx:Math.cos(p.heading)*360,vy:Math.sin(p.heading)*360,forwardSpeed:360,lateralSpeed:0,invincible:0});
        race.player.s=p.s;previous={x,y};traffic.update(race);
      }
      const feedback=race.events.filter(e=>e.type==='near'&&e.racer===0);
      assert.equal(feedback.length,scrape?0:1);
      if(!scrape){assert.match(feedback[0].text!,/대향차 회피 성공|버스 추월 성공/);assert.equal(b.hp,b.maxHp);assert.equal(race.player.hits,0);assert.equal(race.player.nearMisses,0);assert.equal(b.nitro,nitro);}
    }
  }
});
