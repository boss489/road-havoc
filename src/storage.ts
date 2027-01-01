import { freshCup, validateCup, type Cup } from './rally.ts';
import { sectorRecords, type SectorRecords } from './clean-run.ts';
import { audioDefaults, audioPreferences, type AudioSettings } from './audio-mix.ts';
import { CIRCUITS, validRegion, MAGMA_RIFT, TOUR_COUNT } from './circuits.ts';
import type { Result } from './race.ts';
import { freshClub, validateClub, recordClubRace, type Club } from './club.ts';
import { CARS, PARTS, clamp, emptyUpgrades, type Mode, type Upgrades } from './data.ts';
export interface Settings extends AudioSettings { rotation:number; quality:'auto'|'low'|'medium'|'high'; controls:'buttons'|'drag'|'joystick'; buttonSize:number; controlHeight:number; itemButton:boolean; autoThrottle:boolean; shake:boolean; racers:number }
export interface RegionProgress { best:number; events:number[]; boss:boolean; layoutVersion?:number; previousBest?:number; archivedBests?:Record<number,number> }
export interface Profile { version:1; cup:Cup; sectors:SectorRecords; harbor:{intro:boolean;classic:boolean;combat:boolean;best:number}; credits:number; selected:string; owned:string[]; upgrades:Record<string,Upgrades>; paints:Record<string,string>; cosmetics:Record<string,string[]>; best:number; races:number; wins:number; kills:number; drift:number; bossWon:boolean; legacyBossAccess:boolean; selectedRegion:number; tour:RegionProgress[]; settings:Settings; club:Club }
export const defaults=():Profile=>({version:1,cup:freshCup(),sectors:{},harbor:{intro:false,classic:false,combat:false,best:0},credits:2500,selected:'viper',owned:['viper'],upgrades:{viper:emptyUpgrades()},paints:{},cosmetics:{},best:0,races:0,wins:0,kills:0,drift:0,bossWon:false,legacyBossAccess:false,selectedRegion:0,tour:CIRCUITS.map(c=>({best:0,events:[0,0,0],boss:false,...(c.layoutVersion>1?{layoutVersion:c.layoutVersion}:{})})),club:freshClub(),settings:{...audioDefaults,rotation:.8,quality:'auto',controls:'buttons',buttonSize:1,controlHeight:0,itemButton:true,autoThrottle:true,shake:true,racers:8}});
export function validateProfile(raw:unknown):Profile {
  const p=defaults();if(!raw||typeof raw!=='object')return p;
  const v=raw as Record<string,unknown>, finite=(x:unknown,lo:number,hi:number,fallback=0)=>typeof x==='number'&&Number.isFinite(x)?clamp(x,lo,hi):fallback;
  const harbor=v.harbor as Partial<Profile['harbor']>|undefined;
  p.harbor={intro:harbor?.intro===true,classic:harbor?.classic===true,combat:harbor?.combat===true,best:finite(harbor?.best,0,1e6)};
  p.credits=Math.floor(finite(v.credits,0,99999999,2500));p.owned=Array.isArray(v.owned)?[...new Set(['viper',...v.owned.filter((x):x is string=>typeof x==='string'&&CARS.some(c=>c.id===x))])]:['viper'];
  p.selected=typeof v.selected==='string'&&p.owned.includes(v.selected)?v.selected:'viper';
  const upgrades=v.upgrades as Record<string,Record<string,unknown>>|undefined;
  for(const id of p.owned){p.upgrades[id]=emptyUpgrades();for(const part of PARTS)p.upgrades[id][part]=Math.floor(finite(upgrades?.[id]?.[part],0,10));}
  for(const field of ['best','races','wins','kills','drift'] as const)p[field]=finite(v[field],0,1e9);
  p.bossWon=v.bossWon===true;p.selectedRegion=validRegion(v.selectedRegion)?v.selectedRegion:0;
  const tour=Array.isArray(v.tour)?v.tour:[];
  p.tour=p.tour.map((entry,i)=>{
    const raw=tour[i];if(!raw||typeof raw!=='object')return entry;
    const version=CIRCUITS[i].layoutVersion,best=finite(raw.best,0,1e6),changed=(raw.layoutVersion??1)!==version;
    const previousBest=changed?best||finite(raw.previousBest,0,1e6):finite(raw.previousBest,0,1e6);
    // A v2 save can already contain the v1 time. Preserve both through v3.
    const archivedBests:Record<number,number>={};
    for(let v=1;v<version;v++){
      const value=finite(raw.archivedBests?.[v],0,1e6);
      if(value)archivedBests[v]=value;
    }
    if(changed){
      if(raw.layoutVersion===2&&finite(raw.previousBest,0,1e6))archivedBests[1]=raw.previousBest;
      const previousVersion=Number.isInteger(raw.layoutVersion)&&raw.layoutVersion>0&&raw.layoutVersion<version?raw.layoutVersion:1;
      if(best)archivedBests[previousVersion]=best;
    }
    return {best:changed?0:best,...(Object.keys(archivedBests).length?{archivedBests}:{}),events:[0,1,2].map(j=>Math.floor(finite(raw.events?.[j],0,12))),boss:raw.boss===true,
      ...(version>1?{layoutVersion:version}:{}),...(previousBest?{previousBest}:{})};
  });
  if(!tour.length){p.tour[0].best=p.best;p.tour[0].boss=p.bossWon;}
  p.bossWon=p.tour[0].boss||p.bossWon;
  p.tour[0].boss=p.bossWon;
  p.legacyBossAccess=v.legacyBossAccess===true||!tour.length&&p.races>=3;

  const paints=v.paints as Record<string,unknown>|undefined, cosmetics=v.cosmetics as Record<string,unknown>|undefined;
  for(const c of CARS){if(typeof paints?.[c.id]==='string'&&/^#[0-9a-f]{6}$/i.test(paints[c.id] as string))p.paints[c.id]=paints[c.id] as string;const list=cosmetics?.[c.id];if(Array.isArray(list))p.cosmetics[c.id]=list.filter((x):x is string=>typeof x==='string'&&['glow','stripe','wing','armor','wheels','exhaust','bumper','decal'].includes(x));}
  const s=v.settings as Record<string,unknown>|undefined;if(s){Object.assign(p.settings,audioPreferences(s));p.settings.rotation=finite(s.rotation,0,1,.8);p.settings.buttonSize=finite(s.buttonSize,.75,1.3,1);p.settings.controlHeight=finite(s.controlHeight,0,100);p.settings.racers=Math.round(finite(s.racers,8,12,8));for(const key of ['autoThrottle','shake'] as const)if(typeof s[key]==='boolean')p.settings[key]=s[key];if(['auto','low','medium','high'].includes(String(s.quality)))p.settings.quality=s.quality as Settings['quality'];
    if(s.controls==='buttons'||s.controls==='drag'||s.controls==='joystick')p.settings.controls=s.controls;
  }
  p.cup=validateCup(v.cup);
  p.sectors=sectorRecords(v.sectors);
  p.club=validateClub(v.club,p.owned);
  return p;
}
let db:IDBDatabase|undefined;
const BACKUP_KEY='road-havoc-backup',RECOVERY_KEY='road-havoc-recovery';
interface LocalSave {format:'road-havoc-local';pending:boolean;revision:number;baseRevision:number|null;profile:Profile}
let primaryRevision:number|null=null,lastRevision=0,preservePendingLocal=false;
export let storageWarning='';
export let storageBackend:'indexeddb'|'local'|'unavailable'='unavailable';
export let recoveryProfile:Profile|undefined;
function readLocal(key=BACKUP_KEY):LocalSave|undefined{
  try{const raw=JSON.parse(localStorage.getItem(key)||'null');if(!raw||typeof raw!=='object')return;
    if(raw.format==='road-havoc-local'&&raw.profile?.version===1)return {format:'road-havoc-local',pending:raw.pending===true,revision:Number.isSafeInteger(raw.revision)&&raw.revision>0?raw.revision:0,baseRevision:Number.isSafeInteger(raw.baseRevision)&&raw.baseRevision>=0?raw.baseRevision:null,profile:validateProfile(raw.profile)};
    if(raw.version===1)return {format:'road-havoc-local',pending:false,revision:0,baseRevision:null,profile:validateProfile(raw)};
  }catch{}
}
function writeLocal(profile:Profile,pending:boolean,revision:number,baseRevision:number|null,key=BACKUP_KEY){localStorage.setItem(key,JSON.stringify({format:'road-havoc-local',pending,revision,baseRevision,profile} satisfies LocalSave));}
function mirror(profile:Profile,revision:number){if(preservePendingLocal||(readLocal()?.revision??0)>lastRevision)return;try{writeLocal(profile,false,revision,revision);}catch{/* Primary IDB transaction already committed. */}}
function openDatabase():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
  let settled=false;const req=indexedDB.open('road-havoc',1),timer=setTimeout(()=>fail(Error('storage timeout')),3000);
  function fail(e:unknown){if(settled)return;settled=true;clearTimeout(timer);reject(e);}
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('save'))req.result.createObjectStore('save');};
  req.onblocked=()=>fail(Error('storage blocked'));req.onerror=()=>fail(req.error);
  req.onsuccess=()=>{if(settled){req.result.close();return;}settled=true;clearTimeout(timer);resolve(req.result);};
});}
function readPrimary():Promise<{raw:unknown;revision:number}>{return new Promise((resolve,reject)=>{
  const tx=db!.transaction('save'),store=tx.objectStore('save'),p=store.get('profile'),r=store.get('profile-revision');
  tx.oncomplete=()=>resolve({raw:p.result,revision:Number.isSafeInteger(r.result)&&r.result>=0?r.result:0});tx.onabort=()=>reject(tx.error??Error('read aborted'));tx.onerror=()=>reject(tx.error??Error('read failed'));
});}
// Another tab can finish a race while this one still shows the old garage.
// Compare inside the same write transaction so stale snapshots never win.
class SaveConflict extends Error {}
function writePrimary(profile:Profile,revision:number):Promise<void>{return new Promise((resolve,reject)=>{
  if(!db){reject(Error('storage closed'));return;}
  const tx=db.transaction('save','readwrite'),store=tx.objectStore('save'),current=store.get('profile-revision');
  let conflict=false;
  current.onsuccess=()=>{
    const actual=Number.isSafeInteger(current.result)&&current.result>=0?current.result:0;
    if(actual!==primaryRevision){conflict=true;tx.abort();return;}
    try{store.put(profile,'profile');store.put(revision,'profile-revision');}
    catch{try{tx.abort();}catch{/* already aborted */}}
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(conflict?new SaveConflict():tx.error??Error('save aborted'));
  tx.onerror=()=>reject(tx.error??Error('save failed'));
});}
export async function loadProfile():Promise<Profile>{
  const local=readLocal();preservePendingLocal=false;recoveryProfile=readLocal(RECOVERY_KEY)?.profile;lastRevision=local?.revision??0;primaryRevision=local?.baseRevision??null;
  try{db=await openDatabase();db.onversionchange=()=>{db?.close();db=undefined;};
    const {raw,revision}=await readPrimary();primaryRevision=revision;lastRevision=Math.max(lastRevision,revision);
    // A pending secondary save is only newer if it descends from the current primary revision.
    // An unknown/stale base (another tab or inaccessible old data) never silently overwrites it.
    const recover=!!local&&(raw==null||local.pending&&local.baseRevision!==null&&local.baseRevision>=revision&&local.revision>revision),profile=recover?local!.profile:validateProfile(raw);
    if(recover){
      // Opening a second tab with an untouched revision-zero mirror is not a save.
      const next=local!.pending?Math.max(Date.now(),lastRevision+1):lastRevision;
      try{await writePrimary(profile,next);lastRevision=primaryRevision=next;}
      catch(error){
        if(error instanceof SaveConflict){
          const latest=await readPrimary();lastRevision=primaryRevision=latest.revision;
          storageBackend='indexeddb';return validateProfile(latest.raw);
        }
        storageBackend='local';storageWarning='보조 저장소에서 진행을 복구했습니다. 저장 데이터 백업을 권장합니다.';return profile;
      }
    }
    else if(local?.pending&&local.revision!==revision){recoveryProfile=local.profile;try{writeLocal(local.profile,true,local.revision,local.baseRevision,RECOVERY_KEY);}catch{preservePendingLocal=true;}storageWarning='별도 복구 백업을 보관했습니다. 설정에서 내보낼 수 있습니다.';}
    else storageWarning='';
    storageBackend='indexeddb';mirror(profile,primaryRevision);return profile;
  }catch{db?.close();db=undefined;const profile=local?.profile??defaults();try{if(local)writeLocal(profile,local.pending,local.revision,local.baseRevision);else{localStorage.getItem(BACKUP_KEY);}storageBackend='local';storageWarning=local?'브라우저 보조 저장소에 진행을 저장합니다. 설정에서 백업할 수 있습니다.':'기존 저장소에 연결하지 못했습니다. 현재 새 진행은 별도 복구 백업으로 보존합니다.';}catch{storageBackend='unavailable';storageWarning='브라우저 저장 공간에 접근할 수 없습니다. 진행 저장에 실패하면 재시도하세요.';}return profile;}
}
let queue=Promise.resolve();
export function saveProfile(profile:Profile):Promise<void>{
  const copy=structuredClone(profile);
  queue=queue.catch(()=>{}).then(async()=>{
    const conflict=()=>{
      storageWarning='다른 탭에 더 최근 기록이 있습니다. 새로고침한 뒤 다시 시도하세요.';
      throw new SaveConflict();
    };
    if((readLocal()?.revision??0)>lastRevision)conflict();
    const revision=Math.max(Date.now(),lastRevision+1);
    if(db)try{
      await writePrimary(copy,revision);
      lastRevision=primaryRevision=revision;storageBackend='indexeddb';storageWarning='';mirror(copy,revision);return;
    }catch(error){
      if(error instanceof SaveConflict||(readLocal()?.revision??0)>lastRevision)conflict();
      // Only a storage failure should fall back to the secondary store.
    }
    try{if(preservePendingLocal&&recoveryProfile){writeLocal(recoveryProfile,true,0,null,RECOVERY_KEY);preservePendingLocal=false;}writeLocal(copy,true,revision,primaryRevision);lastRevision=revision;storageBackend='local';storageWarning='보조 저장소에 진행을 저장했습니다. 설정에서 백업할 수 있습니다.';}
    catch(e){storageBackend='unavailable';storageWarning='저장하지 못했습니다. 저장 공간을 확인하고 다시 저장하세요.';throw e;}
  });return queue;
}
export interface Ghost { region?:number; time:number;car:string;frames:number[][] }
export async function loadGhost(region=0):Promise<Ghost|undefined>{
  if(!db)return;
  try{return await new Promise((resolve,reject)=>{const req=db!.transaction('save').objectStore('save').get(region===0?'ghost':`ghost-${region}-v${CIRCUITS[region].layoutVersion}`);req.onsuccess=()=>{const g=req.result;if(!g||!Number.isFinite(g.time)||!CARS.some(c=>c.id===g.car)||!Array.isArray(g.frames)||g.frames.length>5000||!g.frames.every((f:unknown)=>Array.isArray(f)&&f.length===4&&f.every(Number.isFinite))){resolve(undefined);return;}resolve({...g,region});};req.onerror=()=>reject(req.error);});}catch{return undefined;}
}
export async function saveGhost(ghost:Ghost){if(!db)return;const region=validRegion(ghost.region)?ghost.region:0;const previous=await loadGhost(region);if(previous&&previous.time<=ghost.time)return;await new Promise<void>((resolve,reject)=>{const tx=db!.transaction('save','readwrite');tx.objectStore('save').put({...ghost,region},region===0?'ghost':`ghost-${region}-v${CIRCUITS[region].layoutVersion}`);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}

export function regionUnlocked(profile:Profile,region:number){return validRegion(region)&&(region===0||region===MAGMA_RIFT||profile.tour[region-1].boss);}
export function bossUnlocked(profile:Profile,region:number){return region<TOUR_COUNT&&regionUnlocked(profile,region)&&(profile.tour[region].events.every(rank=>rank>0)||(region===0&&profile.legacyBossAccess));}
export function tourPoints(profile:Profile){return profile.tour.slice(0,TOUR_COUNT).reduce((sum,r)=>sum+r.events.reduce((n,rank)=>n+(rank?[25,18,15,12,10,8,6,4,2,1,1,1][rank-1]:0),0)+(r.boss?30:0),0);}
export function nextTour(profile:Profile){
  const frontier=profile.tour.slice(0,TOUR_COUNT).reduce((last,entry,index)=>!entry.boss&&regionUnlocked(profile,index)?index:last,-1);
  const complete=frontier<0,region=complete?0:frontier;
  const entry=profile.tour[region],remaining=entry.events.filter(rank=>!rank).length;
  const intro=region===0&&!complete&&!profile.races&&!profile.harbor.intro&&remaining===3&&!profile.legacyBossAccess;
  const trial=region===1&&remaining===3&&profile.owned.includes(CIRCUITS[0].boss.car);
  const mode:Mode=complete?(!profile.harbor.classic?'classic':!profile.harbor.combat?'combat':'time'):
    bossUnlocked(profile,region)?'boss':!entry.events[0]?'classic':!entry.events[1]?'combat':'time';
  return {region,mode,remaining,intro,trial,complete};
}
export function bossPrize(profile:Profile,region:number){
  if(!bossUnlocked(profile,region)||profile.tour[region].boss)return;
  const car=CARS.find(car=>car.id===CIRCUITS[region].boss.car)!;
  return {car,owned:profile.owned.includes(car.id),credits:1500+region*500};
}
export function awardRace(profile:Profile,region:number,result:Result){
  profile.credits+=result.total;profile.races++;profile.wins+=Number(result.position===1);
  profile.kills+=result.kills;profile.drift+=result.drift;
  recordRace(profile,region,result);
  recordClubRace(profile,region,result);
}
export function recordRace(profile:Profile,region:number,result:Result){
  if(!validRegion(region))return;
  const entry=profile.tour[region];
  if(!entry.best||result.bestLap<entry.best)entry.best=result.bestLap;
  if(region===0){
    profile.best=entry.best;
    if(result.goal&&(result.mode==='classic'||result.mode==='combat'))profile.harbor[result.mode]=true;
    if(result.mode==='time'&&result.sector&&(!profile.harbor.best||result.sector<profile.harbor.best))profile.harbor.best=result.sector;
  }
  if(!regionUnlocked(profile,region))return;
  const event=['classic','combat','time'].indexOf(result.mode);
  if(event>=0)entry.events[event]=entry.events[event]?Math.min(entry.events[event],result.position):result.position;
  const prize=result.mode==='boss'&&result.position===1?bossPrize(profile,region):undefined;
  if(prize){
    entry.boss=true;if(region===0)profile.bossWon=true;
    const car=prize.car.id;
    if(!prize.owned){profile.owned.push(car);profile.upgrades[car]=emptyUpgrades();}
    const parts=profile.cosmetics[car]??=[];for(const part of ['armor','bumper'])if(!parts.includes(part))parts.push(part);
    profile.credits+=prize.credits;
  }
}
