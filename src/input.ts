import { clamp } from './data.ts';
import { neutralInput, type Input } from './physics.ts';
import type { Settings } from './storage.ts';
export class Controls {
  keys=new Set<string>();pointers=new Map<number,string>();drag=0;originX=0;dragPointer=-1;dragRange=40;thumbTravel=20;enabled=false;itemPressed=false;onPause=()=>{};onReset=()=>{};
  constructor(){
    window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat){this.onPause();return;}if(!this.enabled)return;if(['Space','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(!e.repeat){if(e.code==='KeyR')this.onReset();if(e.code==='KeyE')this.itemPressed=true;}this.keys.add(e.code);});
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    window.addEventListener('resize',()=>this.clear());
    document.addEventListener('pointerdown',e=>{
      if(!this.enabled)return;
      const target=(e.target as HTMLElement).closest<HTMLElement>('[data-control]');if(!target)return;
      e.preventDefault();const action=target.dataset.control!;
      if(action==='steer'&&this.dragPointer!==-1)return;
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
      if(e.pointerId===this.dragPointer){
        const dx=e.clientX-this.originX;
        // Ignore small thumb movements while keeping full steering inside the visible pad.
        this.drag=Math.sign(dx)*clamp((Math.abs(dx)-4)/(this.dragRange-4),0,1);this.showSteer();
      }else if(e.pointerType!=='mouse'&&this.pointers.get(e.pointerId)!=='item'){
        // A captured thumb can slide between driving buttons; items require a fresh tap.
        const action=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-control]')?.dataset.control??'';
        this.setAction(e.pointerId,['left','right','brake','throttle','drift','boost'].includes(action)?action:'');
      }
    });
    const release=(e:PointerEvent)=>{
      if(!this.pointers.has(e.pointerId))return;
      this.setAction(e.pointerId,'');this.pointers.delete(e.pointerId);
      if(e.pointerId===this.dragPointer){this.dragPointer=-1;this.drag=0;this.showSteer();}
    };
    document.addEventListener('pointerup',release);document.addEventListener('pointercancel',release);document.addEventListener('lostpointercapture',release);
  }
  setAction(pointerId:number,action:string){
    const previous=this.pointers.get(pointerId);if(previous===action)return;
    this.pointers.set(pointerId,action);
    if(previous&&!Array.from(this.pointers.values()).includes(previous))document.querySelector(`[data-control="${previous}"]`)?.classList.remove('pressed');
    if(action)document.querySelector(`[data-control="${action}"]`)?.classList.add('pressed');
  }
  showSteer(){
    const thumb=document.querySelector<HTMLElement>('.stick-thumb');
    if(thumb)thumb.style.transform=this.drag?`translateX(${this.drag*this.thumbTravel}px)`:'';
    document.querySelector('.steer-pad')?.setAttribute('aria-valuenow',String(Number(this.drag.toFixed(2))));
  }
  clear(){this.keys.clear();this.pointers.clear();this.drag=0;this.dragPointer=-1;this.itemPressed=false;this.showSteer();document.querySelectorAll('.race-ui [data-control].pressed').forEach(el=>el.classList.remove('pressed'));}
  read(settings:Settings):Input {
    if(!this.enabled)return neutralInput();const values=[...this.pointers.values()],has=(key:string)=>values.includes(key);
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||has('left'),right=this.keys.has('KeyD')||this.keys.has('ArrowRight')||has('right');
    const brake=this.keys.has('KeyS')||this.keys.has('ArrowDown')||has('brake');
    const input={steer:clamp(Number(right)-Number(left)+this.drag,-1,1),throttle:brake?-1:settings.autoThrottle||this.keys.has('KeyW')||this.keys.has('ArrowUp')||has('throttle')?1:0,brake,drift:this.keys.has('Space')||has('drift'),boost:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||has('boost'),item:this.itemPressed};this.itemPressed=false;return input;
  }
}
