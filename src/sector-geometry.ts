import type { Sector } from './clean-run.ts';
import type { Body } from './physics.ts';
import type { Point, Sample, Track } from './track.ts';

// The shortcut has a different length from the bend it bypasses. Measure
// signed world distances from the ramp lip (10 units per displayed metre).
export const jump={
  id:'jump',region:4,name:'EAGLE JUMP',title:'절벽 점프',start:-500,split:560,zoneEnd:620,end:1480,
  halfWidth:42,boostStart:-340,boostEnd:-215,offset:0,gold:3.9,silver:4.4,limit:7,reward:400,
  hint:'파란 화살표에서 NITRO를 켜세요. 점프대에서 56~62m 떨어진 노란 칸에 착지하고 흰 선 사이로 달리세요.'
} as const;

export const slalom={
  id:'slalom',region:8,name:'SKYLINE SLALOM',title:'언덕 슬라럼',start:300,split:1650,end:2800,
  gates:[{s:920,side:-1},{s:1650,side:1},{s:2350,side:-1}],inner:20,outer:130,
  offset:0,gold:6.35,silver:7.3,limit:11,reward:650,
  hint:'왼쪽 → 오른쪽 → 왼쪽 순서로 파란 문을 지나세요. 흰 표시가 파란 칸에 들어오면 다음 방향으로 살짝 트세요.'
} as const;

// Spawn, map, road paint and scoring must all use the same route.
export function sectorPoint(track:Track,sector:Sector,d:number):Sample{
  if(sector.id!=='jump')return track.at(d);
  const ramp=track.shortcut[14],first=track.shortcut[0],last=track.shortcut.at(-1)!;
  const scale=(last.s-first.s)/Math.hypot(last.x-first.x,last.y-first.y);
  return {...ramp,x:ramp.x+d*Math.cos(ramp.heading),y:ramp.y+d*Math.sin(ramp.heading),s:ramp.s+d*scale};
}

export function project(point:Sample,body:Point){
  const x=body.x-point.x,y=body.y-point.y,c=Math.cos(point.heading),s=Math.sin(point.heading);
  return {along:x*c+y*s,side:y*c-x*s};
}

// Intersect the actual 120 Hz centre path with the gate plane. Nearest
// road samples are too coarse to tell which side crossed at speed.
export function gateCrossing(point:Sample,body:Body){
  const from=project(point,{x:body.px,y:body.py}),to=project(point,body);
  if(from.along>=0||to.along<0)return;
  return from.side+(to.side-from.side)*(-from.along)/(to.along-from.along);
}
