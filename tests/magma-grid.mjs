import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {Race} from '../src/race.ts';
import {emptyUpgrades} from '../src/data.ts';
import {MAGMA_RIFT} from '../src/circuits.ts';

const dir='artifacts/improvements/magma-rift/'+(process.argv[2]||'final');
await mkdir(dir,{recursive:true});
const results=[];
for(const seed of [17,29,401])for(const [count,mode] of [[8,'classic'],[12,'combat'],[12,'classic'],[2,'boss'],[1,'time']]){
  const r=new Race('viper',emptyUpgrades(),mode,seed,count,MAGMA_RIFT);
  r.playerAutopilot=true;
  const drivers=r.racers.map(c=>({car:c.body.spec.id,gate:0,rockHits:0,passes:0,branch:false}));
  let impacts=0;
  while(r.time<310&&!r.racers.every(c=>c.finished)){
    r.update();
    for(const e of r.events){
      if(e.type==='rock'){
        impacts++;
        for(const c of r.racers){
          if(!c.finished&&Math.hypot(c.body.x-e.x,c.body.y-e.y)<185)drivers[c.id].passes++;
        }
      }
      if(e.text==='화산암 피격')drivers[e.racer].rockHits++;
    }
    r.events.length=0;
    if(r.tick%4)continue;
    for(const c of r.racers){
      const d=drivers[c.id];
      assert(c.gate>=d.gate&&c.gate<=d.gate+1);
      if(c.gate!==d.gate)assert(Math.abs(c.progress-d.gate*r.track.length/r.track.gates)<150);
      d.gate=c.gate;
      if(c.s>r.track.shortcutStart+160&&c.s<r.track.shortcutEnd-160&&r.track.nearest(c.body.x,c.body.y,c.hint).branch)d.branch=true;
    }
  }
  for(const c of r.racers)Object.assign(drivers[c.id],{time:c.finished,laps:c.laps.slice(0,3),recoveries:c.recoveries,stoppedAt:c.s/r.track.length});
  const passed=drivers.every(d=>d.time&&d.gate>=49&&d.laps.length===3&&d.laps.every(t=>t>15)&&!d.recoveries);
  results.push({seed,count,mode,impacts,drivers,passed});
  console.log(seed,mode,count,passed,drivers.filter(d=>!d.time||d.recoveries).map(d=>[d.car,d.stoppedAt,d.recoveries]),'hits',drivers.reduce((n,d)=>n+d.rockHits,0));
}
await writeFile(dir+'/grid.json',JSON.stringify(results,null,2));
assert(results.every(row=>row.passed));
