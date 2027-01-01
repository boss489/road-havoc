import { clamp } from './data.ts';
import { barrierContact } from './physics.ts';
import type { Race } from './race.ts';
import type { Track } from './track.ts';

// Mid-block crossings, away from junctions, shortcuts and pickup lanes.
// One walker at a time, alternating pavements on a fixed 16 s signal.
const sites:Record<number,[number,number]>={1:[9300,23.7],6:[8900,7.6]};
export const hasCrosswalk=(region:number)=>!!sites[region];
export const crosswalkAt=(track:Track)=>hasCrosswalk(track.region)?track.at(sites[track.region][0]):undefined;
type Phase='idle'|'dispatch'|'chase'|'caught'|'clear';
const walk=3.8,nearTime=2.4;
export class Patrol {
  site:ReturnType<Track['at']>;
  private first:number;
  private pass=-1;
  private retreat=0;
  private elapsed=0;
  private far=0;
  private speed=0;
  private lane=0;
  direction=1;
  offset=0;
  signal=false;
  signalRemaining=0;
  walking=false;
  person={x:0,y:0,heading:0,length:16,width:18};
  unit={s:0,x:0,y:0,heading:0,opacity:0};
  phase:Phase='idle';
  heat=0;
  get pursuing(){return this.phase==='dispatch'||this.phase==='chase';}
  get message(){
    switch(this.phase){
      case 'dispatch':return '위험 1 · 경찰 출동';
      case 'chase':return this.heat>0?'위험 2 · 검거 '+Math.ceil(this.heat*99)+'%':'위험 1 · 추격 중';
      case 'caught':return '검거 · 감속 '+Math.max(0,2-this.elapsed).toFixed(1)+'초';
      case 'clear':return '추격 해제';
      default:return '';
    }
  }
  constructor(track:Track,elapsed=0){
    const [s,first]=sites[track.region];
    this.site=track.at(s);
    this.first=first-elapsed;
    this.offset=-this.curb;
    this.position();
  }
  private get curb(){return this.site.width/2+24;}
  private position(){
    const p=this.site;
    this.person.x=p.x-Math.sin(p.heading)*this.offset;
    this.person.y=p.y+Math.cos(p.heading)*this.offset;
    this.person.heading=p.heading;
  }
  approaching(s:number){
    const d=this.site.s-s;
    return this.signal&&d>=-55&&d<1480;
  }
  avoid(s:number,speed:number){
    const d=this.site.s-s;
    if(!this.approaching(s)||d>Math.max(480,speed*1.7))return;
    const forecast=this.offset+this.direction*this.curb/walk*clamp(d/Math.max(150,speed),0,1.8);
    return (forecast>0?-1:1)*(this.site.width/2-48);
  }
  private change(phase:Phase){
    this.phase=phase;this.elapsed=0;this.heat=0;this.far=0;
  }
  reset(){
    this.change('idle');this.unit.opacity=0;this.signal=false;this.signalRemaining=0;
  }
  private cross(r:Race,dt:number){
    const pass=Math.floor((r.time-this.first+8)/16),age=r.time-this.first-pass*16;
    if(pass<0)return;
    if(pass!==this.pass){
      this.direction=this.offset>0?-1:1;
      this.pass=pass;this.retreat=0;
    }
    this.signal=!this.retreat&&age>=-walk-2&&age<walk;
    this.signalRemaining=this.signal?walk-age:0;
    this.walking=Math.abs(age)<walk;
    if(this.retreat){
      this.offset+=clamp(this.retreat-this.offset,-180*dt,180*dt);
      this.walking=this.offset!==this.retreat;
    }else this.offset=this.direction*this.curb*clamp(age/walk,-1,1);
    this.position();
    if(!this.walking||this.retreat||r.cleanRun)return;
    const p=r.player,b=p.body;
    const contact=Math.abs(p.s-this.site.s)<100&&barrierContact(b,this.person);
    if(contact||r.racers.some(a=>a!==p&&a.destroyed<=0&&Math.abs(a.s-this.site.s)<85&&barrierContact(a.body,this.person))){
      // A stopped car simply gives way. A walker always steps to safety,
      // never becomes a damage target or an entry in the scoring system.
      const side=Math.sign(this.offset)||-this.direction;
      this.retreat=side*this.curb;
      this.offset=side*Math.min(this.curb,Math.max(Math.abs(this.offset)+42,54));
      this.position();this.signal=false;this.signalRemaining=0;
      if(contact&&this.phase==='idle'&&Math.hypot(b.vx,b.vy)>85&&b.invincible<=0){
        this.change('dispatch');
        this.unit.s=p.s-285;this.lane=0;this.speed=290;
      }
    }
  }
  update(r:Race,dt:number){
    const p=r.player,b=p.body,u=this.unit;
    if(p.finished||r.result||p.destroyed>0||b.hp<=0){this.reset();return;}
    this.cross(r,dt);
    if(this.phase==='idle')return;
    this.elapsed+=dt;
    if(this.pursuing){
      // The patrol has its own continuous trajectory, never part of the
      // collision grid. Limit closing speed instead of snapping to a car.
      const gap=p.s-u.s;
      this.speed+=clamp(520-this.speed,-420*dt,170*dt);
      u.s+=Math.min(this.speed,Math.max(0,(gap-92)/dt))*dt;
      const point=r.track.at(u.s);
      const dx=Math.cos(point.heading),dy=Math.sin(point.heading);
      // Pick a clear parallel line when the pack is close. The lateral
      // speed limit applies even when another car cuts across that line.
      let best=-Infinity,target=0;
      for(const lane of [-72,0,72]){
        let score=125-Math.abs(lane-this.lane)*.2;
        for(const car of r.racers){
          if(car===p||Math.abs(car.s-u.s)>165||car.destroyed>0)continue;
          const x=car.body.x-point.x,y=car.body.y-point.y;
          score=Math.min(score,Math.hypot((x*dx+y*dy)*.6,y*dx-x*dy-lane));
        }
        if(score>best){best=score;target=lane;}
      }
      this.lane+=clamp(target-this.lane,-145*dt,145*dt);
      u.x=point.x-Math.sin(point.heading)*this.lane;
      u.y=point.y+Math.cos(point.heading)*this.lane;
      u.heading=point.heading;
      u.opacity=Math.min(1,u.opacity+dt*3);
      if(this.phase==='dispatch'&&this.elapsed>=.8)this.change('chase');
      const distance=Math.hypot(b.x-u.x,b.y-u.y);
      if(this.phase==='chase'){
        this.far=distance>565?this.far+dt:0;
        const close=distance<185&&gap>=0&&gap<205&&b.z<18;
        this.heat=clamp(this.heat+(close?1:-1.6)*dt/nearTime,0,1);
        if(this.heat>=1){
          this.change('caught');
          b.vx*=.55;b.vy*=.55;b.forwardSpeed*=.55;b.lateralSpeed*=.55;
        }else if(this.far>.7||this.elapsed>=11||gap< -90)this.change('clear');
      }
    }else{
      u.opacity=Math.max(0,u.opacity-2*dt);
      if(this.phase==='caught'){
        const drag=Math.exp(-1.2*dt);
        b.vx*=drag;b.vy*=drag;b.forwardSpeed*=drag;b.lateralSpeed*=drag;
        if(this.elapsed>=2)this.change('clear');
      }else if(this.elapsed>1.6)this.reset();
    }
  }
}
