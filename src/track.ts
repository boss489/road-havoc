import { angleDelta, clamp } from './data.ts';
import { CIRCUITS, validRegion } from './circuits.ts';
import {elevation,materialAt,surfaces} from './terrain.ts';
export interface Point { x: number; y: number }
export interface Sample extends Point { s: number; heading: number; curvature: number; width: number }
export interface Barrier extends Point { heading:number; length:number; width:number }
export const WORLD = { width: 6200, height: 5800 };
// Original clockwise coastal circuit: promenade, S bends, park, docks, hairpin and skyline straight.
export const CONTROL_POINTS: Point[] = [
  [1550,4400],[1550,3350],[1500,2300],[1800,1350],[2500,850],
  [3150,1050],[3300,1600],[3850,2000],[4450,1650],[5000,1650],
  [5350,2200],[5050,2900],[4400,3100],[4050,3650],[4700,4100],
  [5100,4600],[4750,5000],[3950,4750],[3000,4650],[2400,5100],[1750,5050]
].map(([x,y])=>({x,y}));
const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
function catmull(p0:Point,p1:Point,p2:Point,p3:Point,t:number):Point {
  const f=(a:number,b:number,c:number,d:number)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
  return {x:f(p0.x,p1.x,p2.x,p3.x), y:f(p0.y,p1.y,p2.y,p3.y)};
}
export interface RoadPatch extends Point { heading:number; length:number; width:number; height:number; kind:'repair'|'ripple'|'pothole'|'crest' }
export class Track {
  region:number; patches:RoadPatch[]=[];
  samples: Sample[]=[]; length=0; gates=16;
  shortcut: Sample[]=[]; shortcutStart=0; shortcutEnd=0;
  barriers:Barrier[]=[];
  constructor(region=0) {
    this.region=validRegion(region)?region:0;
    const points=this.region?CIRCUITS[this.region].points.map(([x,y])=>({x,y})):CONTROL_POINTS;
    const n=points.length;
    for(let i=0;i<n;i++) for(let j=0;j<48;j++) {
      const p=catmull(points[(i+n-1)%n],points[i],points[(i+1)%n],points[(i+2)%n],j/48);
      if(this.samples.length) this.length+=Math.hypot(p.x-this.samples.at(-1)!.x,p.y-this.samples.at(-1)!.y);
      this.samples.push({...p,s:this.length,heading:0,curvature:0,width:290});
    }
    this.length+=Math.hypot(this.samples[0].x-this.samples.at(-1)!.x,this.samples[0].y-this.samples.at(-1)!.y);
    for(let i=0;i<this.samples.length;i++) {
      const a=this.samples[i], b=this.samples[(i+1)%this.samples.length];
      a.heading=Math.atan2(b.y-a.y,b.x-a.x);
      const [from,to,amount]=CIRCUITS[this.region].narrowing,fraction=a.s/this.length;
      const profile=CIRCUITS[this.region].widthProfile;
      if(profile){const end=profile.findIndex((row,k)=>k>0&&fraction<=row[0]);const [lo,w0]=profile[Math.max(0,end-1)],[hi,w1]=profile[end<0?profile.length-1:end];const u=hi>lo?clamp((fraction-lo)/(hi-lo),0,1):0;a.width=lerp(w0,w1,u*u*(3-2*u));}
      else a.width=CIRCUITS[this.region].width-(fraction>from&&fraction<to?amount:0);
    }
    for(let i=0;i<this.samples.length;i++) {
      const a=this.samples[(i-3+this.samples.length)%this.samples.length], b=this.samples[(i+3)%this.samples.length];
      this.samples[i].curvature=angleDelta(b.heading,a.heading)/Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
    }
    const [shortcutStart,shortcutEnd]=CIRCUITS[this.region].shortcut;
    this.shortcutStart=this.samples[Math.round(shortcutStart*48)].s; this.shortcutEnd=this.samples[Math.round(shortcutEnd*48)].s;
    const a=this.at(this.shortcutStart), b=this.at(this.shortcutEnd);
    for(let i=0;i<=60;i++) this.shortcut.push({x:lerp(a.x,b.x,i/60),y:lerp(a.y,b.y,i/60),s:lerp(a.s,b.s,i/60),heading:Math.atan2(b.y-a.y,b.x-a.x),curvature:0,width:125});
    const shortcutLength=Math.hypot(b.x-a.x,b.y-a.y),tx=(b.x-a.x)/shortcutLength,ty=(b.y-a.y)/shortcutLength,clearance=this.shortcut[0].width/2+29;
    // Rendering and collisions use the same rails, including the open shortcut mouths.
    for(let i=0;i<this.samples.length;i+=9)for(const side of [-1,1]){
      const start=this.samples[i],end=this.samples[Math.min(i+9,this.samples.length)%this.samples.length];
      // Each shared endpoint uses its own width, so narrowing cannot leave an exposed end cap.
      const ax=start.x-Math.sin(start.heading)*(start.width/2+29)*side,ay=start.y+Math.cos(start.heading)*(start.width/2+29)*side;
      const bx=end.x-Math.sin(end.heading)*(end.width/2+29)*side,by=end.y+Math.cos(end.heading)*(end.width/2+29)*side,dx=bx-ax,dy=by-ay;
      // Clip the entire segment against the shortcut lane and verge, not just its first point.
      let enter=0,leave=1;
      for(const [position,velocity,min,max] of [
        [(ax-a.x)*tx+(ay-a.y)*ty,dx*tx+dy*ty,0,shortcutLength],
        [-(ax-a.x)*ty+(ay-a.y)*tx,-dx*ty+dy*tx,-clearance,clearance]
      ]){
        if(Math.abs(velocity)<1e-8){if(position<min||position>max){enter=1;leave=0;break;}}
        else {const u=(min-position)/velocity,v=(max-position)/velocity;enter=Math.max(enter,Math.min(u,v));leave=Math.min(leave,Math.max(u,v));}
      }
      for(const [from,to] of enter<leave?[[0,enter],[leave,1]]:[[0,1]]){
        if(to-from<1e-6)continue;
        this.barriers.push({x:ax+dx*(from+to)/2,y:ay+dy*(from+to)/2,heading:Math.atan2(dy,dx),length:Math.hypot(dx,dy)*(to-from),width:5.6});
      }
    }
    // Road and vehicle sampling share the same fixed patches on every client.
    for(const [i,f] of [.065,.18,.305,.57,.69,.835,.935].entries()){
      const p=this.at(f*this.length),kind=(['repair','ripple','pothole','crest'] as const)[i%4];
      const lane=kind==='pothole'?p.width*.22:0;
      this.patches.push({x:p.x-Math.sin(p.heading)*lane,y:p.y+Math.cos(p.heading)*lane,heading:p.heading,
        length:kind==='ripple'?300:kind==='crest'?180:140,width:kind==='pothole'?55:p.width*.6,
        height:(kind==='crest'?10:kind==='ripple'?3:4)*CIRCUITS[this.region].roughness,kind});
    }
  }
  private bumps(x:number,y:number){
    let height=0,roughness=0;
    for(const p of this.patches){
      const dx=x-p.x,dy=y-p.y,a=(dx*Math.cos(p.heading)+dy*Math.sin(p.heading))/p.length,b=(-dx*Math.sin(p.heading)+dy*Math.cos(p.heading))/p.width;
      if(Math.abs(a)>=1||Math.abs(b)>=1)continue;
      const envelope=Math.cos(a*Math.PI/2)**2*Math.cos(b*Math.PI/2)**2;
      const shape=p.kind==='ripple'?.55+.45*Math.cos(a*Math.PI*6):p.kind==='pothole'?1-.85*Math.exp(-18*(a*a+b*b)):1;
      height+=p.height*envelope*shape;roughness=Math.max(roughness,envelope*CIRCUITS[this.region].roughness);
    }
    return {height,roughness};
  }
  material(s:number){return materialAt(this.region,s/this.length);}
  surfaceAt(x:number,y:number,s?:number){
    const kind=this.region?this.material(s??this.nearest(x,y).s):'asphalt',road=surfaces[kind];
    const {height,roughness}=this.bumps(x,y);
    return {kind,road,height:height+elevation(this.region,x,y),roughness,grip:road.grip*(1-roughness*.045)};
  }
  heightAt(x:number,y:number){return elevation(this.region,x,y)+this.bumps(x,y).height;}

  at(s:number):Sample {
    s=(s%this.length+this.length)%this.length;
    let lo=0,hi=this.samples.length-1;
    while(lo<hi){const m=Math.ceil((lo+hi)/2); if(this.samples[m].s>s)hi=m-1; else lo=m;}
    const a=this.samples[lo],b=this.samples[(lo+1)%this.samples.length], d=(b.s-a.s+this.length)%this.length;
    const t=d?clamp((s-a.s)/d,0,1):0;
    return {...a,x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),s,heading:a.heading+angleDelta(b.heading,a.heading)*t};
  }
  nearest(x:number,y:number,hint=-1,includeShortcut=true):Sample & { distance:number; index:number; branch:boolean } {
    let best=Infinity, index=0, branch=false, found=this.samples[0];
    const n=this.samples.length, range=hint<0?n:65;
    for(let k=0;k<range;k++) {
      const i=hint<0?k:(hint+k-32+n)%n, p=this.samples[i], d=(p.x-x)**2+(p.y-y)**2;
      if(d<best){best=d;index=i;found=p;}
    }
    if(best>600**2 && hint>=0) return this.nearest(x,y,-1,includeShortcut);
    if(includeShortcut)for(const p of this.shortcut){const d=(p.x-x)**2+(p.y-y)**2;if(d<best){best=d;found=p;branch=true;}}
    if(branch){
      // Control points are not spaced evenly: shortcut distance cannot be scaled into a sample index.
      let lo=0,hi=n-1;
      while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(this.samples[mid].s>found.s)hi=mid-1;else lo=mid;}
      index=lo;
    }
    return {...found,distance:Math.sqrt(best),index,branch};
  }
  section(s:number) {
    const t=((s%this.length)+this.length)%this.length/this.length;
    return CIRCUITS[this.region].sections[[.13,.27,.40,.55,.70,.82,1.01].findIndex(end=>t<end)];
  }
}
export const track = new Track();
