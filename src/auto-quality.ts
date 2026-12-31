/** Adaptive rendering only; never changes game simulation rate, controls or traffic. */
export type QualityLevel='auto'|'low'|'medium'|'high';
export type AutoTier=0|1|2;
export class AutoQuality {
  tier:AutoTier=0;
  private elapsed=0;private frames=0;private warmup=0;private goodWindows=0;
  /** Reset timing counters when a race starts/resumes, retaining the learned budget. */
  resetWindow(){this.elapsed=0;this.frames=0;this.warmup=0;this.goodWindows=0;}
  reset(){this.tier=0;this.resetWindow();}
  sample(ms:number):boolean {
    if(!Number.isFinite(ms)||ms<=0||ms>1000){this.resetWindow();return false;}
    if(this.warmup<1000){this.warmup+=ms;return false;}
    this.elapsed+=ms;this.frames++;
    if(this.elapsed<1500)return false;
    const fps=this.frames*1000/this.elapsed;this.elapsed=0;this.frames=0;
    if(fps<36&&this.tier<2){this.tier=(this.tier+1) as AutoTier;this.goodWindows=0;this.warmup=0;return true;}
    if(fps>=55){this.goodWindows++;if(this.goodWindows>=6&&this.tier>0){this.tier=(this.tier-1) as AutoTier;this.goodWindows=0;this.warmup=0;return true;}}
    else this.goodWindows=0;
    return false;
  }
}
export function renderBudget(quality:QualityLevel,tier:AutoTier,deviceRatio:number,compactDistrict:boolean){
  const effective=quality==='auto'?(tier===2?'low':tier===1?'medium':'auto'):quality;
  const ratio=effective==='low'?.8:Math.min(Math.max(.8,deviceRatio),effective==='medium'?1.25:effective==='high'?2.5:2);
  return {effective,ratio,shadows:effective!=='low',shadowSize:effective==='low'||effective==='medium'||quality==='auto'&&compactDistrict?1024:2048};
}
