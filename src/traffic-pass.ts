// Display-only acknowledgement for a genuinely completed civilian pass.
// No points, currency, nitro, or collision changes.
export class TrafficPass {
  private pass=-Infinity;
  private approached=false;
  private close=false;
  private touched=false;
  private complete=false;
  private last?:number;
  private reset(pass:number){
    if(this.pass===pass)return;
    this.pass=pass;this.approached=this.close=this.touched=this.complete=false;this.last=undefined;
  }
  contact(pass:number){this.reset(pass);this.touched=true;}
  sample(pass:number,active:boolean,along:number,side:number,reach:number,sideReach:number,driving:boolean){
    this.reset(pass);
    const previous=this.last;this.last=along;
    if(!active||this.complete)return false;
    if(!driving||previous!==undefined&&Math.abs(along-previous)>64){
      // Reset, wrong-way, jump or abrupt geometry change is not an overtaking pass.
      this.approached=false;this.close=false;return false;
    }
    if(along>=reach&&along<reach+180)this.approached=true;
    if(this.approached&&Math.abs(along)<reach&&side>sideReach&&side<sideReach+105)this.close=true;
    if(this.approached&&previous!==undefined&&previous>=-reach-12&&along< -reach-12){
      this.complete=true;
      return this.approached&&this.close&&!this.touched;
    }
    return false;
  }
}
