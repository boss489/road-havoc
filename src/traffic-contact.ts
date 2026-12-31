import {clamp} from './data.ts';
import {barrierContact,type Body} from './physics.ts';

/** Kinematic civilian road user: previous and current positions are sampled from
 * its deterministic route, not advanced by the racer's collision. */
export interface TrafficHull {x:number;y:number;px:number;py:number;heading:number;length:number;width:number;vx:number;vy:number;bus:boolean}
export interface TrafficImpact {nx:number;ny:number;speed:number;x:number;y:number}
const axes=(h:number)=>[[Math.cos(h),Math.sin(h)],[-Math.sin(h),Math.cos(h)]];
const extent=(h:number,l:number,w:number,x:number,y:number)=>(Math.abs(Math.cos(h)*x+Math.sin(h)*y)*l+Math.abs(-Math.sin(h)*x+Math.cos(h)*y)*w)/2;

// Continuous SAT for translating oriented rectangles on the 120-Hz physics tick.
// Normal points *out* of the civilian, toward the racer; retain the entry side
// even if a very fast car has travelled completely through the rectangle.
function sweep(b:Body,c:TrafficHull){
  const dx=b.px-c.px,dy=b.py-c.py,ux=b.x-b.px-c.x+c.px,uy=b.y-b.py-c.y+c.py;
  let entry=0,exit=1,nx=0,ny=0;
  for(const [x,y] of [...axes(b.heading),...axes(c.heading)]){
    const radius=extent(b.heading,b.spec.length,b.spec.width,x,y)+extent(c.heading,c.length,c.width,x,y),d=dx*x+dy*y,v=ux*x+uy*y;
    if(Math.abs(v)<1e-8){if(Math.abs(d)>radius)return null;continue;}
    let lo=(-radius-d)/v,hi=(radius-d)/v;if(lo>hi)[lo,hi]=[hi,lo];
    if(lo>entry){entry=lo;const sign=Math.sign(d+lo*v)||1;nx=x*sign;ny=y*sign;}exit=Math.min(exit,hi);if(entry>exit)return null;
  }
  return entry>0&&entry<=1?{entry,nx,ny}:null;
}

export function resolveTrafficContact(b:Body,c:TrafficHull):TrafficImpact|null {
  // Airborne cars may clear a low passenger car or a high bus at its true height.
  if(b.z>=(c.bus?27:18))return null;
  const reach=Math.hypot(c.length,c.width)/2+Math.hypot(b.spec.length,b.spec.width)/2+4;
  if(Math.max(b.x,b.px)<Math.min(c.x,c.px)-reach||Math.min(b.x,b.px)>Math.max(c.x,c.px)+reach||Math.max(b.y,b.py)<Math.min(c.y,c.py)-reach||Math.min(b.y,b.py)>Math.max(c.y,c.py)+reach)return null;
  let nx=0,ny=0;
  const hit=sweep(b,c);
  if(hit){
    ({nx,ny}=hit);const t=hit.entry;
    // Rewind to the collision instant in the relative frame, then move the
    // contact along only the civilian's remaining normal travel. No pass-through.
    const remaining=((c.x-c.px)*nx+(c.y-c.py)*ny)*(1-t);
    b.x=b.px+(b.x-b.px)*t+nx*(remaining+.65);b.y=b.py+(b.y-b.py)*t+ny*(remaining+.65);
  }else{
    // Initial overlap or slow side scrape; use the minimum penetration axis.
    // barrierContact has a ramp exception intended for static guardrails, so
    // evaluate the hull at ground height after the true vehicle-height test.
    const overlap=barrierContact({...b,z:0},c);if(!overlap)return null;
    nx=-overlap.nx;ny=-overlap.ny;b.x+=nx*(overlap.depth+.65);b.y+=ny*(overlap.depth+.65);
  }
  // Correct tiny residual overlap (e.g. on a curve) without changing entry side.
  const support=extent(b.heading,b.spec.length,b.spec.width,nx,ny)+extent(c.heading,c.length,c.width,nx,ny)+.65;
  const gap=(b.x-c.x)*nx+(b.y-c.y)*ny;if(gap<support){b.x+=nx*(support-gap);b.y+=ny*(support-gap);}
  const closing=Math.max(0,-((b.vx-c.vx)*nx+(b.vy-c.vy)*ny)),before=Math.hypot(b.vx,b.vy);
  if(closing>0){
    // Heavy buses behave as a less yielding obstacle. Head-on/rear-end remove
    // the inward normal velocity; glancing contact keeps most tangential speed.
    const weight=clamp((c.bus?3100:1450)/b.spec.mass,.5,3),severity=clamp(closing/600,0,1),rebound=clamp((c.bus?.14:.065)*Math.sqrt(weight)*severity,.025,.24);
    const impulse=closing*(1+rebound),tx=-ny,ty=nx;
    const tangential=(b.vx-c.vx)*tx+(b.vy-c.vy)*ty,friction=clamp((c.bus?.16:.095)*severity*Math.sqrt(weight),.025,.24);
    b.vx+=nx*impulse-tx*tangential*friction;b.vy+=ny*impulse-ty*tangential*friction;
    const turn=nx*Math.sin(b.heading)-ny*Math.cos(b.heading);
    b.angularVelocity+=clamp(turn*closing*.0025*Math.sqrt(weight),-.95,.95);
    // Nudge body rotation and tyre recovery but never disable steering/nitro.
    if(closing>100){b.gripRecovery=Math.min(b.gripRecovery,.72);b.driftCharge=0;b.drifting=false;}
    if(before>0&&closing>100)b.disrupted=Math.max(b.disrupted,Math.min(.24,closing/2400));
  }
  b.forwardSpeed=b.vx*Math.cos(b.heading)+b.vy*Math.sin(b.heading);b.lateralSpeed=-b.vx*Math.sin(b.heading)+b.vy*Math.cos(b.heading);
  const nose=extent(b.heading,b.spec.length,b.spec.width,nx,ny);
  return {nx,ny,speed:closing,x:b.x-nx*nose,y:b.y-ny*nose};
}
