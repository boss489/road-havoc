import { STEP, clamp } from './data.ts';
import { CIRCUITS } from './circuits.ts';
import type { Race, Racer } from './race.ts';
import { track } from './track.ts';

export const harborEntry=track.length*.426,harborExit=track.length*.468;
export const warningTime=1.2,recoveryTime=1.5;
export const goals={classic:'항구 코너 탈출 후 한 대 추월',combat:'돌진 회피 후 표적에 반격',time:'항구 코너 개인 기록 경신'};

function offset(driver:Racer){
  const point=track.at(driver.s);
  return (driver.body.y-point.y)*Math.cos(point.heading)-(driver.body.x-point.x)*Math.sin(point.heading);
}

interface Charge {
  attacker:Racer; lane:number; phase:'warning'|'rush'|'recovery'|'hit'; remaining:number;
}

function escapeOpen(race:Race,attacker:Racer,lane:number){
  const player=race.player;
  const margin=track.at(player.s).width/2-player.body.spec.width/2-24;
  return [-margin,margin].some(side=>Math.abs(side-lane)>64&&race.racers.every(other=>
    other===player||other===attacker||other.destroyed>0||other.progress-player.progress>320||
    player.progress-other.progress>130||Math.abs(offset(other)-side)>64));
}

export class Sunset {
  achieved=false;
  entered=0;
  best=0;
  previousBest=0;
  last=0;
  invalid=false;
  private gaps=new Map<Racer,number>();
  charge?:Charge;
  private nextAttack=1.5;
  private counterUntil=0;
  counterTarget?:Racer;
  private promptKey='';
  private promptUntil=0;

  prompt(key:'start'|'pass'|'counter'|'sector'|'invalid'|'result'|'achieved',now:number,message:string){
    if(this.promptKey!==key){
      this.promptKey=key;
      this.promptUntil=(key==='start'?0:now)+2.2;
    }
    return now<this.promptUntil?message:'';
  }

  reset(driver:Racer){
    this.gaps.delete(driver);
    if(driver.id===0){
      if(this.entered)this.invalid=true;
      this.entered=0;this.gaps.clear();
    }
    if(driver.id===0||driver===this.charge?.attacker)this.charge=undefined;
    if(driver.id===0||driver===this.counterTarget)this.counterTarget=undefined;
  }

  sector(race:Race,previous:number,offroad:boolean){
    const player=race.player,position=player.s,delta=position-previous;
    if(previous<harborEntry&&position>=harborEntry&&delta<130){
      this.entered=race.time;this.invalid=false;
    }
    if(!this.entered)return;
    if(offroad||delta<0||delta>=130||player.destroyed>0){
      this.entered=0;this.invalid=true;return;
    }
    if(position>=harborExit){
      this.last=Math.round((race.time-this.entered)/STEP)*STEP;
      this.previousBest=this.best;
      if(!this.best||this.last<this.best)this.best=this.last;
      this.entered=0;
    }
  }

  passes(race:Race){
    const player=race.player;
    if(this.achieved)return;
    if(player.s<harborExit||player.s>=track.shortcutStart||player.destroyed>0||player.body.invincible>0){
      this.gaps.clear();return;
    }
    for(const other of race.racers){
      if(other===player)continue;
      const gap=other.progress-player.progress;
      if(other.destroyed>0||other.finished||other.body.invincible>0||other.body.hp<=0||
        Math.hypot(other.body.x-player.body.x,other.body.y-player.body.y)>210){
        this.gaps.delete(other);continue;
      }
      if((this.gaps.get(other)??0)>0&&gap<0&&player.body.forwardSpeed>0){
        this.achieved=true;return;
      }
      if(gap!==0)this.gaps.set(other,gap);
    }
  }

  attack(race:Race,dt:number){
    const player=race.player;
    if(this.counterTarget&&(race.time>this.counterUntil||this.counterTarget.destroyed>0||player.destroyed>0))this.counterTarget=undefined;
    const charge=this.charge;
    if(!charge){
      if(race.time<this.nextAttack||player.destroyed>0||player.body.forwardSpeed<140||player.finished)return;
      const fraction=player.s/track.length;
      if(!(fraction<.106||fraction>.13&&fraction<.185||fraction>.765&&fraction<.8))return;
      const attacker=race.racers.find(other=>{
        const gap=player.progress-other.progress;
        return other!==player&&gap>=85&&gap<260&&!other.finished&&other.destroyed<=0&&other.body.forwardSpeed>110&&Math.abs(offset(other))<108;
      });
      const lane=clamp(offset(player),-74,74);
      if(!attacker||!escapeOpen(race,attacker,lane))return;
      this.charge={attacker,lane,phase:'warning',remaining:warningTime};
      this.nextAttack=race.time+8;
      race.emit('warning',player,1,'IRON CHARGE · DODGE');
      return;
    }
    const {attacker,lane,phase}=charge,body=attacker.body;
    if(phase!=='hit'&&(attacker.destroyed>0||player.destroyed>0||attacker.finished||player.finished)){this.charge=undefined;return;}
    charge.remaining-=dt;
    if(charge.remaining>1e-8)return;
    if(phase==='warning'){
      const gap=player.progress-attacker.progress;
      if(gap<70||gap>600||!escapeOpen(race,attacker,lane)){this.charge=undefined;return;}
      charge.phase='rush';charge.remaining=.8;
      body.boostTime=body.shieldTime=body.ramTime=charge.remaining;
      const speed=Math.max(560,body.forwardSpeed);
      body.vx=Math.cos(body.heading)*speed;body.vy=Math.sin(body.heading)*speed;
    }else if(phase==='rush'){
      charge.phase='recovery';charge.remaining=recoveryTime;
      if(race.mode==='boss'){attacker.item=CIRCUITS[race.track.region].boss.item;attacker.itemCooldown=recoveryTime;}
      else {this.counterTarget=attacker;this.counterUntil=race.time+4;}
    }else this.charge=undefined;
  }

  contact(player:Racer,other:Racer,impact:number,time:number){
    const charge=this.charge;
    if(charge?.attacker===other&&charge.phase==='rush'){
      charge.phase='hit';charge.remaining=1;
    }else if(impact>35&&player.body.forwardSpeed>0&&other.progress>=player.progress)this.counter(other,time);
  }

  counter(other:Racer,time:number){
    if(this.counterTarget===other&&time<=this.counterUntil)this.achieved=true;
  }

}
