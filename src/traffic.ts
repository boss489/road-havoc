import { STEP, clamp } from './data.ts';
import { damage } from './physics.ts';
import { resolveTrafficContact,type TrafficHull } from './traffic-contact.ts';
import { TrafficPass } from './traffic-pass.ts';
import type { Track } from './track.ts';
import type { Race } from './race.ts';

// Public streets run east/west. Distances locate the two edges of town on
// unwrapped lap geometry. No junction is picked relative to a driver's position.
const plans:Record<number,[number,number,number,number][]> = {
  // distance, first centre crossing (seconds), east/west, first vehicle (1 = bus)
  1:[[1630,4.59,1,0],[8015,18.8,-1,1]],
  2:[[1710,4.72,1,1],[6350,16.2,-1,0]],
  3:[[1620,4.78,-1,0]],
  4:[[1740,4.67,-1,0]],
  6:[[1600,4.65,1,1]]
};
export const hasDistrict=(region:number)=>region>=1&&region<=4;
export const hasRoadJunctions=(region:number)=>!!plans[region];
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
export const crossingClearance=(c:Civilian)=>(c.point.width+c.length)/2+30;
export function crossingNow(c:Civilian){
  return Math.abs(c.x-c.point.x)<crossingClearance(c);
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
  5:[{start:1750,end:3100,speed:92,first:5.3,bus:true,kind:'shuttle'},
     {start:12400,end:11350,speed:-102,first:26.5,bus:false,kind:'utility'}],
  6:[{start:5200,end:5780,speed:108,first:13.5,bus:true},
     {start:15100,end:14400,speed:-124,first:32.4,bus:false}],
  7:[{start:5000,end:5660,speed:96,first:13.5,bus:false,kind:'utility'},
     {start:7000,end:6150,speed:-108,first:17.8,bus:false,kind:'utility'}],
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

// Two orange work trucks already rolling at GO on the closed village climb.
// The existing lane clock puts each 200 units past its start at t=0.
export const villageConvoy=()=>[800,1300].map(start=>laneCar({
  kind:'utility',start,end:start+1600,speed:100,first:6,bus:false
}));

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
  private contactTimes=new WeakMap<object,Map<number,number>>();
  private passFeedback=new WeakMap<LaneCar,Map<number,TrafficPass>>();
  private passFor(c:LaneCar,id:number){
    let racers=this.passFeedback.get(c);if(!racers){racers=new Map();this.passFeedback.set(c,racers);}
    let state=racers.get(id);if(!state){state=new TrafficPass();racers.set(id,state);}
    return state;
  }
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
  // Collision response continues each physics tick. Only the damage, hit
  // statistic and feedback are throttled per racer/vehicle contact, never solidity.
  private contact(race:Race,c:LaneCar|Civilian,hull:TrafficHull,label:string,armed:boolean){
    let last=this.contactTimes.get(c);if(!last){last=new Map();this.contactTimes.set(c,last);}
    for(const r of race.racers){
      if(r.finished||r.destroyed>0)continue;
      const b=r.body,bit=1<<r.id;
      const hit=resolveTrafficContact(b,hull);
      if(!hit){if(Math.hypot(b.x-c.x,b.y-c.y)>(c.length+b.spec.length)/2+65){last.delete(r.id);c.hit&=~bit;}continue;}
      if('route' in c&&race.humanIds.has(r.id))this.passFor(c,r.id).contact(c.pass);
      race.cleanRun?.fail(race.cleanRun.sector.id==='convoy'?'truck':'bus');
      // Fade-in/fade-out remains solid when visible; no surprise damage when
      // an encounter spawns alongside a racer. A shield blocks damage only.
      if(!armed||hit.speed<28||last.has(r.id))continue;
      last.set(r.id,race.time);c.hit|=bit;
      const intensity=clamp(hit.speed/640,0,1),mass=clamp((c.bus?2800:1500)/b.spec.mass,.55,2.5);
      damage(b,(c.bus?25:18)*intensity*clamp(Math.sqrt(mass),.72,1.4));
      r.hits++;race.collisionCount++;
      const event=race.emit('collision',r,hit.speed,label,hit.x,hit.y);
      Object.assign(event,{impactKind:'traffic',normalX:hit.nx,normalY:hit.ny,impactHeavy:c.bus});
    }
  }
  update(race:Race,dt=STEP){
    this.sync(race.time+(race.cleanRun?.sector.offset??0));
    for(const c of this.lanes){
      if(!c.visible||c.opacity<.1){this.contactTimes.delete(c);continue;}
      const p=this.track.at(c.s-c.speed*dt),offset=Math.sign(c.speed)*p.width*.235;
      const px=p.x-Math.sin(p.heading)*offset,py=p.y+Math.cos(p.heading)*offset;
      this.contact(race,c,{...c,px,py,vx:(c.x-px)/dt,vy:(c.y-py)/dt},c.speed<0?'대향차 접촉':`저속 ${vehicleName(c)} 접촉`,c.active);
      if(!race.cleanRun&&!race.practice){
        const road=this.track.at(c.s),fx=Math.cos(road.heading),fy=Math.sin(road.heading);
        for(const r of race.racers){
          if(!race.humanIds.has(r.id)||r.finished||r.destroyed>0)continue;
          const b=r.body,dx=c.x-b.x,dy=c.y-b.y,along=dx*fx+dy*fy,side=Math.abs(-dx*fy+dy*fx);
          const p=this.track.at(r.s),offset=-(b.x-p.x)*Math.sin(p.heading)+(b.y-p.y)*Math.cos(p.heading);
          const driving=b.z<1&&b.invincible<=0&&b.vx*fx+b.vy*fy>60&&Math.abs(offset)<p.width*.5-b.spec.width*.5&&b.forwardSpeed-c.speed>30;
          if(this.passFor(c,r.id).sample(c.pass,c.active,along,side,(c.length+b.spec.length)*.5,(c.width+b.spec.width)*.5,driving))
            race.emit('near',r,1,c.speed<0?'대향차 회피 성공':vehicleName(c)+' 추월 성공',b.x,b.y);
        }
      }
    }
    for(const c of this.cars){
      if(!c.visible||Math.abs(c.x-c.point.x)>(c.point.width+c.length)/2+70){this.contactTimes.delete(c);continue;}
      this.contact(race,c,{...c,px:c.x-c.speed*dt,py:c.y,vx:c.speed,vy:0},c.bus?'버스 접촉':'승용차 접촉',true);
    }
  }
}
