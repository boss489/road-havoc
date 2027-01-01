import { gateCrossing, jump, project, slalom } from './sector-geometry.ts';
import { STEP } from './data.ts';
import { ROCK_RADIUS } from './rockfall.ts';
import { crossingClearance } from './traffic.ts';
import type { Race } from './race.ts';
import type { Profile } from './storage.ts';

export const RAIN_CITY=6;
const FROSTLINE=5,DUST_RUN=2;
// Distances along the v4 centrelines. Offsets use each city's live timetable.
export const sectors=[
  {id:'market',region:RAIN_CITY,name:'MARKET STREET',title:'시장 사거리',start:0,split:1780,end:2220,
    offset:0,gold:8.8,silver:10,limit:12,reward:300,
    hint:'왼쪽에서 오는 버스를 먼저 보내세요. 물웅덩이를 지날 때부터 감속하면 여유가 있어요.'},
  {id:'rail',region:RAIN_CITY,name:'RAIL YARD',title:'차고지 추월',start:5200,split:5590,end:7060,
    offset:11.7,gold:5.3,silver:6.5,limit:10,reward:450,
    hint:'직진해서 버스 왼쪽의 파란 선을 지나세요. 오른쪽을 짧게 여러 번 눌러 커브를 도세요.'},
  {id:'canal',region:RAIN_CITY,name:'CANAL WAREHOUSES',title:'운하 횡단보도',start:8180,split:9020,end:9610,
    offset:6.6,gold:7.2,silver:8.5,limit:11,reward:600,
    hint:'오른쪽으로 살짝 돌고 노란 선 앞에서 멈추세요. 보행자가 다 건너고 초록불이 켜지면 출발하세요.'},
  {id:'ice',region:FROSTLINE,name:'ICE LAKE ROAD',title:'빙판 정차',start:9610,split:10100,zoneEnd:10460,halfWidth:.46,hold:.7,end:11170,
    offset:0,gold:6.6,silver:8,limit:12,reward:450,
    hint:'노란 칸 안에 차를 세우고 0.7초 동안 BRAKE를 누르세요. 초록색으로 바뀌면 다시 출발하세요.'},
  {id:'shuttle',region:FROSTLINE,name:'PINE SWITCHBACK',title:'눈길 셔틀',start:1450,split:2640,end:3390,
    offset:.6,gold:5.5,silver:6.6,limit:10,reward:650,
    hint:'파란 선까지 셔틀을 완전히 앞질러야 해요. 왼쪽을 짧게 여러 번 눌러 커브 안쪽으로 파고드세요.'},
  {id:'gravel',region:DUST_RUN,name:'QUARRY DESCENT',title:'자갈길 가속',start:5000,split:6400,minSpeed:280,end:7270,
    offset:3.3,gold:5.3,silver:5.9,limit:8,reward:500,
    hint:'오른쪽 커브를 빠져나오며 NITRO를 켜세요. 파란 선부터 결승선까지 시속 280km 이상을 유지하세요.'},
  jump,slalom,
  {id:'magma',region:10,name:'BASALT ESCAPE',title:'화산암 회피',start:0,split:1668,end:2540,
    offset:0,impactTick:549,safeInner:46,safeOuter:128,finishHalf:95,gold:6.6,silver:7.5,limit:10,reward:550,
    hint:'첫 화산암이 떨어질 때 왼쪽 안전 차선에 있어야 해요. 낙석을 피한 뒤 중앙의 초록 결승선을 통과하세요.'},
  {id:'convoy',region:4,name:'PINE VILLAGE CONVOY',title:'산길 추월',start:450,split:2200,end:2820,
    offset:0,inner:16,outer:116,gold:6.2,silver:6.8,limit:9,reward:600,
    hint:'파란 선 전에 왼쪽 차선으로 작업차 두 대를 앞지르세요. 2/2가 뜨면 오른쪽 초록 칸으로 들어가세요.'}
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
export function sectorProgress(records:SectorRecords){
  const medals=sectors.map(s=>{
    const best=records[s.id];
    return best&&medal(s,best.time);
  });
  const gold=medals.filter(m=>m==='GOLD').length;
  return {medals,cleared:medals.filter(Boolean).length,gold,allGold:gold===sectors.length};
}
export function medalGoal(s:Sector,time:number){
  if(time<=s.gold)return;
  const silver=time>s.silver;
  return {name:silver?'SILVER':'GOLD',gap:Math.ceil((time-(silver?s.silver:s.gold))*100-1e-8)/100};
}

// A failed or interrupted attempt can be retried without changing progression.
// Otherwise prefer an unclaimed reward, then the smallest gap to a new medal.
export function nextSector(records:SectorRecords,retry?:string){
  const pending=sectors.find(s=>s.id===retry);
  if(pending)return {sector:pending,retry:true};
  const fresh=sectors.find(s=>!records[s.id]);
  if(fresh)return {sector:fresh,retry:false};
  let closest:Sector=sectors[0],gap=Infinity;
  for(const s of sectors){
    const goal=medalGoal(s,records[s.id]!.time);
    if(goal&&goal.gap<gap){gap=goal.gap;closest=s;}
  }
  return {sector:closest,retry:false};
}

export const faults={
  yield:'버스가 지나가기 전에 정지선을 넘었어요.',lane:'왼쪽의 파란 선을 놓쳤어요.',
  bus:'버스와 접촉했어요.',wall:'가드레일에 닿았어요.',signal:'보행 신호가 끝나기 전에 정지선을 넘었어요.',
  overshoot:'노란 칸을 지나쳤어요. 빙판에서는 조금 일찍 제동하세요.',
  outside:'차의 중심이 노란 칸 밖에 있어요.',
  behind:'셔틀을 앞지를 시간이 지났어요.',
  truck:'작업차와 접촉했어요.',passLane:'추월할 때 왼쪽 파란 차선을 벗어났어요.',
  convoyLate:'파란 선까지 두 대를 모두 앞지르지 못했어요.',merge:'오른쪽 초록 결승선을 놓쳤어요.',
  speed:'목표 속도 미달',
  ramp:'점프대를 벗어났거나 속도가 부족했어요.',
  short:'노란 칸에 못 미쳤어요.',long:'노란 칸을 넘어갔어요.',
  edge:'노란 칸 옆에 착지했어요.',exit:'착지 후 흰 선을 벗어났어요.',
  rockHit:'화산암에 맞았어요.',rockMiss:'낙석이 떨어질 때 왼쪽 안전 차선을 통과하지 못했어요.',rockExit:'결승선의 중앙 초록 구간을 놓쳤어요.',
  gate:'파란 문을 놓쳤어요.',
  timeout:'제한 시간이 지났어요.',reset:'트랙에 복귀하면 기록이 남지 않아요.',route:'주행 구간을 벗어났어요.'
};
export class CleanRun {
  sector:Sector;
  boostAt?:number;
  takeoff?:number;
  touchdown?:{distance:number;air:number};
  gatesPassed=0;
  trucksPassed=0;
  private alongside=false;
  gateCorrection?:number;
  brakeAt?:number;
  stopped=0;
  slowest=Infinity;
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
  // Time left to clear the lead vehicle at the blue line, bumper to bumper.
  passWindow(r:Race){
    const lanes=r.traffic!.lanes;
    const lead=this.sector.id==='convoy'?lanes[1]:lanes.find(c=>c.route.kind==='shuttle');
    if(!lead?.active||lead.pass!==0)return -1;
    return (this.sector.split-lead.s-(lead.length+r.player.body.spec.length)/2)/lead.speed;
  }
  private updateConvoy(r:Race){
    const s=this.sector;if(s.id!=='convoy')return;
    const {body}=r.player,truck=r.traffic!.lanes[this.trucksPassed];
    if(!this.split){
      if(this.passWindow(r)<0)return this.fail('convoyLate');
      if(this.trucksPassed<2){
        if(!truck?.active||truck.pass!==0)return this.fail('convoyLate');
        // Require actual overlap from behind, then full tail clearance.
        // Road samples alone can skip a bumper at nitro speed.
        const {along}=project(r.track.at(truck.s),body);
        const reach=(truck.length+body.spec.length)/2;
        if(Math.abs(along)<=reach){
          const {side}=project(r.track.at(r.player.s),body);
          if(side> -s.inner||side< -s.outer||body.z>1)return this.fail('passLane');
          if(along<0)this.alongside=true;
        }else if(along>reach){
          if(!this.alongside)return this.fail('convoyLate');
          this.trucksPassed++;this.alongside=false;
        }else this.alongside=false;
      }
      if(gateCrossing(r.track.at(s.split),body)!==undefined){
        if(this.trucksPassed!==2)return this.fail('convoyLate');
        this.split=Math.round(r.time*100)/100;
      }
    }
    const finish=gateCrossing(r.track.at(s.end),body);
    if(finish===undefined)return;
    if(!this.split)return this.fail('convoyLate');
    if(finish<s.inner||finish>s.outer)return this.fail('merge');
    this.time=Math.round(r.time*100)/100;
  }
  private updateJump(r:Race){
    const {body}=r.player,ramp=r.track.shortcut[14];
    const {along,side}=project(ramp,body);
    if(body.boosting&&this.boostAt===undefined)this.boostAt=along;
    if(this.takeoff===undefined){
      if(Math.abs(side)>ramp.width/2||along>85)return this.fail('ramp');
      return;
    }
    if(body.z>0)return;
    if(!this.touchdown){
      this.touchdown={distance:along,air:r.time-this.takeoff};
      if(along<jump.split)return this.fail('short');
      if(along>jump.zoneEnd)return this.fail('long');
      if(Math.abs(side)>jump.halfWidth)return this.fail('edge');
      this.split=Math.round(r.time*100)/100;
    }
    if(Math.abs(side)>jump.halfWidth)return this.fail('exit');
    if(along>=jump.end)this.time=Math.round(r.time*100)/100;
  }
  private updateMagma(r:Race){
    const s=this.sector;if(s.id!=='magma')return;
    const {body}=r.player,site=r.rockfall!.sites[0];
    if(!this.split&&site.remaining<=0){
      if(r.player.hits||Math.hypot(body.x-site.x,body.y-site.y)<=ROCK_RADIUS)return this.fail('rockHit');
      const at=r.track.at(site.s),{along,side}=project(at,body);
      // A real dodge at the moment of impact, not a distant wait or an early
      // nitro escape. Bounds use the actual collision disk and road geometry.
      if(Math.abs(along)>170||side> -s.safeInner||side< -s.safeOuter||body.forwardSpeed<60||body.z>1)
        return this.fail('rockMiss');
      this.split=Math.round(r.time*100)/100;
    }
    const finish=gateCrossing(r.track.at(s.end),body);
    if(finish!==undefined){
      if(!this.split)return this.fail('rockMiss');
      if(Math.abs(finish)>s.finishHalf)return this.fail('rockExit');
      this.time=Math.round(r.time*100)/100;
    }
  }
  private updateSlalom(r:Race){
    const p=r.player,gate=slalom.gates[this.gatesPassed];
    if(gate){
      const crossing=gateCrossing(r.track.at(gate.s),p.body);
      if(crossing===undefined){
        if(p.progress>gate.s+80)this.fail('gate');
        return;
      }
      const side=crossing*gate.side;
      if(side<slalom.inner||side>slalom.outer){
        this.gateCorrection=gate.side*(side<slalom.inner?slalom.inner:slalom.outer)-crossing;
        return this.fail('gate');
      }
      this.gatesPassed++;
      if(gate.s===slalom.split)this.split=Math.round(r.time*100)/100;
    }else{
      const finish=r.track.at(slalom.end),crossing=gateCrossing(finish,p.body);
      if(crossing!==undefined){
        if(Math.abs(crossing)>finish.width/2)return this.fail('route');
        this.time=Math.round(r.time*100)/100;
      }
    }
  }
  update(r:Race,dt=STEP){
    if(this.done)return;
    const {player:p,time}=r,{start,split,end,limit}=this.sector;
    if(time>limit+1e-6)return this.fail('timeout');
    if(this.sector.id==='jump')return this.updateJump(r);
    if(p.progress<start-90||Math.abs(p.progress-p.s)>80)return this.fail('route');
    if(this.sector.id==='slalom')return this.updateSlalom(r);
    if(this.sector.id==='magma')return this.updateMagma(r);
    if(this.sector.id==='convoy')return this.updateConvoy(r);
    const line=this.stopLine(r);
    const stop=line??(this.sector.id==='ice'?split:undefined);
    if(stop!==undefined&&this.brakeAt===undefined&&(p.input.brake||p.input.drift))
      this.brakeAt=stop-p.s;
    if(line!==undefined&&p.s>=line&&this.wait(r)>0)return this.fail(r.patrol?'signal':'yield');
    const s=this.sector;
    if(s.id==='shuttle'&&!this.split&&this.passWindow(r)<0)return this.fail('behind');
    if(s.id==='ice'&&!this.split){
      if(p.progress>s.zoneEnd)return this.fail('overshoot');
      // Count a continuous stationary hold. Sliding sideways or lifting the
      // brake resets it, even if the car is still between the bars.
      const stopped=p.progress>=split&&(p.input.brake||p.input.drift)&&Math.hypot(p.body.vx,p.body.vy)<1;
      if(stopped&&p.nearestDistance>r.track.at(p.s).width*s.halfWidth)return this.fail('outside');
      this.stopped=stopped?this.stopped+dt:0;
      if(this.stopped+1e-6>=s.hold)this.split=Math.round(time*100)/100;
    }else if(!this.split&&p.progress>=split&&p.progress<split+100){
      if(s.id==='rail'){
        const point=r.track.at(split);
        const lateral=(p.body.y-point.y)*Math.cos(point.heading)-(p.body.x-point.x)*Math.sin(point.heading);
        if(lateral>0)return this.fail('lane');
      }
      this.split=Math.round(time*100)/100;
    }
    if(s.id==='gravel'&&this.split){
      this.slowest=Math.min(this.slowest,speedKmh(r));
      if(this.slowest<s.minSpeed)return this.fail('speed');
    }
    if(p.progress>=end){
      if(!this.split||p.progress>=end+100)return this.fail('route');
      this.time=Math.round(time*100)/100;
    }
  }
}
export const speedKmh=(r:Race)=>Math.round(Math.hypot(r.player.body.vx,r.player.body.vy)*.48);
// The first record is also the reward receipt. Save both in one transaction.
export function recordSector(profile:Profile,run:CleanRun){
  const {sector,time,split}=run,previous=profile.sectors[sector.id];
  if(run.fault||!time||!split||previous&&previous.time<=time)return;
  if(!previous)profile.credits+=sector.reward;
  profile.sectors[sector.id]={time,split};
}
