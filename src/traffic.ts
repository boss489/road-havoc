import { STEP } from './data.ts';
import { barrierContact, damage } from './physics.ts';
import type { Track } from './track.ts';
import type { Race } from './race.ts';

// Public streets run east/west. Distances locate the two edges of town on
// unwrapped lap geometry. No junction is picked relative to a driver's position.
const plans:Record<number,[number,number,number,number][]> = {
  // distance, first centre crossing (seconds), east/west, first vehicle (1 = bus)
  1:[[1630,4.59,1,0],[8015,18.8,-1,1]],
  2:[[1710,4.72,1,1],[6350,16.2,-1,0]],
  3:[[1620,4.78,-1,0]],
  4:[[1740,4.67,-1,0]]
};
export const hasDistrict=(region:number)=>!!plans[region];
export function junctions(track:Track){
  return (plans[track.region]??[]).map(([s,first,dir,bus])=>{
    const p=track.at(s);
    return {x:p.x,y:p.y,s,first,dir,bus:!!bus,width:p.width,side:p.heading<0?1:-1,
      west:p.x-930,east:p.x+(track.region===4?490:930)};
  });
}
export type Junction=ReturnType<typeof junctions>[number];
const interval=14;
function vehicle(point:Junction){
  return {point,x:0,y:0,heading:0,length:0,width:0,pass:-1,speed:0,seconds:0,bus:false,visible:false,hit:0};
}
export type Civilian=ReturnType<typeof vehicle>;
export function crossingNow(c:Civilian){
  return Math.abs(c.x-c.point.x)<(c.point.width+c.length)/2+30;
}

export class Traffic{
  cars:Civilian[];
  constructor(track:Track){
    this.cars=junctions(track).map(vehicle);
    this.sync(0);
  }
  // Guests evaluate the same periodic lanes at authoritative host time.
  sync(time:number){
    const t=Math.round(time/STEP)*STEP;
    for(const c of this.cars){
      const j=c.point,pass=Math.floor((t-j.first)/interval+.5),reverse=pass%2!==0;
      if(pass!==c.pass){c.hit=0;c.pass=pass;}
      c.bus=j.bus!==reverse;
      const dir=reverse?-j.dir:j.dir;
      c.speed=dir*(c.bus?142:215);
      c.seconds=j.first+interval*pass-t;
      c.length=c.bus?126:74;c.width=c.bus?47:37;
      c.x=j.x-c.speed*c.seconds;c.y=j.y+dir*30;
      c.heading=dir>0?0:Math.PI;
      c.visible=c.x>j.west&&c.x<j.east;
    }
  }
  ahead(s:number){
    return this.cars.find(c=>c.point.s-s>=-90&&c.point.s-s<2120&&c.seconds<=2.65&&
      (c.seconds>0||crossingNow(c)));
  }
  avoid(s:number,speed:number){
    const c=this.ahead(s);
    if(!c)return;
    const d=c.point.s-s;
    if(d>Math.max(420,speed*1.45))return;
    const lateral=(d/Math.max(speed,150)-c.seconds)*c.speed*c.point.side;
    if(Math.abs(lateral)>c.point.width*.5+c.length/2+65)return;
    // Pass behind the tail when possible. Take the far lane if the nose
    // has not reached the centre yet. Brake if the chosen lane is full.
    const direction=(lateral*c.speed*c.point.side < -12?1:-1)*Math.sign(c.speed)*c.point.side;
    return direction*(c.point.width*.5-31);
  }
  update(race:Race){
    this.sync(race.time);
    for(const c of this.cars){
      if(!c.visible||Math.abs(c.x-c.point.x)>(c.point.width+c.length)/2+70)continue;
      for(const r of race.racers){
        const b=r.body,bit=1<<r.id;
        if(r.finished||r.destroyed>0||(c.hit&bit)||!barrierContact(b,c))continue;
        c.hit|=bit; // one encounter even when a shield expires during contact
        if(!damage(b,c.bus?19:12))continue;
        const scale=c.bus ? .64 : .76;
        b.vx*=scale;b.vy*=scale;b.forwardSpeed*=scale;b.lateralSpeed*=scale;
        r.hits++;
        race.emit('collision',r,c.bus?285:190,c.bus?'버스 접촉':'승용차 접촉',b.x,b.y);
      }
    }
  }
}
