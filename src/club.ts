// Permanent challenges and cosmetic entitlements. Production app billing must
// verify real store receipts server-side; this web prototype is mock-only.
import {CARS,type Mode} from './data.ts';
import type {Result} from './race.ts';
import type {Profile} from './storage.ts';
export const CONTRACTS=[
  {id:'first-finish',name:'첫 완주',description:'싱글 경기 1회 완주',target:1,reward:3,metric:'races'},
  {id:'road-regular',name:'다시 출발',description:'싱글 경기 3회 완주',target:3,reward:3,metric:'races'},
  {id:'road-veteran',name:'로드 베테랑',description:'싱글 경기 10회 완주',target:10,reward:4,metric:'races'},
  {id:'tour-explorer',name:'새로운 길',description:'서로 다른 4개 코스에서 기록 남기기',target:4,reward:4,metric:'circuits'},
  {id:'tour-master',name:'월드 익스플로러',description:'서로 다른 8개 코스에서 기록 남기기',target:8,reward:5,metric:'circuits'},
  {id:'first-boss',name:'챔피언 도전자',description:'정규 투어 보스 1회 격파',target:1,reward:4,metric:'bosses'},
  {id:'sunset-sprint',name:'해안선 스타트',description:'SUNSET BAY 일반 경기 1회 완주',target:1,reward:2,region:0,mode:'classic',metric:'finish'},
  {id:'sunset-podium',name:'포디움 피니시',description:'SUNSET BAY 일반 경기 3위 이내 입상',target:1,reward:3,region:0,mode:'classic',metric:'podium'},
  {id:'neon-pass',name:'사이로 질주',description:'NEON DISTRICT 일반 경기에서 근접 추월 1회 후 완주',target:1,reward:3,region:1,mode:'classic',metric:'near'},
  {id:'neon-safe',name:'야간 순항',description:'NEON DISTRICT 일반 경기에서 리스폰 없이 완주',target:1,reward:3,region:1,mode:'classic',metric:'noRespawn'},
  {id:'dust-drift',name:'먼지의 궤적',description:'DUST RUN 타임 어택에서 한 경기 100m 드리프트',target:100,reward:3,region:2,mode:'time',metric:'drift'},
  {id:'harbor-boost',name:'항구 터보',description:'IRON HARBOR 전투 경기에서 니트로 2회 이상 사용 후 완주',target:2,reward:3,region:3,mode:'combat',metric:'boosts'},
  {id:'rain-safe',name:'빗길 마스터',description:'RAIN CITY 일반 경기에서 리스폰 없이 완주',target:1,reward:3,region:6,mode:'classic',metric:'noRespawn'},
  {id:'clean-lap',name:'정교한 주행',description:'VELOCITY 타임 어택에서 CLEAN RACE 배지 달성',target:1,reward:4,region:8,mode:'time',metric:'clean'},
  {id:'magma-run',name:'용암의 시험',description:'MAGMA RIFT 타임 어택 1회 완주',target:1,reward:3,region:10,mode:'time',metric:'finish'}
] as const;
type Contract=typeof CONTRACTS[number];
export type ContractId=Contract['id'];
export const STYLE_PACKS=[
  {id:'arctic',sku:'road_havoc.style.arctic.v1',name:'ARCTIC CIRCUIT',label:'아틱 서킷',color:'#b5f2ff',accent:'#dceeff',parts:['stripe','wheels'],cost:5,description:'아이스 블루 도색 · 레이싱 스트라이프 · 컬러 휠'},
  {id:'night-neon',sku:'road_havoc.style.night_neon.v1',name:'NIGHT SIGNAL',label:'나이트 시그널',color:'#d1a2ff',accent:'#70ffe0',parts:['glow','decal'],cost:6,description:'바이올렛 도색 · 언더글로우 · 후드 데칼'},
  {id:'desert',sku:'road_havoc.style.desert.v1',name:'DUNE RUNNER',label:'듄 러너',color:'#ffcf7b',accent:'#f9eca6',parts:['stripe','exhaust'],cost:7,description:'샌드 골드 도색 · 스트라이프 · 배기구'},
  {id:'crimson',sku:'road_havoc.style.crimson.v1',name:'CRIMSON APEX',label:'크림슨 에이펙스',color:'#ff9296',accent:'#fff1ce',parts:['wing','decal','wheels'],cost:8,description:'선셋 레드 도색 · 윙 · 데칼 · 컬러 휠'}
] as const;
export type StylePack=typeof STYLE_PACKS[number];
export type StyleId=StylePack['id'];
export type StyleSku=StylePack['sku'];
export type Receipt={sku:StyleSku;transactionId:string};
export interface Club {
  progress:Partial<Record<ContractId,number>>;
  claimed:ContractId[];
  earnedStyles:StyleId[];
  receipts:Receipt[];
  equipped:Record<string,StyleId>;
}
const contracts=new Map<string,Contract>(CONTRACTS.map(v=>[v.id,v])),packs=new Map<string,StylePack>(STYLE_PACKS.map(v=>[v.id,v])),skus=new Map<string,StylePack>(STYLE_PACKS.map(v=>[v.sku,v]));
export const contractById=(id:string)=>contracts.get(id);
export const styleById=(id:string)=>packs.get(id);
export const freshClub=():Club=>({progress:{},claimed:[],earnedStyles:[],receipts:[],equipped:{}});
function object(v:unknown):Record<string,unknown>{return v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};}
function validReceipt(raw:unknown):Receipt|undefined{
  const r=object(raw),pack=typeof r.sku==='string'?skus.get(r.sku):undefined;
  if(!pack||r.transactionId!=='mock:'+pack.sku)return;
  return {sku:pack.sku,transactionId:r.transactionId as string};
}
export function ownsStyle(club:Club,id:StyleId){
  const pack=packs.get(id);
  return !!pack&&(club.earnedStyles.includes(id)||club.receipts.some(r=>r.sku===pack.sku));
}
export function validateClub(raw:unknown,owned:string[]):Club{
  const v=object(raw),p=freshClub(),progress=object(v.progress);
  for(const c of CONTRACTS){
    if('region' in c&&typeof progress[c.id]==='number'&&Number.isFinite(progress[c.id]))
      p.progress[c.id]=Math.max(0,Math.min(c.target,Math.floor(progress[c.id] as number)));
    if(Array.isArray(v.claimed)&&v.claimed.includes(c.id))p.claimed.push(c.id);
  }
  for(const pack of STYLE_PACKS){
    if(Array.isArray(v.earnedStyles)&&v.earnedStyles.includes(pack.id))p.earnedStyles.push(pack.id);
    const receipt=Array.isArray(v.receipts)?v.receipts.map(validReceipt).find(r=>r?.sku===pack.sku):undefined;
    if(receipt)p.receipts.push(receipt);
  }
  const equipped=object(v.equipped);
  for(const car of CARS){
    const id=equipped[car.id],pack=typeof id==='string'?packs.get(id):undefined;
    if(pack&&owned.includes(car.id)&&ownsStyle(p,pack.id))p.equipped[car.id]=pack.id;
  }
  return p;
}
export function tokens(club:Club){
  const earned=CONTRACTS.reduce((sum,c)=>sum+(club.claimed.includes(c.id)?c.reward:0),0);
  const spent=STYLE_PACKS.reduce((sum,p)=>sum+(club.earnedStyles.includes(p.id)?p.cost:0),0);
  return Math.max(0,earned-spent);
}
export function progress(profile:Profile,c:Contract){
  if('region' in c)return profile.club.progress[c.id]??0;
  let n:number;
  switch(c.metric){
    case 'races':n=profile.races;break;
    case 'circuits':n=profile.tour.filter(t=>t.best>0).length;break;
    case 'bosses':n=profile.tour.filter(t=>t.boss).length;break;
  }
  return Math.max(0,Math.min(c.target,Math.floor(n)));
}
export function availableContracts(profile:Profile){
  return CONTRACTS.filter(c=>!profile.club.claimed.includes(c.id)&&progress(profile,c)>=c.target);
}
export function regionContracts(profile:Profile,region:number,mode:Mode){
  return CONTRACTS.filter(c=>'region' in c&&c.region===region&&c.mode===mode&&!profile.club.claimed.includes(c.id)&&progress(profile,c)<c.target);
}
export function recordClubRace(profile:Profile,region:number,r:Result){
  if(!(r.time>0&&r.bestLap>0&&Number.isFinite(r.time)&&Number.isFinite(r.bestLap)))return;
  for(const c of CONTRACTS){
    if(!('region' in c)||c.region!==region||c.mode!==r.mode)continue;
    let n:number;
    switch(c.metric){
      case 'finish':n=1;break;
      case 'noRespawn':n=Number(r.noRespawn===true);break;
      case 'drift':n=Math.floor(r.drift/10);break;
      case 'boosts':n=r.boosts;break;
      case 'podium':n=Number(r.position>=1&&r.position<=3);break;
      case 'clean':n=Number(r.clean===true);break;
      case 'near':n=r.near;break;
    }
    if(Number.isFinite(n)&&n>0)profile.club.progress[c.id]=Math.min(c.target,Math.max(profile.club.progress[c.id]??0,Math.floor(n)));
  }
}
export function claimContract(profile:Profile,id:string){
  const c=contracts.get(id);
  if(!c||profile.club.claimed.includes(c.id)||progress(profile,c)<c.target)return false;
  profile.club.claimed.push(c.id);return true;
}
export function redeemStyle(club:Club,id:string){
  const p=packs.get(id);
  if(!p||ownsStyle(club,p.id)||tokens(club)<p.cost)return false;
  club.earnedStyles.push(p.id);return true;
}
export function equipStyle(profile:Profile,car:string,id:string|null){
  if(!profile.owned.includes(car))return false;
  if(id===null){delete profile.club.equipped[car];return true;}
  const pack=packs.get(id);
  if(!pack||!ownsStyle(profile.club,pack.id))return false;
  profile.club.equipped[car]=pack.id;return true;
}
export function appearance(profile:Profile,car:string){
  const id=profile.club.equipped[car],pack=id&&ownsStyle(profile.club,id)?packs.get(id):undefined;
  return {pack,paint:pack?.color??profile.paints[car],cosmetics:[...new Set([...(profile.cosmetics[car]??[]),...(pack?.parts??[])])]};
}
export type Purchase={status:'success';receipt:Receipt}|{status:'cancel'|'failure'|'pending'};
export interface StyleBillingProvider{purchase(sku:StyleSku):Promise<Purchase>}
export class MockStyleBilling implements StyleBillingProvider{
  private outcome:Purchase['status'];
  constructor(outcome:Purchase['status']){this.outcome=outcome;}
  async purchase(sku:StyleSku):Promise<Purchase>{
    if(!skus.has(sku))return {status:'failure'};
    return this.outcome==='success'?{status:'success',receipt:{sku,transactionId:'mock:'+sku}}:{status:this.outcome};
  }
}
export function grantMockPurchase(club:Club,purchase:Purchase){
  if(purchase.status!=='success')return false;
  const receipt=validReceipt(purchase.receipt),pack=receipt?skus.get(receipt.sku):undefined;
  if(!receipt||!pack||ownsStyle(club,pack.id))return false;
  club.receipts.push(receipt);return true;
}
