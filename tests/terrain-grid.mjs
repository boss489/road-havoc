import {Race} from '../src/race.ts';
import {emptyUpgrades} from '../src/data.ts';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='artifacts/improvements/terrain';
await mkdir(dir,{recursive:true});
const results=[];
for(let region=0;region<10;region++)for(const [mode,seed] of [['classic',17],['combat',29],['classic',401]]){
  const race=new Race('viper',emptyUpgrades(),mode,seed,8,region);
  race.playerAutopilot=true;
  const drivers=race.racers.map(r=>({car:r.body.spec.id,gates:0,branch:0,jumps:0,recovery:[]}));
  while(race.time<320&&!race.racers.every(r=>r.finished)){
    race.update();
    for(const ev of race.events)if(ev.type==='jump'&&ev.text!=='CLEAN LANDING')drivers[ev.racer].jumps++;
    race.events.length=0;
    if(race.tick%4)continue;
    for(const r of race.racers){
      const stats=drivers[r.id];
      assert(r.gate>=stats.gates&&r.gate-stats.gates<=1);
      if(r.gate!==stats.gates){
        const spacing=race.track.length/race.track.gates;
        assert(r.progress>=stats.gates*spacing&&r.progress-stats.gates*spacing<150);
        stats.gates=r.gate;
      }
      if(r.recovery>=6.95&&r.recovery<6.985)stats.recovery.push(Math.round(r.s/race.track.length*100));
      if(r.s>race.track.shortcutStart&&r.s<race.track.shortcutEnd&&race.track.nearest(r.body.x,r.body.y,r.hint).branch)stats.branch++;
    }
  }
  for(const r of race.racers)Object.assign(drivers[r.id],{laps:r.laps.slice(0,3),finish:r.finished,recoveries:r.recoveries});
  const passed=drivers.every(d=>d.finish&&d.laps.length===3&&d.gates>=49&&d.laps.every(t=>t>10));
  console.log(region,mode,seed,passed,'recovery',drivers.filter(d=>d.recoveries).map(d=>[d.car,d.recoveries,d.recovery]),'jumps',drivers.reduce((a,d)=>a+d.jumps,0));
  results.push({region,mode,seed,passed,drivers});
}
await writeFile(dir+'/grids.json',JSON.stringify(results,null,2));
assert(results.every(row=>row.passed));
