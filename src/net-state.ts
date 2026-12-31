import { CARS, ITEMS, emptyUpgrades, type Item } from './data.ts';
import { Race, type Racer, type RaceEvent, type Projectile, type Hazard } from './race.ts';
import { validRegion,MAGMA_RIFT } from './circuits.ts';
import { createBody, type Body, type Input } from './physics.ts';

// v9 adds six regions of lane traffic reconstructed from authoritative host time.
export const NET_VERSION=11;
export interface Member {peer:string;car:string;ready:boolean}
export const bodyKeys=['x','y','vx','vy','heading','angularVelocity','forwardSpeed','lateralSpeed','acceleration','steeringAngle','driftAngle','reverseTime','traction','nitro','hp','maxHp','driftCharge','driftDistance','driftDirection','driftTime','boostTime','miniBoost','gripRecovery','wallCooldown','z','vz','jumpCooldown','oilTime','empTime','shieldTime','armorTime','ramTime','invincible','disrupted','groundHeight','suspension','suspensionVelocity','roadSlope'] as const satisfies readonly (keyof Body)[];
const racerKeys=['s','previousS','progress','gate','lap','lastLap','finished','itemCooldown','destroyed','kills','respawns','hits','nearMisses','boosts','topSpeed','airTime'] as const satisfies readonly (keyof Racer)[];
const projectileKeys=['id','x','y','px','py','heading','speed','owner','target','life','damage'] as const;
const hazardKeys=['id','x','y','owner','life','arm','radius'] as const;
type CarState={b:number[];r:number[];item:Item|null;laps:number[];drifting:boolean;boosting:boolean;nitroExhausted?:boolean};
export interface Snapshot {type:'state';region:number;rockSeed?:number;match:number;tick:number;time:number;countdown:number;over:boolean;humans:number[];cars:CarState[];projectiles:(number|string)[][];hazards:(number|string)[][];pickups:number[];events:RaceEvent[]}
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e8;
const numbers=(v:unknown,n:number):v is number[]=>Array.isArray(v)&&v.length===n&&v.every(finite);
export function validMembers(v:unknown):v is Member[]{return Array.isArray(v)&&v.length>=1&&v.length<=4&&v.every(m=>m&&typeof m.peer==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(m.peer)&&CARS.some(c=>c.id===m.car)&&typeof m.ready==='boolean')&&new Set(v.map(m=>m.peer)).size===v.length;}
export function validInput(v:unknown):v is Input {
  if(!v||typeof v!=='object')return false;const i=v as Input;
  return finite(i.steer)&&Math.abs(i.steer)<=1&&finite(i.throttle)&&i.throttle>=-1&&i.throttle<=1&&['brake','drift','boost','item'].every(k=>typeof i[k as keyof Input]==='boolean');
}
export function networkRace(members:Member[],localPeer:string,seed:number,region=0){
  const race=new Race('viper',emptyUpgrades(),'classic',seed,8,region,true);race.localId=members.findIndex(m=>m.peer===localPeer);if(race.localId<0)throw Error('방 참가 정보를 확인하지 못했습니다.');
  race.humanIds=new Set(members.map((_,i)=>i));race.paused=true;
  members.forEach((m,i)=>{const r=race.racers[i],b=r.body;r.body=createBody(CARS.find(c=>c.id===m.car)!,emptyUpgrades(),b.x,b.y,b.heading);r.body.groundHeight=b.groundHeight;r.name=`DRIVER ${i+1}`;});
  return race;
}
const round=(v:number)=>Math.round(v*1000)/1000;
export function snapshot(race:Race,match:number,events:RaceEvent[]):Snapshot {
  return {type:'state',region:race.track.region,rockSeed:race.rockfall?.seed,match,tick:race.tick,time:race.time,countdown:race.countdown,over:race.matchOver,humans:[...race.humanIds],
    cars:race.racers.map(r=>({b:bodyKeys.map(k=>round(r.body[k])),r:racerKeys.map(k=>round(r[k])),item:r.item,laps:r.laps.slice(0,3),drifting:r.body.drifting,boosting:r.body.boosting,nitroExhausted:r.body.nitroExhausted})),
    projectiles:race.projectiles.slice(0,100).map(p=>[...projectileKeys.map(k=>round(p[k])),p.type]),hazards:race.hazards.slice(0,100).map(h=>[...hazardKeys.map(k=>round(h[k])),h.type]),pickups:race.pickups.map(p=>p.cooldown),events:events.slice(-96)};
}
export function validSnapshot(v:unknown):v is Snapshot {
  if(!v||typeof v!=='object')return false;const s=v as Snapshot;
  if(s.type!=='state'||!validRegion(s.region)||!Number.isSafeInteger(s.match)||!Number.isSafeInteger(s.tick)||s.tick<0||!finite(s.time)||s.time<0||!finite(s.countdown)||typeof s.over!=='boolean'||!Array.isArray(s.cars)||s.cars.length!==8)return false;
  if(s.region===MAGMA_RIFT?typeof s.rockSeed!=='number'||s.rockSeed!==(s.rockSeed>>>0):s.rockSeed!==undefined)return false;
  if(!Array.isArray(s.humans)||s.humans.length<1||s.humans.length>4||new Set(s.humans).size!==s.humans.length||!s.humans.every(n=>Number.isInteger(n)&&n>=0&&n<4))return false;
  if(!s.cars.every(c=>c&&numbers(c.b,bodyKeys.length)&&numbers(c.r,racerKeys.length)&&(c.item===null||ITEMS.includes(c.item))&&Array.isArray(c.laps)&&c.laps.length<=3&&c.laps.every(n=>finite(n)&&n>=0)&&typeof c.drifting==='boolean'&&typeof c.boosting==='boolean'&&(c.nitroExhausted===undefined||typeof c.nitroExhausted==='boolean')))return false;
  const entities=(v:unknown,keys:readonly string[],types:string[])=>Array.isArray(v)&&v.length<=100&&v.every(a=>Array.isArray(a)&&a.length===keys.length+1&&a.slice(0,-1).every(finite)&&types.includes(a.at(-1)));
  if(!entities(s.projectiles,projectileKeys,['bullet','missile'])||!entities(s.hazards,hazardKeys,['mine','oil','crate','airstrike'])||!numbers(s.pickups,15))return false;
  if(!s.projectiles.every(p=>Number.isInteger(p[7])&&Number(p[7])>=0&&Number(p[7])<8&&Number.isInteger(p[8])&&Number(p[8])>=-1&&Number(p[8])<8)||!s.hazards.every(h=>Number.isInteger(h[3])&&Number(h[3])>=-1&&Number(h[3])<8))return false;
  return Array.isArray(s.events)&&s.events.length<=96&&s.events.every(e=>e&&(e.type!=='rock'||s.region===MAGMA_RIFT)&&['rock','collision','explosion','shot','boost','drift','jump','pickup','finish','lap','warning','emp','near','item'].includes(e.type)&&finite(e.x)&&finite(e.y)&&finite(e.value)&&Number.isInteger(e.racer)&&e.racer>=0&&e.racer<8&&(e.other===undefined||e.type==='collision'&&Number.isInteger(e.other)&&e.other>=0&&e.other<8&&e.other!==e.racer)&&(e.text===undefined||typeof e.text==='string'&&e.text.length<=80)&&(e.item===undefined||ITEMS.includes(e.item))&&(e.impactKind===undefined||e.type==='collision'&&e.impactKind==='traffic'&&finite(e.normalX)&&finite(e.normalY)&&Math.abs(e.normalX)<=1.01&&Math.abs(e.normalY)<=1.01&&typeof e.impactHeavy==='boolean'));
}
export function applySnapshot(race:Race,s:Snapshot){
  if(s.region!==race.track.region||s.rockSeed!==race.rockfall?.seed)return;
  race.tick=s.tick;race.time=s.time;race.rockfall?.sync(s.time);race.traffic?.sync(s.time);race.countdown=s.countdown;race.matchOver=s.over;race.humanIds=new Set(s.humans);
  s.cars.forEach((c,i)=>{const r=race.racers[i],b=r.body;bodyKeys.forEach((k,j)=>b[k]=c.b[j]);b.px=b.x;b.py=b.y;b.previousHeading=b.heading;b.drifting=c.drifting;b.boosting=c.boosting;b.nitroExhausted=c.nitroExhausted??false;racerKeys.forEach((k,j)=>r[k]=c.r[j]);r.item=c.item;r.laps=c.laps;});
  race.projectiles=s.projectiles.map(a=>Object.fromEntries([...projectileKeys.map((k,i)=>[k,a[i]]),['type',a.at(-1)]]) as unknown as Projectile);
  race.hazards=s.hazards.map(a=>Object.fromEntries([...hazardKeys.map((k,i)=>[k,a[i]]),['type',a.at(-1)]]) as unknown as Hazard);
  s.pickups.forEach((v,i)=>race.pickups[i].cooldown=v);race.events.push(...s.events);
  if(race.matchOver||race.player.finished)race.finish();
}
