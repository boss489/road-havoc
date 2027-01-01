import { speedKmh, type faults } from './clean-run.ts';
import { gateCrossing } from './sector-geometry.ts';
import type { Race } from './race.ts';
import type { Profile } from './storage.ts';

// Closed roads, in world units along each circuit's centreline. The radar
// cutoffs qualify a pass. A tighter band or an inside line earns bonus points.
export const stages=[
  {id:'pulse',title:'네온 질주',region:1,start:200,split:1510,end:2220,limit:9,pace:4.5,
    cutoff:280,min:360,max:400,target:'360~400 km/h',hint:'파란 선에서 시속 280km 이상이어야 해요. NITRO를 너무 일찍 켜면 보너스 속도를 넘어요.'},
  {id:'dock',title:'부두 감속',region:3,start:150,split:1350,end:2000,limit:10,pace:5.5,
    cutoff:200,min:100,max:160,target:'100~160 km/h',hint:'노란 선에서 시속 200km 이하로 줄이세요. 통과 직후 NITRO로 다시 가속하세요.'},
  {id:'apex',title:'모래 고개',region:2,start:950,split:2360,end:2870,limit:10,pace:5.15,
    min:20,max:145,target:'우측 민트색 칸',hint:'모래 커브에서 오른쪽을 짧게 눌러 차의 중심을 민트색 칸에 맞추세요.'}
] as const;
export type Stage=typeof stages[number];
export const cupReward=800;
export interface Leg {
  id:Stage['id']; double:boolean; time:number; split:number;
  // Radar km/h or signed lateral distance from road centre, in world units.
  reading:number;
}
export interface Cup { current:Leg[]; best:Leg[] }
export const freshCup=():Cup=>({current:[],best:[]});
export function onTarget(stage:Stage,reading:number){
  return reading>=stage.min&&reading<=stage.max;
}
function qualifies(stage:Stage,reading:number){
  return stage.id==='pulse'?reading>=stage.cutoff:stage.id==='dock'?reading<=stage.cutoff:true;
}
export function legPoints(leg:Leg){
  const s=stages.find(stage=>stage.id===leg.id)!;
  return (10+(onTarget(s,leg.reading)?6:0)+(leg.time<=s.pace?4:0))*(leg.double?2:1);
}
export function total(legs:Leg[]){
  const points=legs.reduce((sum,leg)=>sum+legPoints(leg),0);
  const time=legs.reduce((sum,leg)=>sum+Math.round(leg.time*100),0)/100;
  return {points,time};
}
export function nextDouble(legs:Leg[]){
  if(legs.some(l=>l.double))return 'used';
  return legs.length===stages.length-1?'forced':'choice';
}

// Both live results and v1 backup imports must describe a legal ordered
// prefix. Derive rewards and points from the splits, never from cached totals.
function validLeg(legs:Leg[],l:Leg){
  const s=stages[legs.length],mode=nextDouble(legs);
  return s&&l&&l.id===s.id&&typeof l.double==='boolean'&&
    (mode==='choice'||l.double===(mode==='forced'))&&
    Number.isFinite(l.split)&&Number.isFinite(l.time)&&l.split>0&&l.split<l.time&&l.time<=s.limit&&
    Number.isInteger(l.reading)&&qualifies(s,l.reading)&&(s.id==='apex'?Math.abs(l.reading)<=180:l.reading>=0&&l.reading<=500);
}
export function validateCup(value:unknown):Cup{
  function read(source:unknown,complete:boolean){
    const legs:Leg[]=[];
    if(!Array.isArray(source)||source.length>stages.length||(source.length===stages.length)!==complete)return legs;
    for(const l of source){
      if(!validLeg(legs,l))return [];
      const {id,double,time,split,reading}=l;
      legs.push({id,double,time,split,reading});
    }
    return legs;
  }
  const cup=value as Partial<Cup>|undefined;
  return {current:read(cup?.current,false),best:read(cup?.best,true)};
}

export class RallyRun {
  sector:Stage;
  double:boolean;
  split=0;
  time=0;
  reading=0;
  fault?:keyof typeof faults|'radar';
  constructor(stage:Stage,double:boolean){this.sector=stage;this.double=double;}
  get done(){return !!this.fault||this.time>0;}
  fail(reason:keyof typeof faults|'radar'){if(!this.done)this.fault=reason;}
  update(r:Race){
    if(this.done)return;
    const s=this.sector,p=r.player;
    if(r.time>s.limit+1e-6)return this.fail('timeout');
    if(p.progress<s.start-90||Math.abs(p.progress-p.s)>80)return this.fail('route');
    const distance=this.split?s.end:s.split;
    if(p.progress>distance+80)return this.fail('route');
    if(p.progress<distance-100)return;
    const gate=r.track.at(distance),side=gateCrossing(gate,p.body);
    if(side===undefined)return;
    if(Math.abs(side)>gate.width/2)return this.fail('route');
    const time=Math.round(r.time*100)/100;
    if(this.split)this.time=time;
    else{
      this.split=time;
      this.reading=s.id==='apex'?Math.round(side):speedKmh(r);
      if(!qualifies(s,this.reading))this.fail('radar');
    }
  }
  get result():Leg|undefined{
    const {sector:{id},double,time,split,reading}=this;
    if(!this.fault&&time&&split)return {id,double,time,split,reading};
  }
}

// Completing the series rolls the checkpoint into a permanent best. That
// record is also the one-time receipt. The caller saves the profile atomically.
export function recordLeg(profile:Profile,run:RallyRun){
  const cup=profile.cup,leg=run.result;
  if(!leg||!validLeg(cup.current,leg))return;
  cup.current.push(leg);
  if(cup.current.length<stages.length)return;
  const score=total(cup.current),best=total(cup.best);
  if(!cup.best.length)profile.credits+=cupReward;
  if(score.points>best.points||score.points===best.points&&score.time<best.time)cup.best=cup.current;
  cup.current=[];
}
