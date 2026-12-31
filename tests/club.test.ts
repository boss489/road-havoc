import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTRACTS,STYLE_PACKS,appearance,availableContracts,claimContract,equipStyle,freshClub,grantMockPurchase,MockStyleBilling,ownsStyle,progress,recordClubRace,redeemStyle,regionContracts,tokens} from '../src/club.ts';
import {defaults,validateProfile,awardRace} from '../src/storage.ts';
import {CARS,emptyUpgrades,tuned,STEP} from '../src/data.ts';
import {Race,type Result} from '../src/race.ts';
const result=(o:Partial<Result>={}):Result=>({position:3,time:100,bestLap:33,speed:450,drift:150,boosts:1,kills:0,near:0,air:0,base:1500,bonus:250,total:1750,clean:false,noRespawn:true,comeback:false,mode:'classic',...o});
const contract=(id:string)=>CONTRACTS.find(c=>c.id===id)!;
test('legacy profile migration preserves ownership, currency, paint, garage and control preferences',()=>{
  const old=defaults();old.credits=35000;old.owned.push('bulldog');old.selected='bulldog';old.upgrades.bulldog={...emptyUpgrades(),engine:4};old.paints.bulldog='#ffffff';old.cosmetics.bulldog=['wing','armor'];old.races=4;old.tour[0].best=31;old.tour[1].events=[2,3,1];old.settings.controls='joystick';old.upgrades.bulldog.armor=2;
  const {club,...legacy}=old, restored=validateProfile(JSON.parse(JSON.stringify(legacy))),{club:received,...rest}=restored;
  assert.deepEqual(rest,legacy);assert.deepEqual(received,freshClub());assert.equal(progress(restored,contract('road-regular')),3);assert.equal(tokens(received),0);
});
test('normal race grants CR and tour progress; club payout must be claimed exactly once',()=>{
  const p=defaults();assert.equal(claimContract(p,'first-finish'),false);awardRace(p,0,result());
  assert.equal(p.credits,4250);assert.equal(p.races,1);assert.equal(p.tour[0].events[0],3);
  assert.deepEqual(availableContracts(p).map(c=>c.id),['first-finish','sunset-sprint','sunset-podium']);assert.equal(tokens(p.club),0);
  for(const id of ['first-finish','sunset-sprint','sunset-podium']){assert(claimContract(p,id));assert.equal(claimContract(p,id),false);}
  const restored=validateProfile(JSON.parse(JSON.stringify(p)));assert.equal(claimContract(restored,'first-finish'),false);assert.equal(tokens(restored.club),8);
  assert(redeemStyle(restored.club,'arctic'));assert.equal(tokens(restored.club),3);assert(!redeemStyle(restored.club,'arctic'));assert(!redeemStyle(restored.club,'night-neon'));assert.equal(restored.credits,4250);
});
test('region challenge goals respect matched mode and authentic best single-race telemetry',()=>{
  const p=defaults();assert.equal(regionContracts(p,0,'classic').length,2);assert.equal(regionContracts(p,0,'combat').length,0);
  recordClubRace(p,0,result({position:4}));assert.equal(progress(p,contract('sunset-podium')),0);
  recordClubRace(p,0,result({position:2}));assert.equal(progress(p,contract('sunset-podium')),1);
  recordClubRace(p,1,result({mode:'time',near:4}));assert.equal(progress(p,contract('neon-pass')),0);
  recordClubRace(p,1,result({near:2,noRespawn:false}));assert.equal(progress(p,contract('neon-pass')),1);assert.equal(progress(p,contract('neon-safe')),0);
  recordClubRace(p,1,result({near:0,noRespawn:true}));assert.equal(progress(p,contract('neon-pass')),1);assert.equal(progress(p,contract('neon-safe')),1);
  recordClubRace(p,2,result({mode:'time',drift:501}));assert.equal(progress(p,contract('dust-drift')),50);
  recordClubRace(p,2,result({mode:'time',drift:400}));assert.equal(progress(p,contract('dust-drift')),50);
  recordClubRace(p,2,result({mode:'classic',drift:5000}));assert.equal(progress(p,contract('dust-drift')),50);
  recordClubRace(p,2,result({mode:'time',drift:1000}));assert.equal(progress(p,contract('dust-drift')),100);
  recordClubRace(p,3,result({mode:'combat',boosts:9}));assert.equal(progress(p,contract('harbor-boost')),2);
  recordClubRace(p,8,result({mode:'time',clean:true,time:0}));assert.equal(progress(p,contract('clean-lap')),0);
  recordClubRace(p,8,result({mode:'time',clean:true}));assert.equal(progress(p,contract('clean-lap')),1);
  recordClubRace(p,10,result({mode:'time',bestLap:NaN}));assert.equal(progress(p,contract('magma-run')),0);
  recordClubRace(p,10,result({mode:'time'}));assert.equal(progress(p,contract('magma-run')),1);
});
test('all styles can be earned completely free and cannot spend CR or change tuned physics',()=>{
  const p=defaults(),originalCredits=p.credits,originalPhysics=tuned(CARS[0],p.upgrades.viper);
  p.races=10;for(const entry of p.tour)entry.best=30;p.tour[0].boss=true;
  for(const c of CONTRACTS){if('region' in c)recordClubRace(p,c.region,result({mode:c.mode,position:1,drift:2500,boosts:4,near:2,clean:true,noRespawn:true}));assert.equal(progress(p,c),c.target,c.id);assert(claimContract(p,c.id));}
  const total=CONTRACTS.reduce((sum,c)=>sum+c.reward,0);assert.equal(tokens(p.club),total);
  for(const pack of STYLE_PACKS){assert(redeemStyle(p.club,pack.id));assert(ownsStyle(p.club,pack.id));assert(equipStyle(p,'viper',pack.id));assert.equal(appearance(p,'viper').paint,pack.color);}
  assert.equal(tokens(p.club),total-STYLE_PACKS.reduce((sum,p)=>sum+p.cost,0));assert.equal(p.credits,originalCredits);assert.deepEqual(tuned(CARS[0],p.upgrades.viper),originalPhysics);assert.deepEqual(p.owned,['viper']);
});
test('mock billing pending, cancelled, failure and duplicate receipts do not grant extras',async()=>{
  const p=defaults(),pack=STYLE_PACKS[1];
  for(const status of ['cancel','failure','pending'] as const){assert(!grantMockPurchase(p.club,await new MockStyleBilling(status).purchase(pack.sku)));assert(!ownsStyle(p.club,pack.id));}
  assert(!equipStyle(p,'viper',pack.id));const receipt=await new MockStyleBilling('success').purchase(pack.sku);
  assert(grantMockPurchase(p.club,receipt));assert(!grantMockPurchase(p.club,receipt));assert.equal(p.club.receipts.length,1);assert.equal(tokens(p.club),0);assert(!redeemStyle(p.club,pack.id));
  const restored=validateProfile(JSON.parse(JSON.stringify(p)));assert(ownsStyle(restored.club,pack.id));assert(!grantMockPurchase(restored.club,receipt));assert.equal(restored.credits,p.credits);assert.deepEqual(restored.upgrades,p.upgrades);
});
test('style packs overlay existing appearance, can be reused across owned cars and restore unchanged base',async()=>{
  const p=defaults();p.owned.push('bulldog');p.upgrades.bulldog=emptyUpgrades();p.paints.viper='#aabbcc';p.cosmetics.viper=['armor','wing','decal'];
  const pack=STYLE_PACKS[1];assert(grantMockPurchase(p.club,await new MockStyleBilling('success').purchase(pack.sku)));
  assert(!equipStyle(p,'rhino',pack.id));assert(equipStyle(p,'viper',pack.id));assert(equipStyle(p,'bulldog',pack.id));assert.deepEqual(appearance(p,'viper').cosmetics,['armor','wing','decal','glow']);assert.equal(appearance(p,'viper').paint,pack.color);
  assert.deepEqual(p.cosmetics.viper,['armor','wing','decal']);assert.equal(p.paints.viper,'#aabbcc');
  const restored=validateProfile(JSON.parse(JSON.stringify(p)));assert.equal(appearance(restored,'viper').paint,pack.color);assert(equipStyle(restored,'viper',null));assert.equal(appearance(restored,'viper').paint,'#aabbcc');assert.deepEqual(appearance(restored,'viper').cosmetics,['armor','wing','decal']);assert.equal(appearance(restored,'bulldog').paint,pack.color);
});
test('invalid and duplicate saved club records normalize without changing other save data',()=>{
  const p=validateProfile({credits:777,club:{progress:{'dust-drift':987,'neon-pass':-100,'harbor-boost':NaN},claimed:['first-finish','first-finish','unknown'],earnedStyles:['arctic','arctic','unknown'],receipts:[{sku:STYLE_PACKS[1].sku,transactionId:'bad'},{sku:STYLE_PACKS[2].sku,transactionId:'mock:'+STYLE_PACKS[2].sku},{sku:STYLE_PACKS[2].sku,transactionId:'mock:'+STYLE_PACKS[2].sku}],equipped:{viper:'night-neon',bulldog:'arctic',unknown:'desert'}}});
  assert.equal(progress(p,contract('dust-drift')),100);assert.equal(progress(p,contract('neon-pass')),0);assert.equal(progress(p,contract('harbor-boost')),0);assert.deepEqual(p.club.claimed,['first-finish']);assert.deepEqual(p.club.earnedStyles,['arctic']);assert.equal(p.club.receipts.length,1);assert.deepEqual(p.club.equipped,{});assert.equal(p.credits,777);assert.equal(tokens(p.club),0);
});
test('normal fully simulated 3-lap race persists result and newly eligible club goals',()=>{
  const p=defaults(),race=new Race('viper',p.upgrades.viper,'classic',35,8,0);race.playerAutopilot=true;
  while(race.time<360&&!race.result){race.update(STEP);race.events.length=0;}
  assert.ok(race.result);assert.equal(race.player.laps.length,3);
  const r=race.result!;awardRace(p,0,r);assert.equal(p.races,1);assert.equal(p.credits,2500+r.total);assert.equal(p.tour[0].best,r.bestLap);
  assert(availableContracts(p).some(c=>c.id==='sunset-sprint'));assert(availableContracts(p).some(c=>c.id==='first-finish'));
  assert(claimContract(p,'sunset-sprint'));assert(claimContract(p,'first-finish'));assert.equal(tokens(p.club),5);assert(redeemStyle(p.club,'arctic'));
});
