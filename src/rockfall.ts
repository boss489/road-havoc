import { STEP, rng } from './data.ts';
import { damage } from './physics.ts';
import type { Track } from './track.ts';
import type { Race } from './race.ts';

// All distances use track coordinates. A car is inside when its centre is in the disk.
export const ROCK_RADIUS=92;
export const ROCK_WARNING=300; // physics ticks, 2.50 s
export const ROCK_SCAR=144;
export const ROCK_FALL=96;
const positions=[.094,.281,.531,.656,.844];
const period=840;
const ticks=(seconds:number)=>Math.round(seconds/STEP);

function site(track:Track,fraction:number,index:number,phase:number){
  const s=track.length*fraction,p=track.at(s),lane=index%2?-60:60;
  return {s,lane,x:p.x-Math.sin(p.heading)*lane,y:p.y+Math.cos(p.heading)*lane,
    first:phase,remaining:phase};
}
export type RockSite=ReturnType<typeof site>;

export class Rockfall {
  sites:RockSite[];
  tick=0;
  private announced?:RockSite;
  readonly seed:number;
  constructor(track:Track,seed:number){
    // Keep the opening predictable. Use a separate random stream from cars/items.
    this.seed=seed>>>0;
    const random=rng(this.seed);
    this.sites=positions.map((f,i)=>site(track,f,i,i===0?570:360+Math.floor(random()*period)));
  }
  sync(time:number){
    this.tick=ticks(time);
    for(const p of this.sites){
      const cycles=Math.max(0,Math.floor((this.tick-p.first+period-ROCK_SCAR-1)/period));
      p.remaining=p.first+period*cycles-this.tick;
    }
  }
  update(race:Race){
    const previous=this.tick;
    this.sync(race.time);
    for(const p of this.sites){
      if(p.remaining>0||this.tick+p.remaining<=previous)continue;
      race.emit('rock',race.racers[0],1,undefined,p.x,p.y);
      for(const r of race.racers){
        const b=r.body;
        if(r.finished||r.destroyed>0||b.z>15||Math.hypot(b.x-p.x,b.y-p.y)>ROCK_RADIUS)continue;
        if(damage(b,26)>0){
          b.vx*=.68;b.vy*=.68;b.forwardSpeed*=.68;b.lateralSpeed*=.68;r.hits++;
          race.emit('warning',r,1,'화산암 피격',p.x,p.y);
        }
      }
    }
  }
  // Keep the countdown stable once announced. A distant strike that will already
  // be over before the car can approach still appears on the map and road.
  alert(s:number,speed:number){
    const site=this.ahead(s);
    if(!site||site.remaining===ROCK_WARNING)this.announced=undefined;
    if(site&&site.s-s<=260+Math.max(720,Math.abs(speed)+240)*site.remaining*STEP)this.announced=site;
    return site===this.announced?site:undefined;
  }
  ahead(s:number){
    return this.sites.find(p=>p.remaining>0&&p.remaining<=ROCK_WARNING&&p.s-s>=-ROCK_RADIUS&&p.s-s<=2400);
  }
}
