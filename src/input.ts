import { clamp } from './data.ts';
import { neutralInput, type Input } from './physics.ts';
import type { Settings } from './storage.ts';
const secondaryActions:Record<string,string>={boost:'item',drift:'brake'};
export class Controls {
  itemButton=false;
  keys=new Set<string>();pointers=new Map<number,string>();drag=0;originX=0;dragPointer=-1;dragRange=40;thumbTravel=20;enabled=false;itemPressed=false;onPause=()=>{};onReset=()=>{};
  private tapStarts=new Map<number,{action:string;time:number;x:number;y:number;type:string}>();
  private lastTap?:{action:string;time:number;type:string};
  constructor(){
    window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat){this.onPause();return;}if(!this.enabled)return;if(['Space','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(!e.repeat){if(e.code==='KeyR')this.onReset();if(e.code==='KeyE')this.itemPressed=true;}this.keys.add(e.code);});
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    window.addEventListener('resize',()=>this.clear());
    document.addEventListener('pointerdown',e=>{
      if(!this.enabled)return;
      const target=(e.target as HTMLElement).closest<HTMLElement>('[data-control]');if(!target)return;
      e.preventDefault();let action=target.dataset.control!;
      if(action==='steer'&&this.dragPointer!==-1)return;
      if(secondaryActions[action]&&!(this.itemButton&&action==='boost')){
        const shared=[...this.pointers.values()].some(value=>value===action||value===secondaryActions[action]);
        const doubleTap=!shared&&this.lastTap?.action===action&&this.lastTap.type===e.pointerType&&e.timeStamp-this.lastTap.time<=280;
        if(shared){for(const [id,tap] of this.tapStarts)if(tap.action===action)this.tapStarts.delete(id);}
        else if(!doubleTap)this.tapStarts.set(e.pointerId,{action,time:e.timeStamp,x:e.clientX,y:e.clientY,type:e.pointerType});
        this.lastTap=undefined;if(doubleTap)action=secondaryActions[action];
      }else if(action!=='steer')this.lastTap=undefined;
      target.setPointerCapture(e.pointerId);this.setAction(e.pointerId,action);
      if(action==='item')this.itemPressed=true;
      if(action==='steer'){
        this.originX=e.clientX;this.dragPointer=e.pointerId;
        // Larger tablet pads must still reach full lock within a comfortable thumb sweep.
        this.dragRange=Math.max(8,Math.min(56,target.clientWidth*.42));
        this.thumbTravel=Math.max(0,(target.clientWidth-(target.querySelector<HTMLElement>('.stick-thumb')?.offsetWidth??48))/2-3);
      }
    });
    document.addEventListener('pointermove',e=>{
      if(!this.pointers.has(e.pointerId))return;
      const tap=this.tapStarts.get(e.pointerId);
      if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>12)this.tapStarts.delete(e.pointerId);
      if(e.pointerId===this.dragPointer){
        const dx=e.clientX-this.originX;
        // Ignore small thumb movements while keeping full steering inside the visible pad.
        this.drag=Math.sign(dx)*clamp((Math.abs(dx)-4)/(this.dragRange-4),0,1);this.showSteer();
      }else if(e.pointerType!=='mouse'){
        // Sliding changes the held action but never starts a double-tap gesture.
        const action=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-control]')?.dataset.control??'';
        const current=this.pointers.get(e.pointerId);if(secondaryActions[action]===current)return;
        if(action!==current)this.tapStarts.delete(e.pointerId);
        this.setAction(e.pointerId,['left','right','throttle','drift','boost'].includes(action)?action:'');
      }
    });
    const release=(e:PointerEvent)=>{
      if(!this.pointers.has(e.pointerId))return;
      const tap=this.tapStarts.get(e.pointerId);
      if(e.type==='pointerup'&&tap&&e.timeStamp-tap.time<=180&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=12)this.lastTap={action:tap.action,time:e.timeStamp,type:tap.type};
      if(e.type!=='pointerup')this.lastTap=undefined;
      this.tapStarts.delete(e.pointerId);
      this.setAction(e.pointerId,'');this.pointers.delete(e.pointerId);
      if(e.pointerId===this.dragPointer){this.dragPointer=-1;this.drag=0;this.showSteer();}
    };
    document.addEventListener('pointerup',release);document.addEventListener('pointercancel',release);document.addEventListener('lostpointercapture',release);
  }
  setAction(pointerId:number,action:string){
    const previous=this.pointers.get(pointerId);if(previous===action)return;
    this.pointers.set(pointerId,action);
    const held=[...this.pointers.values()];
    document.querySelectorAll<HTMLElement>('[data-control]').forEach(button=>{
      const control=button.dataset.control!,secondary=this.itemButton&&control==='boost'?undefined:secondaryActions[control];
      button.classList.toggle('pressed',held.includes(control)||!!secondary&&held.includes(secondary));
      button.classList.toggle('secondary-pressed',!!secondary&&held.includes(secondary));
    });
  }
  showSteer(){
    const thumb=document.querySelector<HTMLElement>('.stick-thumb');
    if(thumb)thumb.style.transform=this.drag?`translateX(${this.drag*this.thumbTravel}px)`:'';
    document.querySelector('.steer-pad')?.setAttribute('aria-valuenow',String(Number(this.drag.toFixed(2))));
  }
  clear(){this.keys.clear();this.pointers.clear();this.tapStarts.clear();this.lastTap=undefined;this.drag=0;this.dragPointer=-1;this.itemPressed=false;this.showSteer();document.querySelectorAll('.race-ui [data-control]').forEach(el=>el.classList.remove('pressed','secondary-pressed'));}
  read(settings:Settings):Input {
    if(!this.enabled)return neutralInput();const values=[...this.pointers.values()],has=(key:string)=>values.includes(key);
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||has('left'),right=this.keys.has('KeyD')||this.keys.has('ArrowRight')||has('right');
    const brake=this.keys.has('KeyS')||this.keys.has('ArrowDown')||has('brake');
    const input={steer:clamp(Number(right)-Number(left)+this.drag,-1,1),throttle:brake?-1:settings.autoThrottle||this.keys.has('KeyW')||this.keys.has('ArrowUp')||has('throttle')?1:0,brake,drift:this.keys.has('Space')||has('drift'),boost:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||has('boost'),item:this.itemPressed};this.itemPressed=false;return input;
  }
}
