import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Race } from '../src/race.ts';
import { STEP, emptyUpgrades } from '../src/data.ts';
import { track } from '../src/track.ts';
const runs=Number(process.env.RUNS||10),results=[];
for(let seed=1;seed<=runs;seed++){
  const race=new Race('viper',emptyUpgrades(),seed%2?'classic':'combat',seed,seed>5?12:8);race.playerAutopilot=true;
  const start=performance.now();
  while(race.time<360&&!race.racers.every(r=>r.finished)){
    race.update(STEP);race.events.length=0;
    for(const r of race.racers)assert(Number.isFinite(r.body.x+r.body.y+r.body.heading+r.body.hp),'Finite physics state');
  }
  const result={seed,mode:race.mode,time:+race.time.toFixed(2),cars:race.racers.length,finished:race.racers.filter(r=>r.finished).length,collisions:race.collisionCount,respawns:race.racers.map(r=>r.respawns),recoveries:race.racers.map(r=>r.recoveries),wrecks:race.racers.map(r=>r.wrecks),laps:race.racers.map(r=>r.laps.map(t=>+t.toFixed(2))),progress:race.racers.map(r=>+(r.progress/track.length).toFixed(2)),runtimeMs:Math.round(performance.now()-start)};
  console.log(JSON.stringify(result));results.push(result);
}
mkdirSync('artifacts',{recursive:true});writeFileSync('artifacts/simulation.json',JSON.stringify(results,null,2));
assert(results.every(r=>r.finished===r.cars),'Every AI must complete all 3 laps');

assert(results.every(r=>r.recoveries.every(n=>n<=1)), 'AI must not repeatedly get stuck');
