import { clamp } from './data.ts';
import { neutralInput, type Input } from './physics.ts';
import type { Settings } from './storage.ts';
export class Controls {
  keys=new Set<string>();pointers=new Map<number,string>();drag=0;originX=0;dragPointer=-1;enabled=false;itemPressed=false;onPause=()=>{};onReset=()=>{};
  constructor(){
    window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat){this.onPause();return;}if(!this.enabled)return;if(['Space','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(!e.repeat){if(e.code==='KeyR')this.onReset();if(e.code==='KeyE')this.itemPressed=true;}this.keys.add(e.code);});
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    document.addEventListener('pointerdown',e=>{if(!this.enabled)return;const target=(e.target as HTMLElement).closest<HTMLElement>('[data-control]');if(!target)return;e.preventDefault();const action=target.dataset.control!;target.setPointerCapture(e.pointerId);this.pointers.set(e.pointerId,action);target.classList.add('pressed');if(action==='item')this.itemPressed=true;if(action==='steer'){this.originX=e.clientX;this.dragPointer=e.pointerId;}});
    document.addEventListener('pointermove',e=>{if(e.pointerId===this.dragPointer){this.drag=clamp((e.clientX-this.originX)/65,-1,1);const thumb=document.querySelector<HTMLElement>('.stick-thumb');if(thumb)thumb.style.transform=`translateX(${this.drag*35}px)`;document.querySelector('.steer-pad')?.setAttribute('aria-valuenow',this.drag.toFixed(2));}});
    const release=(e:PointerEvent)=>{const target=(e.target as HTMLElement).closest<HTMLElement>('[data-control]');target?.classList.remove('pressed');this.pointers.delete(e.pointerId);if(e.pointerId===this.dragPointer){this.dragPointer=-1;this.drag=0;const thumb=document.querySelector<HTMLElement>('.stick-thumb');if(thumb)thumb.style.transform='';document.querySelector('.steer-pad')?.setAttribute('aria-valuenow','0');}};
    document.addEventListener('pointerup',release);document.addEventListener('pointercancel',release);document.addEventListener('lostpointercapture',release);
  }
  clear(){this.keys.clear();this.pointers.clear();this.drag=0;this.dragPointer=-1;this.itemPressed=false;document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));}
  read(settings:Settings):Input {
    if(!this.enabled)return neutralInput();const values=[...this.pointers.values()],has=(key:string)=>values.includes(key);
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||has('left'),right=this.keys.has('KeyD')||this.keys.has('ArrowRight')||has('right');
    const input={steer:clamp(Number(right)-Number(left)+this.drag,-1,1),throttle:settings.autoThrottle||this.keys.has('KeyW')||this.keys.has('ArrowUp')||has('throttle')?1:0,brake:this.keys.has('KeyS')||this.keys.has('ArrowDown')||has('brake'),drift:this.keys.has('Space')||has('drift'),boost:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||has('boost'),item:this.itemPressed};this.itemPressed=false;return input;
  }
}
