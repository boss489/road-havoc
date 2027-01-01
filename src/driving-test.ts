import { CARS, STEP, emptyUpgrades, tuned, type CarSpec, type Mode, type Upgrades } from './data.ts';
import { createBody, neutralInput, stepBody } from './physics.ts';
import { surfaceList, surfaces, type Surface } from './terrain.ts';
import type { Profile } from './storage.ts';

// A repeatable flat-road comparison, not a prediction of lap time. Use the
// same 120 Hz drivetrain, drag, brakes and lateral damping as a race.
export function measure(car:CarSpec,parts:Upgrades,kind:Surface){
  const spec=tuned(car,parts),tyre=surfaces[kind];
  const road={region:0,heightAt:()=>0,surfaceAt:()=>({kind,road:tyre,grip:tyre.grip,height:0,roughness:0})};
  const body=()=>createBody(spec,parts,0,0,0);
  const drive=body(),stop=body(),slide=body();
  const gas={...neutralInput(),throttle:1},brake={...neutralInput(),brake:true},coast=neutralInput();
  const hundred=100/.48;
  stop.vx=hundred;
  slide.vx=hundred;
  slide.vy=50;
  let launch=0,braking=0;
  for(let i=1;i<=8/STEP;i++){
    stepBody(drive,gas,STEP,1,0,road);
    if(!launch&&drive.vx>=hundred)launch=i*STEP;
    if(!braking){
      stepBody(stop,brake,STEP,1,0,road);
      if(stop.vx===0)braking=i*STEP;
    }
    if(i<=.2/STEP)stepBody(slide,coast,STEP,1,0,road);
  }
  return {
    speed:Math.round(drive.vx*.48),
    launch:+launch.toFixed(2),braking:+braking.toFixed(2),
    recovery:+(100*(1-slide.vy/50)).toFixed(1),hp:spec.hp
  };
}
type Result=ReturnType<typeof measure>;
export const metrics={
  speed:{label:'8초 후 속도',unit:'km/h',digits:0,lower:false,reason:'직선 속도'},
  launch:{label:'가속 시간',unit:'초',digits:2,lower:true,reason:'초반 가속'},
  braking:{label:'제동 시간',unit:'초',digits:2,lower:true,reason:'제동 시간'},
  recovery:{label:'옆미끄럼 감소',unit:'%',digits:1,lower:false,reason:'코너 접지력'},
  hp:{label:'내구도',unit:'HP',digits:0,lower:false,reason:'충돌 대비'}
};
export type Metric=keyof Result;

// One explicit priority per course. Break ties in favour of the equipped
// car so identical readings never trigger a needless switch.
export function comparison(profile:Profile,id:string,region:number,mode:Mode){
  const kind=surfaceList(region).reduce((a,b)=>surfaces[b].grip<surfaces[a].grip?b:a);
  const priority:Metric=mode==='combat'?'hp':kind==='ice'?'braking':
    region===8||region===0?'speed':region===2||region===4?'launch':'recovery';
  const read=(id:string)=>{
    const car=CARS.find(c=>c.id===id)!;
    return {car,values:measure(car,profile.upgrades[id]??emptyUpgrades(),kind)};
  };
  const equipped=read(profile.selected);
  const preview=id===profile.selected?equipped:read(id);
  let pick=equipped;
  for(const owned of profile.owned){
    if(owned===profile.selected)continue;
    const candidate=owned===id?preview:read(owned);
    const delta=candidate.values[priority]-pick.values[priority];
    if(metrics[priority].lower?delta<0:delta>0)pick=candidate;
  }
  // With no other car in view, show what this surface costs relative
  // to dry tarmac, or the effect of tuning on the same dry straight.
  const reference=preview!==equipped?equipped.values:kind!=='asphalt'
    ?measure(preview.car,profile.upgrades[id],'asphalt')
    :measure(preview.car,emptyUpgrades(),'asphalt');
  const basis=preview!==equipped?'car':kind!=='asphalt'?'surface':'tuning';
  const baseline=basis==='car'?equipped.car.name:basis==='surface'?'포장 도로':'튜닝 전';
  const compare=preview!==equipped||Object.keys(metrics).some(k=>preview.values[k as Metric]!==reference[k as Metric]);
  return {kind,priority,pick:pick.car,preview,reference,basis,baseline,compare};
}
