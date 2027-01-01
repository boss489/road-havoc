// Inputs for both the production HUD replay and the fixed-step CI test.
export function patrolRoute(scenario:string){
 const safe=scenario==='avoid',caught=scenario==='catch',fast=scenario==='escape';
 const controls=new Map<number,number>();
 function pulse(times:number[],side:number){times.forEach((t,i)=>controls.set(t,i%2?0:side));}
 // Layout v4 starts with a bus at 1600. Yield there, take the right
 // lane for the pickup, then approach the crossing at 8900 on signal two.
 // Times are tenths of a second. Each pair presses and releases one side.
 pulse([43,53,97,98,101,102,103,105,107,110,111,113,115,117,119,120,
   122,125,126,129,131,132,154,167,177,192,194,195,197,200],1);
 pulse([54,55,63,64,68,69,73,74,84,85,138,140,141,150,170,171],-1);
 if(safe){
   pulse([202,211,218,219,220,221,222,223,226,227],1);
 }else{
   pulse([201,211,219,221],1);
   pulse([214,215],-1);
   if(caught){
     pulse([225,226,233,234],1);
     pulse([231,232,235,236,238,239,240,243,244,249,250,252,253,260,262,263,267,268,274,275],-1);
     pulse([260,261],1);
   }else if(fast){
     pulse([224,225],1);
     pulse([227,245],-1);
   }
 }
 return {
   controls,
   brake:new Map([[14,true],[43,false],...(caught?[[220,true],[231,false]] as const:[])]),
   boost:fast?[221,245]:[],
   item:fast?223:undefined,
   end:caught?284:fast?250:scenario==='reset'?231:228
 };
}
