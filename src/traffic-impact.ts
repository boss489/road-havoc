import { clamp } from './data.ts';

/** Render/audio-only interpretation of a single civilian-traffic contact.
 * The normal points away from the struck vehicle into the racer. The physics
 * simulation owns separation, rotation, speed loss, damage and cooldown. */
export type TrafficImpactEvent={type:string;x:number;y:number;value:number;racer:number;other?:number;text?:string;impactKind?:string;impactHeavy?:boolean;normalX?:number;normalY?:number};
type Driver={x:number;y:number;heading:number};
export type TrafficCue='traffic-scrape'|'traffic-crash'|'traffic-heavy';
export function trafficImpact(e:TrafficImpactEvent,b:Driver,localId:number){
  if(e.type!=='collision'||!(e.impactKind==='traffic'||e.impactKind===undefined&&!!e.text?.includes('접촉')))return undefined;
  const local=e.racer===localId,heavy=e.impactHeavy===true||(e.impactHeavy===undefined&&!!e.text?.includes('버스'));
  // Legacy traffic event coordinates used the player's centre. The finite
  // normal fallback is towards the player from contact, then opposite heading.
  let nx=Number.isFinite(e.normalX)&&Number.isFinite(e.normalY)?e.normalX!:b.x-e.x;
  let ny=Number.isFinite(e.normalX)&&Number.isFinite(e.normalY)?e.normalY!:b.y-e.y;
  let length=Math.hypot(nx,ny);
  if(!Number.isFinite(length)||length<.0001){nx=-Math.cos(b.heading);ny=-Math.sin(b.heading);length=1;}
  nx/=length;ny/=length;
  const value=Number.isFinite(e.value)?Math.max(0,e.value):0;
  // A light side rub produces short metallic scrape and a small spark fan;
  // harder collisions produce a body thump, chips and a stronger camera nudge.
  // Closing speed is emitted directly by traffic physics (up to ~640+).
  // Square-root perceptual compression keeps subtle contacts audible while
  // preserving an increasing response through full-speed impacts.
  const strength=clamp(Math.sqrt(value/(heavy?600:660)),.10,1);
  const cue:TrafficCue=strength<.36?'traffic-scrape':heavy?'traffic-heavy':'traffic-crash';
  const pan=local?clamp((Math.sin(b.heading)*nx-Math.cos(b.heading)*ny)*.80,-.8,.8):clamp((-Math.sin(b.heading)*(e.x-b.x)+Math.cos(b.heading)*(e.y-b.y))/500,-.88,.88);
  const momentum=strength*strength;
  return {local,heavy,nx,ny,strength,pan,cue,priority:local?strength>=.68?4:3:1,
    gain:.28+.72*strength,kick:local?.075+momentum*(heavy?.57:.45):0,
    shake:local?Math.min(.72,strength*.68):0,
    sparks:Math.round(5+strength*12+(heavy&&strength>=.36?4:0)),
    chips:Math.round(Math.max(0,strength-.34)*(heavy?10:7)),smoke:strength>.62?Math.round(3+strength*4):0};
}

/** Declarative original synthesis layers, scheduled together inside one pooled
 * Web Audio voice. Pure data also makes onset/duration/body-tone tests possible. */
export type TrafficLayer={kind:'grit'|'tone';start:number;duration:number;from:number;to:number;level:number;q?:number};
export function trafficCueLayers(cue:TrafficCue,strength:number):TrafficLayer[]{
  const s=clamp(strength,.1,1);
  const grit=(start:number,duration:number,from:number,to:number,level:number,q=.85):TrafficLayer=>({kind:'grit',start,duration,from,to,level,q});
  const tone=(start:number,duration:number,from:number,to:number,level:number):TrafficLayer=>({kind:'tone',start,duration,from,to,level});
  if(cue==='traffic-scrape')return [grit(0,.10+s*.18,4300,950,.22+.25*s,1.6),tone(.006,.08+s*.05,690,230,.075+.06*s),grit(.035,.11,1800,520,.08*s,.9)];
  if(cue==='traffic-crash')return [grit(0,.15+s*.13,2900,330,.28+.22*s,.85),tone(.003,.16+s*.10,145,40,.21+.10*s),grit(.041,.18,4400,650,.16*s,.9),tone(.032,.09,360,130,.09*s)];
  return [grit(0,.23+s*.15,1800,180,.32+.18*s,.75),tone(.004,.25+s*.10,102,31,.27+.10*s),grit(.035,.13,3900,580,.15+.05*s,1.2),grit(.09,.20,1600,270,.12*s,.8)];
}
