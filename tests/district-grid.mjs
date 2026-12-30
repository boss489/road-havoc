import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {Race} from '../src/race.ts';
import {emptyUpgrades} from '../src/data.ts';

const out='artifacts/improvements/districts/'+(process.argv[2]||'simulation');
await mkdir(out,{recursive:true});
const results=[];
for(const region of [1,2,3,4])for(const seed of [17,29,401])for(const [mode,count] of [['classic',8],['combat',12]]){
 const r=new Race('viper',emptyUpgrades(),mode,seed,count,region);
 r.playerAutopilot=true;
 const cars=r.racers.map(d=>({id:d.id,gate:0,avoids:0,hits:0,branch:false}));

 while(r.time<270&&!r.racers.every(d=>d.finished)){
  r.update();
  for(const e of r.events)if(e.type==='collision'&&e.text?.endsWith('접촉'))cars[e.racer].hits++;
  r.events.length=0;
  if(r.tick%4)continue;
  for(const d of r.racers){
   const car=cars[d.id];
   assert(car.gate===d.gate||d.gate===car.gate+1);
   car.gate=d.gate;
   if(d.s>r.track.shortcutStart+180&&d.s<r.track.shortcutEnd-180&&r.track.nearest(d.body.x,d.body.y,d.hint).branch)car.branch=true;
   if(d.finished)continue;
   const choice=r.traffic.avoid(d.s,Math.hypot(d.body.vx,d.body.vy));
   if(choice!==undefined)car.avoids++;
  }
 }
 for(const d of r.racers)Object.assign(cars[d.id],{time:d.finished,laps:d.laps.slice(0,3),recoveries:d.recoveries});
 const passed=cars.every(d=>d.time&&d.laps.length===3&&d.laps.every(t=>t>12)&&d.gate>=49);
 results.push({region,mode,count,seed,cars,passed});
 console.log(region,mode,seed,passed,'hits',cars.reduce((n,c)=>n+c.hits,0),'resets',cars.reduce((n,c)=>n+c.recoveries,0));
}
await writeFile(out+'/grid.json',JSON.stringify(results,null,2));
assert(results.every(r=>r.passed));
