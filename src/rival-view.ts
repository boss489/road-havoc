import {clamp} from './data.ts';
import type {Race, Result} from './race.ts';
import type {RoadScene} from './scene.ts';

type Box=Pick<DOMRect,'left'|'right'|'top'|'bottom'>;
type Anchor={x:number;y:number;scale:number};

// Keep the pointer over the roof. Slide the plate only as far as necessary
// to clear nearby cars and HUD elements, or leave it out if there's no room.
export function placePlate({x,y,scale}:Anchor,width:number,height:number,screenW:number,screenH:number,blocks:Box[]){
  const top=Math.floor(y-scale*1.05-height-5),bottom=top+height;
  if(scale<=0||top<6||y>screenH-10||x<16||x>screenW-16)return;
  let min=Math.max(6,x-width+10),max=Math.min(screenW-width-6,x-10);
  for(const b of blocks){
    if(top>=b.bottom+5||bottom<=b.top-5)continue;
    if(b.right<x)min=Math.max(min,b.right+5);
    else max=Math.min(max,b.left-width-5);
  }
  if(min>max)return;
  const left=clamp(x-width/2,min,max);
  return {left,top,pointer:x-left};
}

export function rivalCandidates(race:Race,previous:number){
  const p=race.player;
  if(p.finished||p.destroyed>0)return [];
  const marked=race.sunset?.charge?.attacker??race.sunset?.counterTarget;
  return race.racers.flatMap(r=>{
    const style=race.nitroStyle(r);
    if(!style||r.finished||r.destroyed>0)return [];
    const distance=Math.hypot(p.body.x-r.body.x,p.body.y-r.body.y);
    if(distance>450)return [];
    // A small margin prevents rapid swaps when two cars run side by side.
    return [{r,style,marked:r===marked,priority:r===marked?-Infinity:distance-(r.id===previous?20:0)}];
  }).sort((a,b)=>a.priority-b.priority);
}

export function rivalHUD(ui:HTMLElement,race:Race,scene:RoadScene,bolt:string){
  if(!race.racers.some(r=>race.nitroStyle(r)))return;
  const plate=document.createElement('div');
  plate.className='rival-plate';
  plate.innerHTML=`<span>${bolt}<b></b></span><strong></strong>`;
  const name=plate.querySelector('b')!,style=plate.querySelector('strong')!;
  const obstacles=ui.querySelectorAll('.position,.lap-panel,.item-status,#guide,#minimap,.minimap-panel button,#section-name,#countdown,#race-notice,.speedometer,#drift-meter,.touch-controls button,.steer-pad,.edge-steer .icon,.race-footer');
  ui.append(plate);
  let previous=-1;
  return ()=>{
    const candidates=rivalCandidates(race,previous);
    if(candidates.length){
      // Read all bounds together after HUD updates. Fixed-size text stays sharp
      // even when the WebGL resolution changes, and touch areas stay untouched.
      const {width,height}=plate.getBoundingClientRect();
      const hud:Box[]=[];
      for(const el of obstacles){
        if(el.matches('#race-notice:not(.show),#drift-meter:not(.active)')&&!el.getAnimations().length)continue;
        const box=el.getBoundingClientRect();
        if(!box.width||!box.height)continue;
        // Reserve the full 8px travel of the notice during its fade.
        if(el.id==='race-notice')hud.push({left:box.left,right:box.right,top:box.top-8,bottom:box.bottom+8});
        else hud.push(box);
        if(el.id==='drift-meter')hud.push(el.querySelector('span')!.getBoundingClientRect());
      }
      const blocks=[...hud];
      const cars=race.racers.map(r=>scene.projectCar(r.id));
      for(const [id,{x,y,scale}] of cars.entries()){
        if(scale<=0||race.racers[id].destroyed>0)continue;
        blocks.push({left:x-.8*scale,right:x+.8*scale,top:y-(id===race.localId?1.5:1)*scale,bottom:y+scale});
      }
      for(const {r,style:tactic,marked} of candidates){
        const anchor=cars[r.id];
        if(hud.some(b=>anchor.x>=b.left&&anchor.x<=b.right&&anchor.y>=b.top&&anchor.y<=b.bottom))continue;
        const spot=placePlate(anchor,width,height,innerWidth,innerHeight,blocks);
        if(!spot)continue;
        if(previous!==r.id){
          name.textContent=r.name;
          style.textContent=tactic;
          plate.dataset.style=tactic;
          previous=r.id;
        }
        plate.classList.toggle('marked',marked);
        plate.classList.toggle('boosting',r.body.boosting);
        plate.style.transform=`translate(${spot.left}px,${spot.top}px)`;
        plate.style.setProperty('--pointer',spot.pointer+'px');
        plate.style.visibility='visible';
        return;
      }
    }
    plate.style.visibility='hidden';
    previous=-1;
  };
}

export function rivalSummary({rival}:Result){
  if(!rival)return '상세 주행 기록';
  const driver=`${rival.name} (${rival.style})`;
  return rival.gap===undefined?`주행 기록 · 완주 당시 2위 ${driver}`:
    `주행 기록 · 앞차 ${driver} · ${rival.gap===0?'동시 완주':rival.gap.toFixed(2)+'초 차'}`;
}
