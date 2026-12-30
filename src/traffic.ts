import { STEP, clamp } from './data.ts';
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

// Endpoints include the visible approaches. Positive speed follows the
// racing line on the right. The opposite lane always stays open.
type Route={kind?:'utility'|'pace'|'shuttle';start:number;end:number;speed:number;first:number;bus:boolean};
const routes:Record<number,Route[]>={
  // One easy pass after the harbour, and one on the wide championship
  // straight. The other four additions have two separated encounters.
  0:[{start:10450,end:11300,speed:94,first:27.6,bus:false,kind:'utility'}],
  1:[{start:5490,end:4900,speed:-122,first:13.6,bus:false},
     {start:6190,end:6700,speed:85,first:16.6,bus:true}],
  2:[{start:3810,end:3200,speed:-114,first:9.25,bus:false},
     {start:5170,end:5410,speed:54,first:13.7,bus:false}],
  3:[{start:3820,end:4500,speed:108,first:13.2,bus:false},
     {start:7460,end:6810,speed:-118,first:20.6,bus:false}],
  4:[{start:3300,end:4320,speed:112,first:8.75,bus:true},
     {start:14100,end:12650,speed:-158,first:30.5,bus:false}],
  5:[{start:1550,end:2590,speed:92,first:5.3,bus:true,kind:'shuttle'},
     {start:7480,end:6920,speed:-102,first:15.5,bus:false,kind:'utility'}],
  6:[{start:7250,end:9100,speed:118,first:20,bus:true},
     {start:11000,end:10220,speed:-134,first:25.4,bus:false}],
  7:[{start:4520,end:5890,speed:96,first:11.3,bus:false,kind:'utility'},
     {start:11850,end:11160,speed:-108,first:26.8,bus:false,kind:'utility'}],
  8:[{start:3270,end:1770,speed:-163,first:4.9,bus:false,kind:'pace'},
     {start:11300,end:12100,speed:141,first:28,bus:false,kind:'pace'}],
  9:[{start:13840,end:14440,speed:96,first:40.35,bus:false,kind:'pace'}]
};
export const hasTraffic=(region:number)=>!!routes[region];
export const vehicleName=(c:LaneCar)=>c.route.kind==='utility'?'작업차':c.route.kind==='pace'?'페이스카':c.route.kind==='shuttle'?'셔틀':c.bus?'버스':'승용차';
const approach=1.75,departure=.7;
function laneCar(route:Route){
  const {bus,speed,start,end}=route;
  return {route,bus,speed,length:bus?126:74,width:bus?47:37,duration:(end-start)/speed,
    pass:-1,hit:0,visible:false,active:false,opacity:0,remaining:0,s:0,offset:0,x:0,y:0,heading:0};
}
export type LaneCar=ReturnType<typeof laneCar>;

function place(track:Track,c:LaneCar,t:number){
  const {start,first}=c.route,period=c.duration+2.4;
  const elapsed=t-first+c.duration*.5;
  const pass=Math.floor(elapsed/period),age=elapsed-pass*period;
  if(pass!==c.pass){c.hit=0;c.pass=pass;}
  c.visible=pass>=0&&age<c.duration;
  c.remaining=c.duration-age-departure;
  c.active=c.visible&&age>=approach&&c.remaining>0;
  c.opacity=c.visible?clamp(Math.min(age/approach,(c.duration-age)/departure),0,1):0;
  c.s=start+c.speed*Math.min(age,c.duration);
  const p=track.at(c.s);
  c.offset=Math.sign(c.speed)*p.width*.235;
  c.x=p.x-Math.sin(p.heading)*c.offset;
  c.y=p.y+Math.cos(p.heading)*c.offset;
  c.heading=p.heading+(c.speed<0?Math.PI:0);
}

export class Traffic{
  cars:Civilian[];
  lanes:LaneCar[];
  private track:Track;
  constructor(track:Track){
    this.track=track;
    this.lanes=(routes[track.region]??[]).map(laneCar);
    this.cars=junctions(track).map(vehicle);
    this.sync(0);
  }
  // Guests evaluate the same periodic lanes at authoritative host time.
  sync(time:number){
    const t=Math.round(time/STEP)*STEP;
    for(const c of this.lanes)place(this.track,c,t);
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
  // The player and AI read the same closing distance. Ignore vehicles
  // that will have left the stretch before a racer could catch them.
  laneAhead(s:number,speed:number){
    for(const c of this.lanes){
      if(!c.visible||c.remaining<=0)continue;
      const d=c.s-s,closing=speed-c.speed,reach=50+c.length*.5;
      if(d< -reach||closing<15&&d>reach)continue;
      if(d-reach<=Math.max(40,closing)*Math.min(2.15,c.remaining))return c;
    }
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
    for(const c of this.lanes){
      if(!c.visible||c.remaining<=0)continue;
      for(const r of race.racers){
        const b=r.body,bit=1<<r.id;
        if(r.finished||r.destroyed>0||(c.hit&bit)||Math.abs(c.s-r.s)>190)continue;
        if(!c.active){
          // Never arm a vehicle under a driver during its entrance.
          if(Math.hypot(b.x-c.x,b.y-c.y)<(c.length+b.spec.length)/2+24)c.hit|=bit;
          continue;
        }
        if(!barrierContact(b,c))continue;
        c.hit|=bit;
        const forward=b.vx*Math.cos(c.heading)+b.vy*Math.sin(c.heading);
        const closing=(forward-Math.abs(c.speed))*Math.sign(c.speed);
        // No rear-end penalty when a faster civilian catches a braking racer.
        if(closing<28)continue;
        const intensity=clamp(closing/640,0,1);
        if(!damage(b,(c.bus?19:16)*intensity))continue;
        const scale=1-intensity*(c.bus ? .34 : .3);
        b.vx*=scale;b.vy*=scale;b.forwardSpeed*=scale;b.lateralSpeed*=scale;
        r.hits++;
        race.emit('collision',r,90+180*intensity,c.speed<0?'대향차 접촉':`저속 ${vehicleName(c)} 접촉`,b.x,b.y);
      }
    }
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
