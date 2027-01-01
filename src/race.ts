import { RallyRun, type Stage } from './rally.ts';
import { sectorPoint } from './sector-geometry.ts';
import { CleanRun, type Sector } from './clean-run.ts';
import {surfaces} from './terrain.ts';
import {roadContact} from './road-feedback.ts';
import { AI_NAMES, CARS, ITEMS, ITEM_LABELS, PERSONALITIES, STEP, angleDelta, clamp, emptyUpgrades, rng, tuned, type Item, type Mode, type Personality, type Upgrades } from './data.ts';
import { barrierContact, createBody, damage, neutralInput, obbContact, resolveCollision, refillNitro, stepBody, sweptContact, type Body, type Input } from './physics.ts';
import { Track, track } from './track.ts';
import { Patrol, hasCrosswalk } from './patrol.ts';
import { Traffic, hasRoadJunctions, hasTraffic, villageConvoy } from './traffic.ts';
import { Rockfall } from './rockfall.ts';
import { CIRCUITS, MAGMA_RIFT } from './circuits.ts';
import { Sunset, harborEntry } from './sunset.ts';
export interface Racer { id:number; name:string; body:Body; input:Input; personality:Personality; s:number; previousS:number; progress:number; gate:number; lap:number; lastLap:number; laps:number[]; finished:number; hint:number; item:Item|null; itemCooldown:number; destroyed:number; recovery:number; lane:number; shortcut:boolean; kills:number; respawns:number; hits:number; nearMisses:number; boosts:number; wasBoosting:boolean; topSpeed:number; airTime:number; slip:number; nearestDistance:number;recoveries:number;wrecks:number;errorTime:number }
export interface RaceEvent { type:'rock'|'collision'|'explosion'|'shot'|'boost'|'drift'|'jump'|'pickup'|'finish'|'lap'|'warning'|'emp'|'near'|'item'; x:number; y:number; value:number; racer:number; other?:number; text?:string; item?:Item; impactKind?:'traffic'; normalX?:number; normalY?:number; impactHeavy?:boolean }
export interface Projectile { id:number; x:number; y:number; px:number; py:number; heading:number; speed:number; owner:number; target:number; life:number; type:'missile'|'bullet'; damage:number }
export interface Hazard { id:number; x:number; y:number; owner:number; life:number; arm:number; type:'mine'|'oil'|'airstrike'|'crate'; radius:number }
export interface Pickup { x:number; y:number; s:number; kind:'item'|'boost'|'jump'; cooldown:number }
export interface Result { position:number; time:number; bestLap:number; speed:number; drift:number; boosts:number; kills:number; near:number; air:number; base:number; bonus:number; total:number; clean:boolean; noRespawn:boolean; comeback:boolean; mode:Mode; goal?:boolean; sector?:number; rival?:{name:string;style:string;gap?:number} }
export class Race {
  track:Track;
  practice=false;
  cleanRun?:CleanRun;
  rally?:RallyRun;
  get sprint(){return this.rally??this.cleanRun;}
  sunset?:Sunset;
  rockfall?:Rockfall;
  traffic?:Traffic;
  patrol?:Patrol;
  racers:Racer[]=[]; projectiles:Projectile[]=[]; hazards:Hazard[]=[]; pickups:Pickup[]=[]; events:RaceEvent[]=[];
  private aiMotion=new WeakMap<Racer,{progress:number;time:number}>();
  localId=0;humanIds=new Set([0]);networked=false;remote=false;matchOver=false;advance?: (dt:number)=>void;
  mode:Mode; time=0; countdown=3; tick=0; paused=false; result:Result|null=null; random:()=>number; nextId=1; playerAutopilot=false; elapsed=0; collisionCount=0; bossCooldown=7;bossWindup=0;ghostFrames:number[][]=[];wrongWayTime=0;
  constructor(carId:string,upgrades:Upgrades,mode:Mode='classic',seed=Date.now(),count=8,region=0,networked=false) {
    this.networked=networked;
    this.track=region?new Track(region):track;this.mode=mode;this.random=rng(seed);
    if(!this.track.region)this.sunset=new Sunset();
    if(hasTraffic(region)&&(mode==='classic'||mode==='combat')){
      this.traffic=new Traffic(this.track);
      if(!networked&&hasCrosswalk(region))this.patrol=new Patrol(this.track);
    }
    if(region===MAGMA_RIFT)this.rockfall=new Rockfall(this.track,mode==='time'?1:seed);
    const total=mode==='time'?1:mode==='boss'?2:count;
    for(let i=0;i<total;i++) {
      const s=-95-Math.floor(i/2)*115, p=this.track.at(s),lane=i%2===0?-53:53;
      let spec=i===0?tuned(CARS.find(c=>c.id===carId)??CARS[0],upgrades):CARS[(i+Math.floor(this.random()*6))%CARS.length];
      if(mode==='boss'&&i===1){const boss=CIRCUITS[this.track.region].boss,base=CARS.find(c=>c.id===boss.car)!;spec={...base,id:this.track.region===0?'bison':base.id,name:boss.name,hp:Math.max(base.hp,220)+this.track.region*5,mass:Math.max(base.mass,1800),acceleration:Math.max(base.acceleration,240),color:boss.color};}
      const b=createBody(spec,i===0?upgrades:emptyUpgrades(),p.x-Math.sin(p.heading)*lane,p.y+Math.cos(p.heading)*lane,p.heading);
      b.groundHeight=this.track.heightAt(b.x,b.y);
      this.racers.push({id:i,name:i===0?'YOU':mode==='boss'?CIRCUITS[this.track.region].boss.name:AI_NAMES[i-1],body:b,input:neutralInput(),personality:PERSONALITIES[i%5],s:p.s,previousS:p.s,progress:s,gate:0,lap:1,lastLap:0,laps:[],finished:0,hint:-1,item:null,itemCooldown:2+i,destroyed:0,recovery:0,lane,shortcut:i%4===0,kills:0,respawns:0,hits:0,nearMisses:0,boosts:0,wasBoosting:false,topSpeed:0,airTime:0,slip:0,nearestDistance:0,recoveries:0,wrecks:0,errorTime:0});
    }
    for(const fraction of [hasRoadJunctions(region) ? .16 : .085,.235,region===7?.435:.415,.60,.80,.94])for(const offset of [-65,65]){
      const p=this.track.at(this.track.length*fraction);this.pickups.push({x:p.x-Math.sin(p.heading)*offset,y:p.y+Math.cos(p.heading)*offset,s:p.s,kind:'item',cooldown:0});
    }
    for(const fraction of [region===7?.352:.34,.87]){const p=this.track.at(this.track.length*fraction);this.pickups.push({x:p.x,y:p.y,s:p.s,kind:'boost',cooldown:0});}
    const jump=this.track.shortcut[14];this.pickups.push({x:jump.x,y:jump.y,s:jump.s,kind:'jump',cooldown:0});
    for(let i=0;i<9;i++){const p=this.track.at(this.track.length*((this.track.region?.89:.59)+i*.006)),offset=(i%2?1:-1)*Math.min(105,p.width*.5-30);this.hazards.push({id:this.nextId++,x:p.x-Math.sin(p.heading)*offset,y:p.y+Math.cos(p.heading)*offset,owner:-1,life:9999,arm:0,type:'crate',radius:24});}
  }
  get player(){return this.racers[this.localId];}
  static sector(sector:Sector){
    const race=new Race('viper',emptyUpgrades(),'classic',1,1,sector.region);
    race.cleanRun=new CleanRun(sector);
    race.pickups=sector.id==='jump'?race.pickups.filter(p=>p.kind==='jump'):[];
    // Close the uphill slalom to the oncoming pace car, including on slow runs.
    if(sector.id==='slalom')race.traffic!.lanes=[];
    if(sector.id==='convoy'){
      race.traffic!.cars=[];
      race.traffic!.lanes=villageConvoy();
    }
    race.traffic?.sync(sector.offset);
    if(sector.id==='magma'){
      // Keep the normal course and markers; alter only this solo lesson's timing.
      const site=race.rockfall!.sites[0];site.first=site.remaining=sector.impactTick;
    }
    race.patrol=sector.id==='canal'?new Patrol(race.track,sector.offset):undefined;
    return race.startSprint();
  }
  static rallyStage(stage:Stage,double:boolean){
    const race=new Race('viper',emptyUpgrades(),'classic',1,1,stage.region);
    race.rally=new RallyRun(stage,double);
    race.traffic=undefined;race.patrol=undefined;race.pickups=[];
    return race.startSprint();
  }
  private startSprint(){
    const race=this,sector=race.sprint!.sector;
    race.countdown=2;race.hazards=[];
    const p=race.player,b=p.body,point=sectorPoint(race.track,sector,sector.start);
    p.s=p.previousS=p.progress=point.s;
    p.gate=Math.floor(point.s/race.track.length*race.track.gates)+1;
    b.x=b.px=point.x;b.y=b.py=point.y;b.heading=b.previousHeading=point.heading;
    b.groundHeight=race.track.heightAt(b.x,b.y);
    race.patrol?.update(race,0);
    return race;
  }
  static lesson(){
    const race=new Race('viper',emptyUpgrades(),'classic',1,1),player=race.player;
    const point=track.at(harborEntry-180);
    race.traffic=undefined;race.practice=true;race.countdown=2;race.pickups=[];
    player.s=player.previousS=player.progress=point.s;player.gate=Math.floor(point.s/track.length*track.gates)+1;
    const body=player.body;
    body.x=body.px=point.x;body.y=body.py=point.y;body.heading=body.previousHeading=point.heading;
    body.vx=Math.cos(point.heading)*285;body.vy=Math.sin(point.heading)*285;body.forwardSpeed=285;
    return race;
  }
  get standings(){return [...this.racers].sort((a,b)=>a.finished&&b.finished?a.finished-b.finished:a.finished?-1:b.finished?1:b.progress-a.progress);}
  nitroStyle(r:Racer){
    if(this.networked||this.humanIds.has(r.id)||(this.mode!=='classic'&&this.mode!=='combat'))return;
    if(r.personality==='technical')return 'LATE';
    if(r.personality==='defensive')return 'GUARD';
    return 'RUSH';
  }
  emit(type:RaceEvent['type'],r:Racer,value=1,text?:string,x=r.body.x,y=r.body.y,item?:Item){const event:RaceEvent={type,x,y,value,racer:r.id,text,item};this.events.push(event);return event;}
  ai(r:Racer) {
    const b=r.body,speed=Math.hypot(b.vx,b.vy),p=this.track.at(r.s),look=100+speed*.36;
    let target=this.track.at(r.s+look),lane=r.lane*.4,targetSpeed=b.spec.speed*1.04;
    // Brake for each corner at its braking distance, using this car's grip and yaw limit.
    for(let d=0;d<=780;d+=65){
      const next=this.track.at(r.s+d),tyre=surfaces[this.track.material(next.s)];
      const curve=Math.max(.0001,Math.abs(next.curvature));
      const turnSpeed=Math.min(Math.sqrt(570*b.spec.grip*tyre.grip/7.8/curve),(Math.sqrt(810000+6660*tyre.steer/curve)-900)/2*.9);
      targetSpeed=Math.min(targetSpeed,Math.sqrt(turnSpeed**2+2*310*tyre.brake*Math.max(0,d-90)));
    }
    const threats=this.racers.filter(o=>o!==r&&o.destroyed<=0).map(o=>{
      const dx=o.body.x-b.x,dy=o.body.y-b.y;
      return {r:o,ahead:dx*Math.cos(p.heading)+dy*Math.sin(p.heading),side:-dx*Math.sin(p.heading)+dy*Math.cos(p.heading),distance:Math.hypot(dx,dy)};
    });
    const offset=-(b.x-p.x)*Math.sin(p.heading)+(b.y-p.y)*Math.cos(p.heading);
    const lead=threats.filter(o=>o.ahead>0&&o.ahead<280&&Math.abs(o.side)<65).sort((a,c)=>a.ahead-c.ahead)[0];
    if(lead){
      const side=lead.side>4?-1:lead.side<-4?1:Math.sign(r.lane)||1;
      const pass=clamp(offset+lead.side+side*78,-p.width*.5+38,p.width*.5-38);
      const occupied=threats.some(o=>o!==lead&&o.ahead>-95&&o.ahead<180&&Math.abs(offset+o.side-pass)<55);
      if(!occupied)lane=pass;
      if(occupied||lead.ahead<100&&Math.abs(lead.side)<48)targetSpeed=Math.min(targetSpeed,Math.max(110,lead.r.body.forwardSpeed+(lead.ahead-105)*1.5));
    }
    for(const h of this.hazards){
      if(h.owner===r.id||h.type==='airstrike')continue;
      const dx=h.x-b.x,dy=h.y-b.y,ahead=dx*Math.cos(p.heading)+dy*Math.sin(p.heading),side=-dx*Math.sin(p.heading)+dy*Math.cos(p.heading);
      if(ahead>0&&ahead<look+90&&Math.abs(side+offset-lane)<h.radius+32)lane=clamp(offset+side+(side>0?-1:1)*(h.radius+48),-p.width*.5+35,p.width*.5-35);
    }
    const escape=this.traffic?.avoid(r.s,speed);
    if(escape!==undefined){
      lane=escape;
      if(threats.some(o=>o.ahead>-85&&o.ahead<145&&Math.abs(offset+o.side-lane)<54))
        targetSpeed=Math.min(targetSpeed,245);
    }
    const traffic=this.traffic?.laneAhead(r.s,speed);
    if(traffic&&escape===undefined){
      const side=-Math.sign(traffic.offset);
      const clear=side*Math.min(56,p.width*.2);
      const crowded=threats.some(o=>o.ahead>-90&&o.ahead<180&&Math.abs(offset+o.side-clear)<55);
      // Avoid diving across a pack. The centre also clears either lane.
      lane=crowded?0:clear;
      if(crowded&&Math.abs(offset-traffic.offset)<75)
        targetSpeed=Math.min(targetSpeed,Math.max(155,traffic.speed+(traffic.s-r.s-110)*.62));
    }
    const crossing=this.patrol?.avoid(r.s,speed);
    if(crossing!==undefined){
      lane=crossing;
      if(threats.some(o=>o.ahead>-85&&o.ahead<145&&Math.abs(offset+o.side-lane)<54))
        targetSpeed=Math.min(targetSpeed,235);
    }
    const rock=this.rockfall?.ahead(r.s);
    if(rock&&rock.s-r.s<Math.max(460,speed*1.5)&&rock.s-r.s<speed*rock.remaining*STEP+200){
      lane=-Math.sign(rock.lane)*(85+12*(r.id%3));
    }
    const cut=this.track.shortcutStart-r.s;
    if(this.track.region&&r.shortcut&&cut>0&&cut<780){
      const entry=Math.abs(angleDelta(this.track.at(this.track.shortcutStart).heading,this.track.shortcut[0].heading));
      const speedLimit=entry>.8?185:260;
      targetSpeed=Math.min(targetSpeed,Math.sqrt(speedLimit**2+2*265*Math.max(0,cut-145)));
    }
    if(r.shortcut&&cut<(this.track.region?look:110)&&r.s<this.track.shortcutEnd-100){
      const start=this.track.shortcut[0],end=this.track.shortcut[60],length=Math.hypot(end.x-start.x,end.y-start.y);
      const along=(b.x-start.x)*Math.cos(start.heading)+(b.y-start.y)*Math.sin(start.heading);
      target=this.track.shortcut[Math.floor(clamp((along+look)/length,0,1)*60)];lane=0;
      targetSpeed=Math.min(targetSpeed,this.track.region?(along<180?210:along>length-480?195:365):(along<100?330:along>length-400?285:460));
      if(along+look>length)target=this.track.at(this.track.shortcutEnd+along+look-length);
      // A driver pushed past the mouth must continue along the outer route.
      if(this.track.region&&along>95&&Math.abs((b.x-start.x)*Math.sin(start.heading)-(b.y-start.y)*Math.cos(start.heading))>68)target=this.track.at(r.s+look);
    }
    const charge=this.sunset?.charge,attacking=charge?.attacker===r&&charge.phase!=='hit';
    const staging=this.mode==='boss'&&this.sunset&&r.id===1&&this.time<3&&!charge;
    if(staging)targetSpeed=Math.min(targetSpeed,230);
    if(attacking){
      lane=charge.lane;
      if(charge.phase==='warning')targetSpeed=clamp(this.player.body.forwardSpeed+(this.player.progress-r.progress-145)*1.6,140,850);
      if(charge.phase==='rush')targetSpeed=710;
      if(charge.phase==='recovery')targetSpeed=210;
    }
    const tx=target.x-Math.sin(target.heading)*lane,ty=target.y+Math.cos(target.heading)*lane;
    const error=angleDelta(Math.atan2(ty-b.y,tx-b.x),b.heading),distance=Math.max(70,Math.hypot(tx-b.x,ty-b.y));
    const yaw=2*Math.max(speed,100)*Math.sin(error)/distance-b.driftAngle*.8;
    r.input.steer=b.z>1?clamp(angleDelta(target.heading,b.heading)*3,-1,1):clamp(yaw/(1.85/(1+speed/900)),-1,1);
    if(this.track.region&&r.recovery>.75&&r.recovery<2.25){
      // Back away from a rail before trying to steer through the blocked mouth again.
      r.input.steer=-Math.sign(error)*.78;r.input.brake=true;r.input.throttle=-1;r.input.boost=false;return;
    }
    if(Math.abs(error)>.8)targetSpeed=Math.min(targetSpeed,170);
    if(r.nearestDistance>p.width*.5-15)targetSpeed=Math.min(targetSpeed,240);
    r.input.throttle=clamp((targetSpeed-speed)/35+.35,0,1);
    r.input.brake=speed>targetSpeed+15;
    r.input.drift=false;
    const straight=crossing===undefined&&!traffic&&targetSpeed>b.spec.speed*.98&&Math.abs(error)<.13&&!lead&&b.oilTime===0;
    // Styles only withhold normal tank boost. Traffic, braking and scripted
    // attacks still take priority, and no driver gets extra fuel or power.
    // Keep the original pack spacing through the opening cross-traffic dodge.
    const junction=this.traffic?.cars[0];
    const style=junction&&r.progress<junction.point.s+90?undefined:this.nitroStyle(r);
    let ready:boolean=b.nitro>8&&straight&&!attacking&&!staging;
    if(style&&escape!==undefined)ready=false;
    if(style==='LATE'&&b.forwardSpeed<b.spec.speed*.85)ready=false;
    // Reserve roughly one second for a car on our rear quarter or the run home.
    // Wait for a refill before starting another burst (e.g. VOLT regenerates).
    if(ready&&style==='GUARD'&&b.nitro<=(r.input.boost?32:44)&&r.progress<this.track.length*3-850){
      ready=threats.some(o=>!o.r.finished&&o.ahead>=-190&&o.ahead<=15&&
        Math.abs(o.side)<125&&Math.abs(o.r.progress-r.progress)<220);
    }
    r.input.boost=ready;
    if(attacking&&charge.phase==='warning'&&targetSpeed>speed+180)r.input.boost=true;
    if(r.input.boost){r.input.throttle=1;r.input.brake=false;}
    const incoming=this.projectiles.some(o=>o.target===r.id&&Math.hypot(o.x-b.x,o.y-b.y)<650);
    const ahead=threats.some(o=>o.ahead>60&&o.ahead<850&&Math.abs(o.side)<150);
    const close=threats.some(o=>o.distance<290);
    const behind=threats.some(o=>o.ahead<-50&&o.ahead>-450&&Math.abs(o.side)<90);
    const uses:Record<Item,boolean>={gun:threats.some(o=>o.ahead>50&&o.ahead<650&&Math.abs(o.side)<45),missile:ahead,multi:ahead,airstrike:ahead,mine:behind,oil:behind,emp:close,shock:close,shield:incoming||close&&b.hp<b.maxHp*.6,repair:b.hp<=b.maxHp-45,jammer:incoming,armor:close,ram:!!lead&&lead.ahead<200,nitro:straight};
    r.input.item=!attacking&&!!r.item&&r.itemCooldown<=0&&uses[r.item];
  }
  reset(r:Racer,penalty=true) {
    if(this.sprint){this.sprint.fail('reset');return;}
    this.aiMotion.delete(r);this.sunset?.reset(r);
    if(r===this.player)this.patrol?.reset();
    const safeS=Math.min(r.progress, r.gate*this.track.length/this.track.gates)-65,p=this.track.at(safeS);
    r.body.x=p.x;r.body.y=p.y;r.body.px=p.x;r.body.py=p.y;r.body.heading=r.body.previousHeading=p.heading;r.body.vx=Math.cos(p.heading)*100;r.body.vy=Math.sin(p.heading)*100;r.body.angularVelocity=0;r.body.steeringAngle=0;r.body.forwardSpeed=100;r.body.lateralSpeed=0;r.body.driftAngle=0;r.body.gripRecovery=1;r.body.reverseTime=0;r.body.z=0;r.body.vz=0;r.body.groundHeight=this.track.heightAt(p.x,p.y);r.body.suspension=0;r.body.suspensionVelocity=0;r.body.roadSlope=0;r.body.invincible=2.5;r.body.drifting=false;r.body.driftCharge=0;
    r.s=p.s;r.previousS=p.s;r.progress=safeS;r.hint=-1;r.recovery=0;
    if(penalty){r.respawns++;r.body.nitro=Math.max(0,r.body.nitro-12);}
  }
  update(dt=STEP) {
    if(this.paused||this.sprint?.done)return;
    this.tick++;this.elapsed+=dt;
    if(this.countdown>0){this.countdown-=dt;return;}
    this.time+=dt;
    if(this.mode==='time'&&this.tick%12===0&&!this.player.finished){const b=this.player.body;this.ghostFrames.push([this.time,b.x,b.y,b.heading]);}
    if(this.sunset&&!this.networked&&(this.mode==='boss'||this.mode==='combat'))this.sunset.attack(this,dt);
    else if(this.mode==='boss'){
      const boss=this.racers[1];this.bossCooldown-=dt;
      if(this.bossCooldown<=0&&boss.destroyed<=0){this.bossCooldown=10;this.bossWindup=1.1;this.emit('warning',this.player,1,CIRCUITS[this.track.region].boss.move+' · DODGE');}
      if(this.bossWindup>0){this.bossWindup-=dt;if(this.bossWindup<=0){boss.body.boostTime=1.6;boss.body.shieldTime=1.6;boss.body.ramTime=2;boss.item=CIRCUITS[this.track.region].boss.item;boss.itemCooldown=0;}}
    }
    for(const pickup of this.pickups)pickup.cooldown=Math.max(0,pickup.cooldown-dt);
    for(const r of this.racers){
      const b=r.body;
      if(r.destroyed>0){r.destroyed-=dt;if(r.destroyed<=0){b.hp=b.maxHp;this.reset(r);}continue;}
      if(!this.humanIds.has(r.id)||r.id===this.localId&&this.playerAutopilot||r.finished){if(this.tick%4===0)this.ai(r);}
      if(r.finished&&this.humanIds.has(r.id))r.input.boost=false;
      r.itemCooldown=Math.max(0,r.itemCooldown-dt);r.errorTime=Math.max(0,r.errorTime-dt);
      const {near,offroad}=roadContact(this.track,b.x,b.y,r.hint);
      r.hint=near.index;r.nearestDistance=near.distance;
      const surface=offroad?.54:near.branch&&this.track.region===0?.75:1;
      const prevDrift=b.drifting,charge=b.driftCharge,prevZ=b.z;
      // A held sector brake stays stopped until release, without shifting into reverse.
      const input=this.sprint&&(r.input.brake||r.input.drift)?{...r.input,brake:true,drift:false,throttle:0}:r.input;
      stepBody(b,input,dt,surface,near.curvature,this.track,near.s);
      if(prevDrift&&!b.drifting&&charge>.4)this.emit('drift',r,charge,charge>2.4?'PERFECT DRIFT':charge>1.25?'GREAT DRIFT':'CLEAN DRIFT');
      if(prevZ>0&&b.z===0)this.emit('jump',r,1,'CLEAN LANDING');
      if(b.boosting&&!r.wasBoosting){r.boosts++;this.emit('boost',r);}r.wasBoosting=b.boosting;
      r.topSpeed=Math.max(r.topSpeed,Math.hypot(b.vx,b.vy));if(b.z>0)r.airTime+=dt;
      const previous=r.s;
      if(this.tick%4===0)this.progress(r,near.s,near.distance,near.width);
      if(this.mode==='time'&&r===this.player)this.sunset?.sector(this,previous,offroad||near.branch);
      if(r.input.item){this.useItem(r);r.input.item=false;}
      for(const pickup of this.pickups){
        if(pickup.cooldown>0||Math.hypot(b.x-pickup.x,b.y-pickup.y)>(pickup.kind==='item'?48:85))continue;
        if(pickup.kind==='item'&&!r.item&&this.mode!=='time'){
          const rank=this.standings.indexOf(r),pool:Item[]=rank<2?['shield','repair','mine','oil','jammer','gun','armor']:rank>this.racers.length/2?['missile','multi','nitro','emp','airstrike','shock']:['gun','missile','shield','ram','oil','nitro'];
          r.item=pool[Math.floor(this.random()*pool.length)];r.itemCooldown=1;pickup.cooldown=5;this.emit('pickup',r,1,ITEM_LABELS[r.item]+' 획득',pickup.x,pickup.y,r.item);
        }else if(pickup.kind==='boost'&&b.boostTime<.1){b.boostTime=1.2;refillNitro(b,8);}
        else if(pickup.kind==='jump'&&b.z===0&&b.jumpCooldown===0&&b.forwardSpeed>160){
          const ramp=this.track.shortcut[14],dx=b.x-ramp.x,dy=b.y-ramp.y;
          if(this.track.region&&(Math.abs(angleDelta(b.heading,ramp.heading))>.5||Math.abs(dx*Math.sin(ramp.heading)-dy*Math.cos(ramp.heading))>59||dx*Math.cos(ramp.heading)+dy*Math.sin(ramp.heading)<-12))continue;
          if(this.cleanRun?.sector.id==='jump')this.cleanRun.takeoff=this.time;
          b.vz=this.track.region?Math.min(125,270*230/b.forwardSpeed):125;b.z=.1;b.jumpCooldown=3;this.emit('jump',r,1,CIRCUITS[this.track.region].sections[3]);}
      }
      if(this.tick%12===0)this.slipstream(r,dt*12);
    }
    this.collisions();for(const r of this.racers)if(r.destroyed<=0)this.wallCollisions(r);this.updateWeapons(dt);
    this.traffic?.update(this,dt);
    this.patrol?.update(this,dt);
    if(this.sprint){if(this.cleanRun?.sector.id==='magma')this.rockfall?.update(this);this.sprint.update(this,dt);return;}
    this.rockfall?.update(this);
    // Measure actual post-contact motion, not the pre-wall throttle target.
    // AI can back away when a solid bus/rail blocks it; human steering is unchanged.
    for(const r of this.racers){
      if(r.finished||r.destroyed>0)continue;
      const aiControlled=!this.humanIds.has(r.id)||r===this.player&&this.playerAutopilot,b=r.body;
      const forward=b.vx*Math.cos(b.heading)+b.vy*Math.sin(b.heading);
      if(!aiControlled){r.recovery=0;this.aiMotion.delete(r);continue;}
      // A short burst of wheel speed against a rail does not mean progress.
      // The watchdog is AI-only, starts after launch, and tolerates yielding.
      const motion=this.aiMotion.get(r)??{progress:r.progress,time:this.time};
      if(r.progress>motion.progress+80||this.time<3){motion.progress=r.progress;motion.time=this.time;}
      this.aiMotion.set(r,motion);
      if(forward<45)r.recovery+=dt;else r.recovery=0;
      if(r.recovery>7||this.time-motion.time>9){r.recoveries++;this.reset(r);}
    }
    for(const r of this.racers)if(r.body.hp<=0&&r.destroyed<=0){r.destroyed=2.2;r.wrecks++;this.emit('explosion',r,2,'WRECKED');r.body.driftCharge=0;}
    const direction=this.track.at(this.player.s).heading,velocity=this.player.body.vx*Math.cos(direction)+this.player.body.vy*Math.sin(direction);this.wrongWayTime=velocity<-80?this.wrongWayTime+dt:0;if(this.wrongWayTime>2){this.emit('warning',this.player,1,'WRONG WAY');this.wrongWayTime=-1;}
    if(this.mode==='classic'&&!this.networked&&!this.practice&&this.tick%4===0)this.sunset?.passes(this);
    if(!this.practice&&!this.result&&this.player.finished)this.finish();
  }
  progress(r:Racer,s:number,distance:number,width:number) {
    // Cars may coast under AI after the finish, but their scored three laps and
    // gate/record must remain immutable while the remaining field completes.
    if(r.finished){r.previousS=s;r.s=s;return;}
    let delta=s-r.previousS;if(delta>this.track.length/2)delta-=this.track.length;if(delta<-this.track.length/2)delta+=this.track.length;
    if(Math.abs(delta)<130&&distance<width*.5+65)r.progress+=delta;
    r.previousS=s;r.s=s;
    const spacing=this.track.length/this.track.gates;
    if(r.progress>=r.gate*spacing && r.progress-r.gate*spacing<150 && distance<width*.5+55){
      if(r.gate>0&&r.gate%this.track.gates===0){r.laps.push(this.time-r.lastLap);r.lastLap=this.time;r.lap=Math.min(3,Math.floor(r.gate/this.track.gates)+1);this.emit('lap',r,r.lap,r.lap===3?'FINAL LAP':'LAP '+r.lap);if(r.gate===this.track.gates*3&&!r.finished){r.finished=this.time;this.emit('finish',r);}}
      r.gate++;
    }
    // Progress may never count a missed checkpoint as a completed lap.
    r.progress=Math.min(r.progress,r.gate*spacing+149);
  }
  wallCollisions(r:Racer){
    const b=r.body;
    for(const rail of this.track.barriers){
      const hit=barrierContact(b,rail);if(!hit)continue;
      this.sprint?.fail('wall');
      const {nx,ny,depth}=hit,out=b.vx*nx+b.vy*ny;
      b.x-=nx*(depth+.1);b.y-=ny*(depth+.1);
      if(out>0){
        b.vx-=nx*out*1.15;b.vy-=ny*out*1.15;
        if(out>45&&b.wallCooldown===0){
          const extent=(Math.abs(Math.cos(b.heading)*nx+Math.sin(b.heading)*ny)*b.spec.length+Math.abs(-Math.sin(b.heading)*nx+Math.cos(b.heading)*ny)*b.spec.width)/2;
          damage(b,out*.055);r.hits++;this.emit('collision',r,out,undefined,b.x+nx*extent,b.y+ny*extent);b.wallCooldown=.6;b.driftCharge=0;
        }
      }
    }
  }
  collisions(){
    const cells=new Map<string,Racer[]>();
    for(const r of this.racers){
      if(r.destroyed>0)continue;const b=r.body,cx=Math.floor(b.x/160),cy=Math.floor(b.y/160);
      for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++)for(const other of cells.get(x+','+y)??[]){
        let hit=obbContact(b,other.body);
        if(!hit){const swept=sweptContact(b,other.body);if(swept){for(const body of [b,other.body]){body.x=body.px+(body.x-body.px)*swept.time;body.y=body.py+(body.y-body.py)*swept.time;}hit={nx:swept.nx,ny:swept.ny,depth:.1};}}
        if(hit){const hp=b.hp,otherHp=other.body.hp,impact=resolveCollision(b,other.body,hit);this.takedown(other,r,hp);this.takedown(r,other,otherHp);
          if(other===this.player)this.sunset?.contact(other,r,impact,this.time);
          if(impact>35&&b.wallCooldown===0){this.collisionCount++;r.hits++;other.hits++;b.wallCooldown=.25;this.emit('collision',r,impact,undefined,(b.x+other.body.x)/2,(b.y+other.body.y)/2).other=other.id;}}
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
      for(const o of this.racers){const dx=o.body.x-b.x,dy=o.body.y-b.y,d=Math.hypot(dx,dy);if(o===r||d>330||o.body.shieldTime>0||o.body.invincible>0)continue;if(item==='emp'){o.body.empTime=4;o.body.disrupted=1;if(r===this.player)this.sunset?.counter(o,this.time);}else{o.body.vx+=dx/Math.max(1,d)*240;o.body.vy+=dy/Math.max(1,d)*240;this.hit(r,o,20*multiplier);}}
    }
    if(item==='airstrike'){const target=targets[0];for(let i=0;i<3;i++){const p=this.track.at((target?.s??r.s+500)+i*120);this.hazards.push({id:this.nextId++,x:p.x,y:p.y,owner:r.id,life:3,arm:1.8+i*.15,type:'airstrike',radius:145});}this.emit('warning',r,1,'AIRSTRIKE INBOUND');}
  }
  takedown(owner:Racer,target:Racer,previousHp:number){if(previousHp>0&&target.body.hp===0&&owner!==target){owner.kills++;refillNitro(owner.body,30);this.emit('warning',owner,1,owner.kills>1?'MULTI TAKEDOWN':'TAKEDOWN');}}
  hit(owner:Racer,target:Racer,amount:number){const hp=target.body.hp;damage(target.body,amount);if(owner===this.player&&hp>target.body.hp)this.sunset?.counter(target,this.time);this.takedown(owner,target,hp);}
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
        if(h.type==='oil'){r.body.oilTime=2;if(h.owner===this.localId)this.sunset?.counter(r,this.time);}
        else if(h.type==='crate'){damage(r.body,5);r.body.vx*=.92;r.body.vy*=.92;h.life=0;this.emit('collision',r,70,undefined,h.x,h.y);}
        else {this.hit(this.racers[h.owner],r,45);this.emit('explosion',r,.8,undefined,h.x,h.y,'mine');h.life=0;}
      }
    }this.hazards=this.hazards.filter(h=>h.life>0);
  }
  finish(){
    this.patrol?.reset();
    const r=this.player,order=this.standings,position=order.indexOf(r)+1,base=this.mode==='time'?900:2600-(position-1)*240,clean=r.hits===0,noRespawn=r.respawns===0,comeback=position===1;
    const bonus=Math.round(r.body.driftDistance*.08)+r.kills*(this.mode==='combat'?500:250)+r.nearMisses*80+(clean?500:0)+(noRespawn?250:0)+(comeback?350:0)+(this.mode==='boss'&&position===1?3000:0);
    this.result={position,time:r.finished||this.time,bestLap:r.laps.length?Math.min(...r.laps):0,speed:r.topSpeed,drift:r.body.driftDistance,boosts:r.boosts,kills:r.kills,near:r.nearMisses,air:r.airTime,base,bonus,total:base+bonus,clean,noRespawn,comeback,mode:this.mode};
    // The field keeps moving during the finish camera. Snapshot the adjacent driver now.
    const rival=order[position===1?1:position-2],style=rival&&this.nitroStyle(rival);
    if(style)this.result.rival={name:rival.name,style,gap:position===1?undefined:r.finished-rival.finished};
    if(this.sunset&&!this.networked){
      if(this.mode==='time')this.result.sector=this.sunset.best;
      if(this.mode==='classic'||this.mode==='combat')this.result.goal=this.sunset.achieved;
    }
  }
}
