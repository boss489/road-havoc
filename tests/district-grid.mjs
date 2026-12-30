import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {Race} from '../src/race.ts';
import {emptyUpgrades} from '../src/data.ts';

const out='test-results/patrol/'+(process.argv[2]||'simulation');
await mkdir(out,{recursive:true});
const results=[];
for(const region of [0,1,2,3,4,5,6,7,8,9])for(const seed of [17,29,401])for(const [mode,count] of [['classic',8],['combat',12]]){
 const r=new Race('viper',emptyUpgrades(),mode,seed,count,region);
 r.playerAutopilot=true;
 const cars=r.racers.map(d=>({id:d.id,gate:0,avoids:0,walkAvoids:0,hits:0,branch:false,slow:0,oncoming:0,slowHits:0,oncomingHits:0}));

 while(r.time<270&&!r.racers.every(d=>d.finished)){
  r.update();
  for(const e of r.events)if(e.type==='collision'&&e.text?.endsWith('접촉')){
    const car=cars[e.racer];
    car.hits++;
    if(e.text.startsWith('저속'))car.slowHits++;
    if(e.text.startsWith('대향'))car.oncomingHits++;
  }
  r.events.length=0;
  if(r.tick%4)continue;
  for(const d of r.racers){
   const car=cars[d.id];
   assert(car.gate===d.gate||d.gate===car.gate+1);
   car.gate=d.gate;
   if(d.s>r.track.shortcutStart+180&&d.s<r.track.shortcutEnd-180&&r.track.nearest(d.body.x,d.body.y,d.hint).branch)car.branch=true;
   if(d.finished)continue;
   if(r.patrol?.avoid(d.s,d.body.forwardSpeed)!==undefined)car.walkAvoids++;
   const choice=r.traffic.avoid(d.s,Math.hypot(d.body.vx,d.body.vy));
   if(choice!==undefined)car.avoids++;
   const lane=r.traffic.laneAhead(d.s,Math.hypot(d.body.vx,d.body.vy));
   if(lane)car[lane.speed<0?'oncoming':'slow']++;
  }
 }
 for(const d of r.racers)Object.assign(cars[d.id],{time:d.finished,laps:d.laps.slice(0,3),recoveries:d.recoveries});
 const passed=cars.every(d=>d.time&&d.laps.length===3&&d.laps.every(t=>t>12)&&d.gate>=49&&!d.recoveries);
 results.push({region,mode,count,seed,cars,passed});
 console.log(region,mode,seed,passed,'hits',cars.reduce((n,c)=>n+c.hits,0),'resets',cars.reduce((n,c)=>n+c.recoveries,0));
}
await writeFile(out+'/grid.json',JSON.stringify(results,null,2));
assert(results.every(r=>r.passed));
for(const region of [0,1,2,3,4,5,6,7,8,9]){
 const cars=results.filter(r=>r.region===region).flatMap(r=>r.cars);
 assert(cars.some(c=>c.slow));
 if(region===1||region===6)assert(cars.some(c=>c.walkAvoids));
 if(region!==0&&region!==9)assert(cars.some(c=>c.oncoming));
 console.log(region,'drivers with slow / opposing warnings',cars.filter(c=>c.slow).length,cars.filter(c=>c.oncoming).length);
}
