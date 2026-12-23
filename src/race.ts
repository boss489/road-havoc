import { AI_NAMES, CARS, ITEMS, ITEM_LABELS, PERSONALITIES, STEP, angleDelta, clamp, emptyUpgrades, rng, tuned, type Item, type Mode, type Personality, type Upgrades } from './data.ts';
import { createBody, damage, neutralInput, obbContact, resolveCollision, refillNitro, stepBody, sweptContact, type Body, type Input } from './physics.ts';
import { track } from './track.ts';
export interface Racer { id:number; name:string; body:Body; input:Input; personality:Personality; s:number; previousS:number; progress:number; gate:number; lap:number; lastLap:number; laps:number[]; finished:number; hint:number; item:Item|null; itemCooldown:number; destroyed:number; recovery:number; lane:number; shortcut:boolean; kills:number; respawns:number; hits:number; nearMisses:number; boosts:number; wasBoosting:boolean; topSpeed:number; airTime:number; slip:number; nearestDistance:number;recoveries:number;wrecks:number;errorTime:number }
export interface RaceEvent { type:'collision'|'explosion'|'shot'|'boost'|'drift'|'jump'|'pickup'|'finish'|'lap'|'warning'|'emp'|'near'|'item'; x:number; y:number; value:number; racer:number; text?:string; item?:Item }
export interface Projectile { id:number; x:number; y:number; px:number; py:number; heading:number; speed:number; owner:number; target:number; life:number; type:'missile'|'bullet'; damage:number }
export interface Hazard { id:number; x:number; y:number; owner:number; life:number; arm:number; type:'mine'|'oil'|'airstrike'|'crate'; radius:number }
export interface Pickup { x:number; y:number; s:number; kind:'item'|'boost'|'jump'; cooldown:number }
export interface Result { position:number; time:number; bestLap:number; speed:number; drift:number; boosts:number; kills:number; near:number; air:number; base:number; bonus:number; total:number; clean:boolean; noRespawn:boolean; comeback:boolean; mode:Mode }
export class Race {
  racers:Racer[]=[]; projectiles:Projectile[]=[]; hazards:Hazard[]=[]; pickups:Pickup[]=[]; events:RaceEvent[]=[];
  mode:Mode; time=0; countdown=3; tick=0; paused=false; result:Result|null=null; random:()=>number; nextId=1; playerAutopilot=false; elapsed=0; collisionCount=0; bossCooldown=7;bossWindup=0;ghostFrames:number[][]=[];wrongWayTime=0;
  constructor(carId:string,upgrades:Upgrades,mode:Mode='classic',seed=Date.now(),count=8) {
    this.mode=mode;this.random=rng(seed);
    const total=mode==='time'?1:mode==='boss'?2:count;
    for(let i=0;i<total;i++) {
      const s=-95-Math.floor(i/2)*115, p=track.at(s),lane=i%2===0?-53:53;
      let spec=i===0?tuned(CARS.find(c=>c.id===carId)??CARS[0],upgrades):CARS[(i+Math.floor(this.random()*6))%CARS.length];
      if(mode==='boss'&&i===1)spec={...CARS[1],id:'bison',name:'BLACK BISON',hp:245,mass:2100,acceleration:240,color:'#292c35'};
      const b=createBody(spec,i===0?upgrades:emptyUpgrades(),p.x-Math.sin(p.heading)*lane,p.y+Math.cos(p.heading)*lane,p.heading);
      this.racers.push({id:i,name:i===0?'YOU':mode==='boss'?'JACK IRON':AI_NAMES[i-1],body:b,input:neutralInput(),personality:PERSONALITIES[i%5],s:p.s,previousS:p.s,progress:s,gate:0,lap:1,lastLap:0,laps:[],finished:0,hint:-1,item:null,itemCooldown:2+i,destroyed:0,recovery:0,lane,shortcut:i%4===0,kills:0,respawns:0,hits:0,nearMisses:0,boosts:0,wasBoosting:false,topSpeed:0,airTime:0,slip:0,nearestDistance:0,recoveries:0,wrecks:0,errorTime:0});
    }
    for(const fraction of [.085,.235,.415,.60,.80,.94])for(const offset of [-65,65]){
      const p=track.at(track.length*fraction);this.pickups.push({x:p.x-Math.sin(p.heading)*offset,y:p.y+Math.cos(p.heading)*offset,s:p.s,kind:'item',cooldown:0});
    }
    for(const fraction of [.34,.87]){const p=track.at(track.length*fraction);this.pickups.push({x:p.x,y:p.y,s:p.s,kind:'boost',cooldown:0});}
    const jump=track.shortcut[14];this.pickups.push({x:jump.x,y:jump.y,s:jump.s,kind:'jump',cooldown:0});
    for(let i=0;i<9;i++){const p=track.at(track.length*(.59+i*.006)),offset=(i%2?1:-1)*105;this.hazards.push({id:this.nextId++,x:p.x-Math.sin(p.heading)*offset,y:p.y+Math.cos(p.heading)*offset,owner:-1,life:9999,arm:0,type:'crate',radius:24});}
  }
  get player(){return this.racers[0];}
  get standings(){return [...this.racers].sort((a,b)=>a.finished&&b.finished?a.finished-b.finished:a.finished?-1:b.finished?1:b.progress-a.progress);}
  emit(type:RaceEvent['type'],r:Racer,value=1,text?:string,x=r.body.x,y=r.body.y,item?:Item){this.events.push({type,x,y,value,racer:r.id,text,item});}
  ai(r:Racer) {
    const b=r.body,speed=Math.hypot(b.vx,b.vy),p=track.at(r.s), look=150+speed*.46;
    let target=track.at(r.s+look), maxCurve=0;
    for(const d of [60,200,380,540])maxCurve=Math.max(maxCurve,Math.abs(track.at(r.s+d).curvature));
    let lane=r.lane*.62;
    for(const other of this.racers){if(other===r||other.destroyed>0)continue;const dx=other.body.x-b.x,dy=other.body.y-b.y,ahead=dx*Math.cos(b.heading)+dy*Math.sin(b.heading),side=-dx*Math.sin(b.heading)+dy*Math.cos(b.heading);if(ahead>0&&ahead<190&&Math.abs(side)<65)lane+=r.personality==='aggressive'&&ahead<110?side*.3:side>0?-45:45;if(r.personality==='defensive'&&ahead<0&&ahead>-180&&Math.abs(side)<90)lane+=side*.5;}
    lane=clamp(lane,-85,85);
    if(r.shortcut&&r.s>track.shortcutStart-160&&r.s<track.shortcutEnd-80){
      const fraction=clamp((r.s+look-track.shortcutStart)/(track.shortcutEnd-track.shortcutStart),0,1);target=track.shortcut[Math.floor(fraction*60)];lane=0;maxCurve=Math.max(maxCurve,.001);
    }
    const tx=target.x-Math.sin(target.heading)*lane,ty=target.y+Math.cos(target.heading)*lane;
    const error=angleDelta(Math.atan2(ty-b.y,tx-b.x),b.heading);
    const targetSpeed=clamp(Math.sqrt(215/Math.max(.0006,maxCurve)),180,b.spec.speed*.91)*(r.personality==='technical'?.98:r.personality==='speedster'?1.05:1);
    const mistake=(r.personality==='chaotic'?Math.sin(this.time*.9+r.id)*.045:0)+(r.errorTime>0?.12:0);
    r.input.steer=clamp(error*2.1+mistake,-1,1);
    r.input.throttle=speed<targetSpeed?1:.12;
    r.input.brake=speed>targetSpeed+38 || (Math.abs(error)>1.2&&speed>160);
    r.input.drift=Math.abs(p.curvature)>.0016&&speed>240&&Math.abs(error)>.15&&Math.abs(error)<.7&&r.nearestDistance<100;
    r.input.boost=b.nitro>(r.personality==='speedster'?20:35)&&maxCurve<(r.personality==='speedster'?.0013:.0011)&&Math.abs(error)<.16;
    r.input.item=!!r.item&&r.itemCooldown<=0;
    if(r.nearestDistance>180){r.input.throttle=speed<150?1:.1;r.input.brake=speed>160;r.input.drift=false;r.input.boost=false;}
  }
  reset(r:Racer,penalty=true) {
    const safeS=Math.min(r.progress, r.gate*track.length/track.gates)-65,p=track.at(safeS);
    r.body.x=p.x;r.body.y=p.y;r.body.px=p.x;r.body.py=p.y;r.body.heading=r.body.previousHeading=p.heading;r.body.vx=Math.cos(p.heading)*100;r.body.vy=Math.sin(p.heading)*100;r.body.angularVelocity=0;r.body.steeringAngle=0;r.body.forwardSpeed=100;r.body.lateralSpeed=0;r.body.driftAngle=0;r.body.gripRecovery=1;r.body.z=0;r.body.vz=0;r.body.invincible=2.5;r.body.drifting=false;r.body.driftCharge=0;
    r.s=p.s;r.previousS=p.s;r.progress=safeS;r.hint=-1;r.recovery=0;
    if(penalty){r.respawns++;r.body.nitro=Math.max(0,r.body.nitro-12);}
  }
  update(dt=STEP) {
    if(this.paused)return;
    this.tick++;this.elapsed+=dt;
    if(this.countdown>0){this.countdown-=dt;return;}
    this.time+=dt;
    if(this.mode==='time'&&this.tick%12===0&&!this.player.finished){const b=this.player.body;this.ghostFrames.push([this.time,b.x,b.y,b.heading]);}
    if(this.mode==='boss'){
      const boss=this.racers[1];this.bossCooldown-=dt;
      if(this.bossCooldown<=0&&boss.destroyed<=0){this.bossCooldown=10;this.bossWindup=1.1;this.emit('warning',this.player,1,'IRON CHARGE · DODGE');}
      if(this.bossWindup>0){this.bossWindup-=dt;if(this.bossWindup<=0){boss.body.boostTime=1.6;boss.body.shieldTime=1.6;boss.body.ramTime=2;boss.item='mine';boss.itemCooldown=0;}}
    }
    for(const pickup of this.pickups)pickup.cooldown=Math.max(0,pickup.cooldown-dt);
    for(const r of this.racers){
      const b=r.body;
      if(r.destroyed>0){r.destroyed-=dt;if(r.destroyed<=0){b.hp=b.maxHp;this.reset(r);}continue;}
      if(r.id!==0||this.playerAutopilot||r.finished){if(this.tick%4===0)this.ai(r);}
      r.itemCooldown=Math.max(0,r.itemCooldown-dt);r.errorTime=Math.max(0,r.errorTime-dt);if(r.id!==0&&this.tick%120===0&&this.random()<(r.personality==='chaotic'?.06:.015))r.errorTime=.4;
      const near=track.nearest(b.x,b.y,r.hint);r.hint=near.index;r.nearestDistance=near.distance;
      const offroad=near.distance>near.width*.5, surface=offroad?.54:near.branch?.75:1;
      const prevDrift=b.drifting,charge=b.driftCharge,prevZ=b.z;
      stepBody(b,r.input,dt,surface,near.curvature);
      if(prevDrift&&!b.drifting&&charge>.4)this.emit('drift',r,charge,charge>2.4?'PERFECT DRIFT':charge>1.25?'GREAT DRIFT':'CLEAN DRIFT');
      if(prevZ>0&&b.z===0)this.emit('jump',r,1,'CLEAN LANDING');
      if(b.boosting&&!r.wasBoosting){r.boosts++;this.emit('boost',r);}r.wasBoosting=b.boosting;
      r.topSpeed=Math.max(r.topSpeed,Math.hypot(b.vx,b.vy));if(b.z>0)r.airTime+=dt;
      if(near.distance>near.width*.5+45&&b.z<1){
        const nx=(b.x-near.x)/Math.max(1,near.distance),ny=(b.y-near.y)/Math.max(1,near.distance),out=b.vx*nx+b.vy*ny;
        b.x-=nx*Math.min(near.distance-near.width*.5-45,10);b.y-=ny*Math.min(near.distance-near.width*.5-45,10);
        if(out>0){b.vx-=nx*out*1.15;b.vy-=ny*out*1.15;if(out>45&&b.wallCooldown===0){damage(b,out*.055);r.hits++;this.emit('collision',r,out);b.wallCooldown=.6;b.driftCharge=0;}}
      }
      if(this.tick%4===0)this.progress(r,near.s,near.distance,near.width);
      if(r.input.item){this.useItem(r);r.input.item=false;}
      for(const pickup of this.pickups){
        if(pickup.cooldown>0||Math.hypot(b.x-pickup.x,b.y-pickup.y)>(pickup.kind==='item'?48:85))continue;
        if(pickup.kind==='item'&&!r.item&&this.mode!=='time'){
          const rank=this.standings.indexOf(r),pool:Item[]=rank<2?['shield','repair','mine','oil','jammer','gun','armor']:rank>this.racers.length/2?['missile','multi','nitro','emp','airstrike','shock']:['gun','missile','shield','ram','oil','nitro'];
          r.item=pool[Math.floor(this.random()*pool.length)];r.itemCooldown=1;pickup.cooldown=5;this.emit('pickup',r,1,ITEM_LABELS[r.item]+' 획득',pickup.x,pickup.y,r.item);
        }else if(pickup.kind==='boost'&&b.boostTime<.1){b.boostTime=1.2;refillNitro(b,8);}
        else if(pickup.kind==='jump'&&b.z===0&&b.jumpCooldown===0&&b.forwardSpeed>160){b.vz=125;b.z=.1;b.jumpCooldown=3;this.emit('jump',r,1,'HARBOR JUMP');}
      }
      if(b.forwardSpeed<45&&r.id!==0)r.recovery+=dt;else r.recovery=0;
      if(r.recovery>7){r.recoveries++;this.reset(r);}
      if(this.tick%12===0)this.slipstream(r,dt*12);
    }
    this.collisions();this.updateWeapons(dt);
    for(const r of this.racers)if(r.body.hp<=0&&r.destroyed<=0){r.destroyed=2.2;r.wrecks++;this.emit('explosion',r,2,'WRECKED');r.body.driftCharge=0;}
    const direction=track.at(this.player.s).heading,velocity=this.player.body.vx*Math.cos(direction)+this.player.body.vy*Math.sin(direction);this.wrongWayTime=velocity<-80?this.wrongWayTime+dt:0;if(this.wrongWayTime>2){this.emit('warning',this.player,1,'WRONG WAY');this.wrongWayTime=-1;}
    if(!this.result&&this.player.finished)this.finish();
  }
  progress(r:Racer,s:number,distance:number,width:number) {
    let delta=s-r.previousS;if(delta>track.length/2)delta-=track.length;if(delta<-track.length/2)delta+=track.length;
    if(Math.abs(delta)<130&&distance<width*.5+65)r.progress+=delta;
    r.previousS=s;r.s=s;
    const spacing=track.length/track.gates;
    if(r.progress>=r.gate*spacing && r.progress-r.gate*spacing<150 && distance<width*.5+55){
      if(r.gate>0&&r.gate%track.gates===0){r.laps.push(this.time-r.lastLap);r.lastLap=this.time;r.lap=Math.min(3,Math.floor(r.gate/track.gates)+1);this.emit('lap',r,r.lap,r.lap===3?'FINAL LAP':'LAP '+r.lap);if(r.gate===track.gates*3&&!r.finished){r.finished=this.time;this.emit('finish',r);}}
      r.gate++;
    }
    // Progress may never count a missed checkpoint as a completed lap.
    r.progress=Math.min(r.progress,r.gate*spacing+149);
  }
  collisions(){
    const cells=new Map<string,Racer[]>();
    for(const r of this.racers){
      if(r.destroyed>0)continue;const b=r.body,cx=Math.floor(b.x/160),cy=Math.floor(b.y/160);
      for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++)for(const other of cells.get(x+','+y)??[]){
        let hit=obbContact(b,other.body);
        if(!hit){const swept=sweptContact(b,other.body);if(swept){for(const body of [b,other.body]){body.x=body.px+(body.x-body.px)*swept.time;body.y=body.py+(body.y-body.py)*swept.time;}hit={nx:swept.nx,ny:swept.ny,depth:.1};}}
        if(hit){const hp=b.hp,otherHp=other.body.hp,impact=resolveCollision(b,other.body,hit);this.takedown(other,r,hp);this.takedown(r,other,otherHp);if(impact>35&&b.wallCooldown===0){this.collisionCount++;r.hits++;other.hits++;b.wallCooldown=.25;this.emit('collision',r,impact);}}
      }
      const key=cx+','+cy;if(!cells.has(key))cells.set(key,[]);cells.get(key)!.push(r);
    }
  }
  slipstream(r:Racer,dt:number){
    const b=r.body;let slip=false;
    for(const other of this.racers){if(other===r||other.destroyed>0)continue;const dx=other.body.x-b.x,dy=other.body.y-b.y,ahead=dx*Math.cos(b.heading)+dy*Math.sin(b.heading),side=Math.abs(-dx*Math.sin(b.heading)+dy*Math.cos(b.heading));
      if(ahead>70&&ahead<300&&side<40&&b.forwardSpeed>240){slip=true;refillNitro(b,dt*3.5);}
      if(ahead<0&&ahead>-30&&side>45&&side<75&&b.forwardSpeed-other.body.forwardSpeed>65&&r.slip<0){r.nearMisses++;refillNitro(b,5);this.emit('near',r,1,'NEAR MISS');r.slip=1;}
    }r.slip=slip?Math.min(2,r.slip+dt):Math.max(-1,r.slip-dt);
  }
  useItem(r:Racer){
    const b=r.body,item=r.item;if(!item||b.empTime>0||r.destroyed>0||r.itemCooldown>0)return;
    r.item=null;r.itemCooldown=4+this.random()*3;
    this.emit('item',r,1,ITEM_LABELS[item]+' 사용',b.x,b.y,item);
    const targets=this.racers.filter(o=>o!==r&&o.destroyed<=0&&Math.cos(angleDelta(Math.atan2(o.body.y-b.y,o.body.x-b.x),b.heading))>.15).sort((a,c)=>Math.hypot(a.body.x-b.x,a.body.y-b.y)-Math.hypot(c.body.x-b.x,c.body.y-b.y));
    const multiplier=(this.mode==='combat'?1.4:1)*(1+b.upgrades.weapon*.055);
    const launch=(target:number,angle:number,type:'missile'|'bullet',life:number)=>this.projectiles.push({id:this.nextId++,x:b.x+Math.cos(b.heading)*45,y:b.y+Math.sin(b.heading)*45,px:b.x,py:b.y,heading:angle,speed:type==='bullet'?1300:740,owner:r.id,target,life,type,damage:(type==='bullet'?8:38)*multiplier});
    if(item==='missile'||item==='multi')for(let i=0;i<(item==='multi'?3:1);i++){launch(targets[i%Math.max(1,targets.length)]?.id??-1,b.heading+(i-1)*.12,'missile',4);}
    if(item==='gun')for(let i=0;i<9;i++){launch(-1,b.heading+(i-4)*.025,'bullet',.55+i*.055);const p=this.projectiles.at(-1)!;p.x-=Math.cos(b.heading)*i*28;p.y-=Math.sin(b.heading)*i*28;}
    if(item==='mine'||item==='oil')this.hazards.push({id:this.nextId++,x:b.x-Math.cos(b.heading)*70,y:b.y-Math.sin(b.heading)*70,owner:r.id,life:20,arm:.6,type:item,radius:item==='oil'?70:38});
    if(item==='shield')b.shieldTime=5;
    if(item==='repair')b.hp=Math.min(b.maxHp,b.hp+65);
    if(item==='armor')b.armorTime=7;
    if(item==='ram'){b.ramTime=7;b.armorTime=7;}
    if(item==='nitro'){b.boostTime=3;b.nitro=b.spec.nitro;}
    if(item==='jammer'){b.shieldTime=1.5;this.projectiles=this.projectiles.filter(p=>p.target!==r.id);}
    if(item==='emp'||item==='shock'){
      for(const o of this.racers){const dx=o.body.x-b.x,dy=o.body.y-b.y,d=Math.hypot(dx,dy);if(o===r||d>330||o.body.shieldTime>0||o.body.invincible>0)continue;if(item==='emp'){o.body.empTime=4;o.body.disrupted=1;}else{o.body.vx+=dx/Math.max(1,d)*240;o.body.vy+=dy/Math.max(1,d)*240;this.hit(r,o,20*multiplier);}}
    }
    if(item==='airstrike'){const target=targets[0];for(let i=0;i<3;i++){const p=track.at((target?.s??r.s+500)+i*120);this.hazards.push({id:this.nextId++,x:p.x,y:p.y,owner:r.id,life:3,arm:1.8+i*.15,type:'airstrike',radius:145});}this.emit('warning',r,1,'AIRSTRIKE INBOUND');}
  }
  takedown(owner:Racer,target:Racer,previousHp:number){if(previousHp>0&&target.body.hp===0&&owner!==target){owner.kills++;refillNitro(owner.body,30);this.emit('warning',owner,1,owner.kills>1?'MULTI TAKEDOWN':'TAKEDOWN');}}
  hit(owner:Racer,target:Racer,amount:number){const hp=target.body.hp;damage(target.body,amount);this.takedown(owner,target,hp);}
  updateWeapons(dt:number){
    for(const p of this.projectiles){
      p.life-=dt;p.px=p.x;p.py=p.y;
      const target=this.racers[p.target];if(p.type==='missile'&&target&&target.destroyed<=0)p.heading+=clamp(angleDelta(Math.atan2(target.body.y-p.y,target.body.x-p.x),p.heading),-dt*2.7,dt*2.7);
      p.x+=Math.cos(p.heading)*p.speed*dt;p.y+=Math.sin(p.heading)*p.speed*dt;
      for(const r of this.racers){if(r.id===p.owner||r.destroyed>0||r.body.z>25)continue;const dx=p.x-p.px,dy=p.y-p.py,l=dx*dx+dy*dy,t=clamp(((r.body.x-p.px)*dx+(r.body.y-p.py)*dy)/Math.max(1,l),0,1);if(Math.hypot(r.body.x-p.px-dx*t,r.body.y-p.py-dy*t)<r.body.spec.width*.7){this.hit(this.racers[p.owner],r,p.damage);if(p.type==='missile'){r.body.disrupted=.7;r.body.vx*=.65;r.body.vy*=.65;}this.emit(p.type==='missile'?'explosion':'collision',r,p.type==='missile'?.7:20,undefined,p.x,p.y,p.type==='missile'?'missile':undefined);p.life=0;break;}}
    }
    this.projectiles=this.projectiles.filter(p=>p.life>0);
    for(const h of this.hazards){h.life-=dt;h.arm-=dt;if(h.arm>0)continue;
      if(h.type==='airstrike'){for(const r of this.racers)if(Math.hypot(r.body.x-h.x,r.body.y-h.y)<h.radius)this.hit(this.racers[h.owner],r,60);this.emit('explosion',this.racers[h.owner],1.5,undefined,h.x,h.y,'airstrike');h.life=0;continue;}
      for(const r of this.racers){if(r.id===h.owner||r.destroyed>0||r.body.z>15||Math.hypot(r.body.x-h.x,r.body.y-h.y)>h.radius+r.body.spec.width*.45)continue;
        if(h.type==='oil')r.body.oilTime=2;
        else if(h.type==='crate'){damage(r.body,5);r.body.vx*=.92;r.body.vy*=.92;h.life=0;this.emit('collision',r,70,undefined,h.x,h.y);}
        else {this.hit(this.racers[h.owner],r,45);this.emit('explosion',r,.8,undefined,h.x,h.y,'mine');h.life=0;}
      }
    }this.hazards=this.hazards.filter(h=>h.life>0);
  }
  finish(){
    const r=this.player,position=this.standings.indexOf(r)+1,base=this.mode==='time'?900:2600-(position-1)*240,clean=r.hits===0,noRespawn=r.respawns===0,comeback=position===1;
    const bonus=Math.round(r.body.driftDistance*.08)+r.kills*(this.mode==='combat'?500:250)+r.nearMisses*80+(clean?500:0)+(noRespawn?250:0)+(comeback?350:0)+(this.mode==='boss'&&position===1?3000:0);
    this.result={position,time:r.finished,bestLap:Math.min(...r.laps),speed:r.topSpeed,drift:r.body.driftDistance,boosts:r.boosts,kills:r.kills,near:r.nearMisses,air:r.airTime,base,bonus,total:base+bonus,clean,noRespawn,comeback,mode:this.mode};
  }
}
