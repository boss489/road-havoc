import { STEP, rng, angleDelta } from './data.ts';
import { damage, type Body } from './physics.ts';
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

// Road-relative lane guidance uses the actual car position, not the map,
// camera or previous steering input. The extra 12 units are a conservative
// display-only margin; the collision disk remains exactly ROCK_RADIUS.
export function rockAdvice(track:Pick<Track,'at'>,site:RockSite,body:Pick<Body,'x'|'y'|'heading'|'forwardSpeed'>,s:number){
  const p=track.at(s),side=-Math.sin(p.heading)*(body.x-p.x)+Math.cos(p.heading)*(body.y-p.y);
  const away=Math.sign(side)===-Math.sign(site.lane)&&Math.abs(side-site.lane)>ROCK_RADIUS+12;
  const onRoad=Math.abs(side)<p.width*.5-12,forward=body.forwardSpeed>=0&&Math.abs(angleDelta(body.heading,p.heading))<Math.PI*.5;
  const clear=away&&onRoad&&forward;
  const danger=site.lane>0?'오른쪽':'왼쪽',arrow=site.lane>0?'←':'→';
  const instruction=away&&!onRoad?'도로 복귀':arrow+' '+(!forward?'차선':clear?'유지':'회피');
  return {clear,urgent:site.remaining<=120,
    text:`⚠ ${danger} 낙석 ${(Math.ceil(site.remaining/12)/10).toFixed(1)}초 · ${instruction}`};
}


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
        if(r.finished||r.destroyed>0)continue;
        const distance=Math.hypot(b.x-p.x,b.y-p.y);
        if(b.z>15||distance>ROCK_RADIUS){
          // A nearby real pass or airborne dodge earns feedback, not credits,
          // score or nitro; never congratulate a distant or stationary car.
          if(distance<=ROCK_RADIUS+160&&Math.abs(r.s-p.s)<=220&&b.forwardSpeed>50)
            race.emit('near',r,1,'화산암 회피 성공',b.x,b.y);
          continue;
        }
        if(damage(b,26)>0){
          b.vx*=.68;b.vy*=.68;b.forwardSpeed*=.68;b.lateralSpeed*=.68;r.hits++;
          race.emit('warning',r,1,'화산암 피격',p.x,p.y);
        }else if(b.shieldTime>0){
          race.emit('near',r,1,'보호막으로 낙석 방어',b.x,b.y);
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
