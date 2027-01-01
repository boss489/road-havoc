import { clamp } from './data.ts';
import { surfaces, type Surface } from './terrain.ts';
import type { Track } from './track.ts';
import type { Body } from './physics.ts';

type ContactRoad=Pick<Track,'region'|'nearest'|'material'|'surfaceAt'|'samples'|'shortcut'>;

// The same branch/main-road fallback is shared by physics and HUD.
export function roadContact(road:ContactRoad,x:number,y:number,hint:number){
  let near=road.nearest(x,y,hint);
  if(road.region&&near.branch&&near.distance>near.width*.5){
    const main=road.nearest(x,y,near.index,false);
    if(main.distance<=main.width*.5)near=main;
  }
  return {near,offroad:near.distance>near.width*.5};
}

export function shoulderSurface(region:number,kind:Surface):Surface{
  if(region===5||kind==='snow'||kind==='ice')return 'snow';
  if(region===7||region===10||kind==='ash')return 'ash';
  if(kind==='sand'||kind==='dirt'||kind==='gravel')return kind;
  return region===1||region===3||region===6?'gravel':'dirt';
}

// Visual sampling follows the drawn ribbon, not centre-line lap progress.
// An individual tyre can leave the road before the car centre does.
export function wheelMaterial(road:ContactRoad,x:number,y:number,hint:number):Surface{
  const cut=road.shortcut,a=cut[0],b=cut[cut.length-1];
  const dx=b.x-a.x,dy=b.y-a.y,px=x-a.x,py=y-a.y,len2=dx*dx+dy*dy;
  const along=(px*dx+py*dy)/len2;
  if(along>=0&&along<1&&(px*dy-py*dx)**2<=len2*(a.width/2)**2)
    return road.material(cut[Math.floor(along*(cut.length-1))].s);
  const p=road.nearest(x,y,hint,false);
  const behind=(x-p.x)*Math.cos(p.heading)+(y-p.y)*Math.sin(p.heading)<0;
  const kind=road.material(behind?road.samples.at(p.index-1)!.s:p.s);
  return p.distance>p.width*.5?shoulderSurface(road.region,kind):kind;
}

export type RoadCue={label:string;detail:string;tone:'dry'|'loose'|'slippery'|'danger'|'air';grip:number|null};
export function roadCue(road:ContactRoad,body:Body,hint:number):RoadCue{
  const {near,offroad}=roadContact(road,body.x,body.y,hint);
  const terrain=road.surfaceAt(body.x,body.y,near.s);
  // Relative road grip, not an acceleration/slip measurement.
  const base=(offroad ? .54 : near.branch&&!road.region ? .75 : 1)*terrain.grip;
  const grip=Math.round(clamp(base,0,1)*100);
  if(body.z>=1)return {label:'체공 중',detail:'착지 대기',tone:'air',grip:null};
  if(body.oilTime>0)return {label:'오일 미끄럼',detail:'조향 안정',tone:'danger',grip:Math.round(grip*.18)};
  if(offroad)return {label:'노면 이탈',detail:'도로로 복귀',tone:'danger',grip};
  const sliding=!body.drifting&&body.gripRecovery>=.75&&Math.abs(body.forwardSpeed)>125&&Math.abs(body.lateralSpeed)>35&&Math.abs(body.driftAngle)>.20;
  const kind=terrain.kind;
  const tone=sliding?'danger':kind==='ice'||kind==='water'||kind==='wet'?'slippery':kind==='asphalt'?'dry':'loose';
  return {label:surfaces[kind].label,detail:sliding?'미끄러짐 · 조향 완화':grip<80?'접지 '+grip+'% · 감속 권장':'접지 '+grip+'%',tone,grip};
}
