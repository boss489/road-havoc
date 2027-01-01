import { angleDelta, clamp, type CarSpec, type Upgrades } from './data.ts';
import {elevation,slopeAt,surfaces} from './terrain.ts';
import type { Barrier, Track } from './track.ts';
export interface Input { steer:number; throttle:number; brake:boolean; drift:boolean; boost:boolean; item:boolean }
export const neutralInput = ():Input => ({steer:0,throttle:0,brake:false,drift:false,boost:false,item:false});
export interface Body {
  x:number; y:number; px:number; py:number; vx:number; vy:number; heading:number; previousHeading:number; angularVelocity:number;
  forwardSpeed:number; lateralSpeed:number; acceleration:number; steeringAngle:number; driftAngle:number; reverseTime:number;
  traction:number; nitro:number; hp:number; maxHp:number; spec:CarSpec; upgrades:Upgrades;
  drifting:boolean; driftCharge:number; driftDistance:number; driftDirection:number; driftTime:number;
  boostTime:number; boosting:boolean; nitroExhausted:boolean; miniBoost:number; gripRecovery:number; wallCooldown:number;
  groundHeight:number; suspension:number; suspensionVelocity:number; roadSlope:number;
  z:number; vz:number; jumpCooldown:number; oilTime:number; empTime:number; shieldTime:number; armorTime:number; ramTime:number; invincible:number; disrupted:number;
}
export function createBody(spec:CarSpec,upgrades:Upgrades,x:number,y:number,heading:number):Body {
  return {x,y,px:x,py:y,vx:0,vy:0,heading,previousHeading:heading,angularVelocity:0,forwardSpeed:0,lateralSpeed:0,acceleration:0,steeringAngle:0,driftAngle:0,reverseTime:0,traction:1,nitro:spec.nitro*.65,hp:spec.hp,maxHp:spec.hp,spec,upgrades,drifting:false,driftCharge:0,driftDistance:0,driftDirection:0,driftTime:0,boostTime:0,boosting:false,nitroExhausted:false,miniBoost:0,gripRecovery:1,wallCooldown:0,groundHeight:0,suspension:0,suspensionVelocity:0,roadSlope:0,z:0,vz:0,jumpCooldown:0,oilTime:0,empTime:0,shieldTime:0,armorTime:0,ramTime:0,invincible:3,disrupted:0};
}
export function refillNitro(b:Body,amount:number){b.nitro=Math.min(b.spec.nitro,b.nitro+amount*(1+b.upgrades.nitro*.025));}
export function stepBody(b:Body,input:Input,dt:number,surface:number,curvature:number,road?:Pick<Track,'region'|'heightAt'|'surfaceAt'>,s?:number) {
  const terrain=road?.surfaceAt(b.x,b.y,s),tyre=terrain?.road??surfaces.asphalt;
  const offroad=surface<.8;
  surface*=terrain?.grip??1;
  b.px=b.x; b.py=b.y; b.previousHeading=b.heading;
  for(const key of ['miniBoost','boostTime','wallCooldown','jumpCooldown','oilTime','empTime','shieldTime','armorTime','ramTime','invincible','disrupted'] as const)b[key]=Math.max(0,b[key]-dt);
  const speed=Math.hypot(b.vx,b.vy),longitudinal=b.vx*Math.cos(b.heading)+b.vy*Math.sin(b.heading),wasDrifting=b.drifting;
  // Only explicit negative throttle can shift to reverse, including an AI backing out of a blocked turn.
  b.reverseTime=input.brake&&input.throttle<0&&b.z<1&&(b.reverseTime>=.4||Math.abs(longitudinal)<8)?Math.min(.4,b.reverseTime+dt):0;
  const reversing=b.reverseTime>=.4;
  b.drifting=input.drift && speed>125 && longitudinal>0 && (Math.abs(input.steer)>.12 || wasDrifting) && b.z<1;
  if(b.drifting&&!wasDrifting){b.driftDirection=Math.sign(input.steer);b.driftTime=0;b.driftCharge=0;}
  if(!b.drifting&&wasDrifting){
    if(b.driftCharge>.4){b.miniBoost=b.driftCharge>2.4?1.3:b.driftCharge>1.25?.85:.45;refillNitro(b,b.driftCharge*7*b.spec.drift);}
    b.gripRecovery=.1;
  }
  b.gripRecovery=Math.min(1,b.gripRecovery+dt*2.5);
  const steer=clamp(input.steer,-1,1),steerResponse=steer*b.steeringAngle<=0?24:14;
  b.steeringAngle+=(steer-b.steeringAngle)*(1-Math.exp(-dt*steerResponse*tyre.steer));
  const yawLimit=1.85/(1+speed/900), steerGain=b.drifting?1.4+b.upgrades.brakes*.006:1;
  const desiredYaw=b.steeringAngle*yawLimit*clamp(longitudinal/95,-1,1)*steerGain*tyre.steer*(b.z>1?.16:1);
  b.angularVelocity+=(desiredYaw-b.angularVelocity)*(1-Math.exp(-dt*((b.drifting?9:18)+b.upgrades.suspension*.22)));
  b.angularVelocity=clamp(b.angularVelocity,-2.5,2.5);
  b.heading+=b.angularVelocity*dt;
  const fx=Math.cos(b.heading),fy=Math.sin(b.heading),rx=-fy,ry=fx;
  let forward=b.vx*fx+b.vy*fy, lateral=b.vx*rx+b.vy*ry;
  b.driftAngle=Math.atan2(lateral,Math.max(20,Math.abs(forward)));
  const grip=b.spec.grip*surface*(b.oilTime>0?.18:1)*(b.drifting?.20:(.35+.65*b.gripRecovery))*(b.z>1?.02:1);
  b.traction=grip/b.spec.grip;
  lateral*=Math.exp(-grip*dt);
  if(b.drifting) {
    b.driftTime+=dt;
    // Require a real corner, sustained direction and velocity: straight-line weaving earns nothing.
    const quality= Math.abs(curvature)>.00065 && Math.sign(curvature)===b.driftDirection && Math.abs(b.driftAngle)>.13 && Math.abs(b.driftAngle)<1.05 && b.wallCooldown===0 && Math.sign(b.angularVelocity)===b.driftDirection;
    if(quality){b.driftCharge=Math.min(3.2,b.driftCharge+dt*speed/330);b.driftDistance+=speed*dt;}
    else b.driftCharge=Math.max(0,b.driftCharge-dt*.45);
  }
  const throttle=input.brake?0:clamp(input.throttle,0,1);
  const canBoost=throttle>0&&forward>=0;
  // A VOLT can recharge in the next fixed step, before the next input sample.
  b.nitroExhausted=input.boost&&(b.nitroExhausted||b.nitro<=0);
  const usingNitro=input.boost&&!b.nitroExhausted&&b.empTime===0&&canBoost;
  b.boosting=canBoost&&(usingNitro||b.miniBoost>0||b.boostTime>0);
  if(usingNitro){
    b.nitro=Math.max(0,b.nitro-dt*23/(1+b.upgrades.turbo*.025));
    b.nitroExhausted=b.nitro===0;
  }
  else if(b.spec.id==='volt')refillNitro(b,dt*1.7);
  if(usingNitro&&b.spec.id==='nightfall')b.shieldTime=Math.max(b.shieldTime,.12);
  const powerBoost=canBoost&&(usingNitro||b.boostTime>0);
  const maxSpeed=b.spec.speed*(powerBoost?1.62:b.boosting?1.4:1);
  const engine=reversing?-Math.min(180,b.spec.acceleration*.65)*Math.max(0,1-Math.max(0,-forward-60)/40):b.spec.acceleration*throttle*Math.max(0,1-Math.max(0,forward-maxSpeed*.8)/(maxSpeed*.32))*(powerBoost?2.8:b.boosting?1.85:1)*(b.disrupted>0?.4:1);
  const drag=forward*Math.abs(forward)*.00023+forward*.026;
  const rolling=(offroad?(b.spec.id==='raptor'?18:70):tyre.drag)*Math.sign(forward);
  const grade=road?.region?slopeAt(road.region,b.x,b.y,b.heading):0;
  b.acceleration=engine*tyre.drive-drag-rolling-(b.z>0?0:grade*260)-(input.brake&&!reversing?(370+b.upgrades.brakes*22)*tyre.brake*Math.sign(forward):0);
  const previousForward=forward;forward+=b.acceleration*dt;
  if(throttle===0&&!reversing&&forward*previousForward<=0)forward=0;
  if(b.drifting)forward+=Math.min(65,Math.abs(lateral)*.4)*dt;
  // Releasing nitro sheds overspeed through drag/brakes, without snapping to the cruise cap.
  forward=clamp(forward,-100,b.spec.speed*1.62*1.09);
  b.forwardSpeed=forward;b.lateralSpeed=lateral;
  b.vx=fx*forward+rx*lateral;b.vy=fy*forward+ry*lateral;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  if(road){
    const height=road.heightAt(b.x,b.y),rise=height-(terrain?.height??height),travel=Math.hypot(b.vx,b.vy)*dt;
    const slope=travel>.01?rise/travel:0,stiffness=180+b.upgrades.suspension*42+(b.spec.id==='raptor'?160:0),damping=Math.sqrt(stiffness)*1.15;
    // A damped body follows the road; the same crest can lift a fast car clear of it.
    if(b.z===0){
      b.suspension-=rise-(road.region?elevation(road.region,b.x,b.y)-elevation(road.region,b.px,b.py):0);
      b.suspensionVelocity+=(-stiffness*b.suspension-damping*b.suspensionVelocity)*dt;
      b.suspension=clamp(b.suspension+b.suspensionVelocity*dt,-2,3);
      if(b.roadSlope>0&&slope<=0&&height-elevation(road.region,b.x,b.y)>5&&travel/dt>440&&b.jumpCooldown===0){
        b.z=.1;b.vz=Math.min(32,travel/dt*.038)/(1+b.upgrades.suspension*.025);b.jumpCooldown=.8;
      }
    }else {b.z=Math.max(.001,b.z-rise);b.suspension*=Math.exp(-dt*12);b.suspensionVelocity=0;}
    b.roadSlope=slope;b.groundHeight=height;
  }
  if(b.z>0||b.vz>0){b.vz-=270*dt;b.z+=b.vz*dt;if(b.z<=0){const impact=b.vz;b.z=0;b.vz=0;if(b.jumpCooldown>1&&impact< -50&&b.spec.id!=='raptor'){const landing=.93+b.upgrades.suspension*.004;b.vx*=landing;b.vy*=landing;}if(b.jumpCooldown>1&&impact< -50)refillNitro(b,9);}}
}
export function damage(b:Body,amount:number) {
  if(b.invincible>0||b.shieldTime>0)return 0;
  const actual=amount*(b.armorTime>0?.3:1)/(1+b.upgrades.armor*.025);
  b.hp=Math.max(0,b.hp-actual);return actual;
}
export interface Contact { nx:number; ny:number; depth:number }
export function barrierContact(b:Body,rail:Barrier):Contact|null {
  const dx=rail.x-b.x,dy=rail.y-b.y;
  if((b.z>=18||b.z>=1&&b.jumpCooldown>1)||dx*dx+dy*dy>(rail.length/2+(b.spec.length+b.spec.width)/2+rail.width)**2)return null;
  const fx=Math.cos(b.heading),fy=Math.sin(b.heading),tx=Math.cos(rail.heading),ty=Math.sin(rail.heading);
  let depth=Infinity,nx=0,ny=0;
  for(const [ax,ay] of [[fx,fy],[-fy,fx],[tx,ty],[-ty,tx]]){
    const car=(Math.abs(fx*ax+fy*ay)*b.spec.length+Math.abs(-fy*ax+fx*ay)*b.spec.width)/2;
    const wall=(Math.abs(tx*ax+ty*ay)*rail.length+Math.abs(-ty*ax+tx*ay)*rail.width)/2;
    const d=dx*ax+dy*ay,overlap=car+wall-Math.abs(d);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;nx=ax*Math.sign(d||1);ny=ay*Math.sign(d||1);}
  }
  return {nx,ny,depth};
}
export function obbContact(a:Body,b:Body):Contact|null {
  const dx=b.x-a.x,dy=b.y-a.y;
  if(Math.abs(dx)>100||Math.abs(dy)>100||Math.abs(a.z-b.z)>25)return null;
  const af={x:Math.cos(a.heading),y:Math.sin(a.heading)},ar={x:-af.y,y:af.x},bf={x:Math.cos(b.heading),y:Math.sin(b.heading)},br={x:-bf.y,y:bf.x};
  let depth=Infinity,nx=0,ny=0;
  for(const axis of [af,ar,bf,br]){
    const ra=Math.abs(af.x*axis.x+af.y*axis.y)*a.spec.length*.46+Math.abs(ar.x*axis.x+ar.y*axis.y)*a.spec.width*.48;
    const rb=Math.abs(bf.x*axis.x+bf.y*axis.y)*b.spec.length*.46+Math.abs(br.x*axis.x+br.y*axis.y)*b.spec.width*.48;
    const d=dx*axis.x+dy*axis.y,overlap=ra+rb-Math.abs(d);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;nx=axis.x*Math.sign(d||1);ny=axis.y*Math.sign(d||1);}
  }return {nx,ny,depth};
}
// Sweep the previous OBBs along relative displacement; fixed 120 Hz bounds rotation error.
export function sweptContact(a:Body,b:Body):{time:number;nx:number;ny:number}|null {
  if(Math.abs(a.z-b.z)>25)return null;
  const dx=b.px-a.px,dy=b.py-a.py,ux=(b.x-b.px)-(a.x-a.px),uy=(b.y-b.py)-(a.y-a.py);
  const af={x:Math.cos(a.heading),y:Math.sin(a.heading)},ar={x:-af.y,y:af.x},bf={x:Math.cos(b.heading),y:Math.sin(b.heading)},br={x:-bf.y,y:bf.x};
  let enter=0,exit=1,nx=0,ny=0;
  for(const axis of [af,ar,bf,br]){
    const radius=(Math.abs(af.x*axis.x+af.y*axis.y)*a.spec.length+Math.abs(bf.x*axis.x+bf.y*axis.y)*b.spec.length)*.46+(Math.abs(ar.x*axis.x+ar.y*axis.y)*a.spec.width+Math.abs(br.x*axis.x+br.y*axis.y)*b.spec.width)*.48;
    const d=dx*axis.x+dy*axis.y,v=ux*axis.x+uy*axis.y;
    if(Math.abs(v)<1e-8){if(Math.abs(d)>radius)return null;continue;}
    let lo=(-radius-d)/v,hi=(radius-d)/v;if(lo>hi)[lo,hi]=[hi,lo];
    if(lo>enter){enter=lo;const side=Math.sign(d+v*lo);nx=axis.x*side;ny=axis.y*side;}exit=Math.min(exit,hi);if(enter>exit)return null;
  }
  return enter>0&&enter<=1?{time:enter,nx,ny}:null;
}
export function resolveCollision(a:Body,b:Body,contact:Contact) {
  const {nx,ny,depth}=contact,ia=1/a.spec.mass,ib=1/b.spec.mass,total=ia+ib;
  a.x-=nx*(depth+.1)*ia/total;a.y-=ny*(depth+.1)*ia/total;b.x+=nx*(depth+.1)*ib/total;b.y+=ny*(depth+.1)*ib/total;
  const relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(relative>=0)return 0;
  const force=-(1.25)*relative/total;
  a.vx-=force*ia*nx;a.vy-=force*ia*ny;b.vx+=force*ib*nx;b.vy+=force*ib*ny;
  a.angularVelocity+=clamp(Math.sin(angleDelta(Math.atan2(ny,nx),a.heading))*relative*.003,-.7,.7);
  b.angularVelocity-=clamp(Math.sin(angleDelta(Math.atan2(ny,nx),b.heading))*relative*.003,-.7,.7);
  const impact=-relative;
  damage(a,impact*.09*(b.boosting?1.7:1)*(b.ramTime>0?2:1)*b.spec.mass/a.spec.mass);
  damage(b,impact*.09*(a.boosting?1.7:1)*(a.ramTime>0?2:1)*a.spec.mass/b.spec.mass);
  if(impact>90){a.disrupted=.2;b.disrupted=.2;}
  return impact;
}
