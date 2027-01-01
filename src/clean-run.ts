import { crossingClearance } from './traffic.ts';
import type { Race } from './race.ts';
import type { Profile } from './storage.ts';

export const RAIN_CITY=6;
// Distances along the v4 centreline. The clock offsets replay the existing
// Rain City timetable from different starting positions.
export const sectors=[
  {id:'market',name:'MARKET STREET',title:'시장 사거리',start:0,split:1780,end:2220,
    offset:0,gold:8.8,silver:10,limit:12,reward:300,
    hint:'왼쪽에서 오는 버스를 먼저 보내세요. 물웅덩이를 지날 때부터 감속하면 여유가 있어요.'},
  {id:'rail',name:'RAIL YARD',title:'차고지 추월',start:5200,split:5590,end:7060,
    offset:11.7,gold:5.3,silver:6.5,limit:10,reward:450,
    hint:'직진해서 버스 왼쪽의 파란 선을 지나세요. 오른쪽을 짧게 여러 번 눌러 커브를 도세요.'},
  {id:'canal',name:'CANAL WAREHOUSES',title:'운하 횡단보도',start:8180,split:9020,end:9610,
    offset:6.6,gold:7.2,silver:8.5,limit:11,reward:600,
    hint:'오른쪽으로 살짝 돌고 노란 선 앞에서 멈추세요. 보행자가 다 건너고 초록불이 켜지면 출발하세요.'}
] as const;
export type Sector=typeof sectors[number];
export type SectorRecords=Partial<Record<Sector['id'],{time:number;split:number}>>;
export function sectorRecords(value:unknown){
  const records:SectorRecords={};
  for(const {id,limit} of sectors){
    const entry=(value as SectorRecords|undefined)?.[id];
    if(entry&&Number.isFinite(entry.time)&&Number.isFinite(entry.split)&&
      entry.split>0&&entry.split<entry.time&&entry.time<=limit)
      records[id]={time:entry.time,split:entry.split};
  }
  return records;
}
export const medal=(s:Sector,t:number)=>t<=s.gold?'GOLD':t<=s.silver?'SILVER':'BRONZE';
export const faults={
  yield:'버스가 지나가기 전에 정지선을 넘었어요.',lane:'왼쪽의 파란 선을 놓쳤어요.',
  bus:'버스와 접촉했어요.',wall:'가드레일에 닿았어요.',signal:'보행 신호가 끝나기 전에 정지선을 넘었어요.',
  timeout:'제한 시간이 지났어요.',reset:'트랙에 복귀하면 기록이 남지 않아요.',route:'주행 구간을 벗어났어요.'
};
export class CleanRun {
  sector:Sector;
  split=0;
  time=0;
  fault?:keyof typeof faults;
  constructor(sector:Sector){this.sector=sector;}
  get done(){return !!this.fault||this.time>0;}
  fail(reason:keyof typeof faults){if(!this.done)this.fault=reason;}
  // The front bumper remains well outside the zebra markings, even at
  // maximum nitro speed and with the 30 Hz road-distance sample interval.
  stopLine(r:Race){
    if(r.patrol)return r.patrol.site.s-115;
    if(this.sector.id==='market')return r.traffic!.cars[0].point.s-150;
  }
  wait(r:Race){
    if(r.patrol)return r.patrol.signalRemaining;
    if(this.sector.id!=='market')return 0;
    const bus=r.traffic!.cars[0];
    return bus.pass>0?0:Math.max(0,bus.seconds+crossingClearance(bus)/Math.abs(bus.speed));
  }
  update(r:Race){
    if(this.done)return;
    const {player:p,time}=r,{start,split,end,limit}=this.sector;
    if(time>limit+1e-6)return this.fail('timeout');
    if(p.progress<start-90||Math.abs(p.progress-p.s)>80)return this.fail('route');
    const line=this.stopLine(r);
    if(line!==undefined&&p.s>=line&&this.wait(r)>0)return this.fail(r.patrol?'signal':'yield');
    // Use validated forward progress and require the intermediate gate.
    if(!this.split&&p.progress>=split&&p.progress<split+100){
      if(this.sector.id==='rail'){
        const point=r.track.at(split);
        const lateral=(p.body.y-point.y)*Math.cos(point.heading)-(p.body.x-point.x)*Math.sin(point.heading);
        if(lateral>0)return this.fail('lane');
      }
      this.split=Math.round(time*100)/100;
    }
    if(p.progress>=end){
      if(!this.split||p.progress>=end+100)return this.fail('route');
      this.time=Math.round(time*100)/100;
    }
  }
}
// The first record is also the reward receipt. Save both in one transaction.
export function recordSector(profile:Profile,run:CleanRun){
  const {sector,time,split}=run,previous=profile.sectors[sector.id];
  if(run.fault||!time||!split||previous&&previous.time<=time)return;
  if(!previous)profile.credits+=sector.reward;
  profile.sectors[sector.id]={time,split};
}
