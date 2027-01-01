import { angleDelta, clamp } from './data.ts';
import type { Body } from './physics.ts';
import type { Track } from './track.ts';
import { crossingClearance, crossingNow, vehicleName, type Civilian, type LaneCar } from './traffic.ts';

export type TrafficAdvice={text:string;clear:boolean;urgent:boolean;until:number};
type Driver=Pick<Body,'x'|'y'|'heading'|'vx'|'vy'|'spec'|'z'>;

// Use the actual position and velocity projected onto the road rather than
// the steering button or screen position. Keep a margin for the turning hull.
export function laneAdvice(track:Pick<Track,'at'>,lane:LaneCar,b:Driver,s:number):TrafficAdvice{
  const p=track.at(s),fx=Math.cos(p.heading),fy=Math.sin(p.heading);
  const side=-(b.x-p.x)*fy+(b.y-p.y)*fx;
  const angle=angleDelta(b.heading,p.heading),support=(Math.abs(Math.sin(angle))*b.spec.length+Math.abs(Math.cos(angle))*b.spec.width)*.5;
  const forward=b.vx*fx+b.vy*fy,sideSpeed=-b.vx*fy+b.vy*fx;
  const eta=Math.max(0,(lane.s-s-(lane.length+b.spec.length)*.5)/Math.max(40,forward-lane.speed));
  const sign=Math.sign(lane.offset),away=-sign*side;
  const margin=12,inside=Math.abs(side)+support+margin<p.width*.5;
  // Also account for lateral movement toward the occupied lane over the
  // immediate reaction window. Do not signal safety while sliding into traffic.
  const predicted=away+Math.min(0,-sign*sideSpeed)*Math.min(.45,eta);
  const clear=inside&&forward>=0&&Math.abs(angle)<.48&&away>support+margin&&predicted>support+margin;
  const target=sign>0?'←':'→',label=lane.speed<0?'대향차':`저속 ${vehicleName(lane)}`;
  const seconds=(Math.ceil(eta*10)/10).toFixed(1);
  const instruction=!inside?'도로 복귀':forward<0||Math.abs(angle)>.7?'방향 확인':clear?target+' 유지':eta<=.7?'감속':target+' 회피';
  return {text:`${lane.speed<0?'↓':'↑'} ${label} ${seconds}초 · ${instruction}`,clear,urgent:eta<=.7,until:clamp(eta/2.15,0,1)};
}

export function crossingAdvice(track:Pick<Track,'at'>,car:Civilian,b:Driver,s:number):TrafficAdvice{
  const p=track.at(s),forward=b.vx*Math.cos(p.heading)+b.vy*Math.sin(p.heading);
  const distance=car.point.s-s-b.spec.length*.5;
  const arrival=Math.max(0,distance/Math.max(40,forward));
  const duration=crossingClearance(car)/Math.abs(car.speed);
  const leave=car.seconds+duration;
  const enter=car.seconds-duration;
  // A conservative decision: if the estimated arrival or crossing interval
  // overlaps traffic, or the car is physically crossing now, recommend braking.
  const crossing=crossingNow(car),overlap=arrival<=leave+.35&&arrival+.55>=enter;
  const brake=crossing||overlap||distance<150;
  const direction=car.speed*car.point.side>0?'→':'←';
  const label=car.bus?'버스':'승용차';
  const seconds=(Math.ceil(Math.max(0,leave)*10)/10).toFixed(1);
  return {text:`⚠ ${label} ${direction} ${seconds}초 · ${brake?'감속':'교차 주의'}`,clear:false,urgent:brake&&arrival<=1.25,until:clamp(leave/(2.65+duration),0,1)};
}
