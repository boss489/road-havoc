import { REGIONS, type Item } from './data.ts';

export interface Circuit {
  name:string; description:string; ground:string; asphalt:string; verge:string; accent:string; sky:string;
  grip:number; roughness:number; width:number; sections:string[]; points:number[][];
  boss:{name:string;car:string;color:string;move:string;item:Item};
}
const layouts:number[][][]=[[],
  [[1600,4400],[1500,3300],[1500,1900],[2100,1000],[3300,900],[4500,1100],[5100,2100],[4700,2900],[3900,2900],[3700,3700],[4800,4100],[5100,4800],[4300,5200],[3300,4900],[2500,5200],[1800,5100]],
  [[1500,4300],[1300,3100],[1700,2000],[2400,1200],[3400,850],[4500,1100],[5250,1800],[5300,2800],[4900,3700],[4400,4200],[4900,4800],[4200,5250],[3300,5000],[2700,4300],[2300,4900],[1700,5000]],
  [[1500,4400],[1450,3300],[1600,2000],[2200,1100],[3300,1000],[4300,1150],[5100,1700],[5200,2700],[4600,3100],[4000,3000],[3850,3700],[4800,4200],[5050,4900],[4100,5150],[3000,4900],[2000,5100]],
  [[1700,4400],[1400,3400],[1800,2400],[1600,1400],[2600,950],[3400,1550],[4000,1100],[5000,1700],[4900,2600],[4200,3100],[4700,3800],[5100,4700],[4200,5200],[3500,4500],[2800,5100],[2100,5100]],
  [[1600,4400],[1300,3400],[1600,2100],[2200,1300],[3300,1000],[4500,1400],[5100,2200],[4600,3000],[3750,2900],[3500,3650],[4400,4200],[4800,5000],[3800,5250],[3000,4700],[2350,5100],[1800,5000]],
  [[1500,4500],[1450,3400],[1800,2500],[1500,1600],[2400,1000],[3500,1100],[4400,1000],[5200,1800],[5150,2900],[4400,3400],[3700,3200],[3600,4000],[4800,4600],[4400,5200],[3300,5000],[2200,5150]],
  [[1500,4300],[1300,3300],[1900,2500],[1800,1500],[2600,1000],[3500,1400],[4400,1050],[5150,1900],[4700,2700],[5100,3500],[4300,4000],[4650,4900],[3700,5200],[2950,4450],[2300,5000],[1650,5100]],
  [[1600,4450],[1350,3300],[1700,2000],[2400,1100],[3500,900],[4650,1300],[5250,2200],[4800,3000],[4000,3300],[4100,4000],[5100,4450],[4650,5200],[3500,5200],[2900,4500],[2350,4900],[1800,5150]],
  [[1500,4400],[1400,3200],[1700,1900],[2600,1000],[3800,950],[4900,1500],[5250,2400],[4600,2950],[3700,2700],[3250,3300],[3850,3850],[4900,4100],[5100,4900],[4150,5250],[3100,4750],[2050,5150]]
];
const themes=[
  ['#87946b','#3a4242','#b7aa8b','#ff793c','#94b5ad',1,1,290],
  ['#182236','#303747','#505371','#56e4ee','#172237',.98,.8,300],
  ['#bb9160','#806650','#d6b47b','#ffd37a','#d9bb90',.90,1.6,320],
  ['#657778','#384449','#92928a','#f3ae51','#9aaeb0',.97,1.3,290],
  ['#74836e','#4a5050','#a3977c','#f2d2a0','#a8c4c0',.94,1.5,280],
  ['#d4e2e5','#768d9b','#e8f3f3','#74d8ff','#bacddf',.78,1.15,315],
  ['#52666d','#354955','#7c8b8d','#e4be69','#8299ab',.84,1,305],
  ['#493d3c','#4a4345','#7d5a4e','#ff8450','#9a7770',.94,1.65,300],
  ['#557b89','#304c62','#a7c4c7','#8cf4e3','#9dcfda',1.04,.7,320],
  ['#64816b','#35444b','#c1c2b0','#efc567','#a5c8c1',1,1.2,320]
] as const;
const sectionNames=[
  ['SUNSET PROMENADE','COASTLINE S-BENDS','LUMEN PARK','HARBOR JUMP','CONTAINER YARD','IRON HAIRPIN','SKYLINE STRAIGHT'],
  ['NEON AVENUE','ARCADE ROW','ELECTRIC S-BENDS','SKYBRIDGE JUMP','NIGHT MARKET','VIOLET TURN','MIDNIGHT STRAIGHT'],
  ['DUST START','DUNE SWEEP','OASIS BEND','DRY RIVER JUMP','ROCK GARDEN','CANYON TURN','DESERT HIGHWAY'],
  ['DOCK GATE','CRANE ALLEY','TANK FARM','FREIGHT JUMP','CONTAINER RUN','SHIPYARD TURN','IRON STRAIGHT'],
  ['SUMMIT BASE','RIDGE CLIMB','PINE SWITCHBACK','CLIFF JUMP','STONE PASS','EAGLE TURN','VALLEY STRAIGHT'],
  ['FROST GATE','ICE SWEEP','SNOW FOREST','GLACIER JUMP','FROZEN LAKE','WHITE HAIRPIN','AURORA STRAIGHT'],
  ['RAIN AVENUE','CANAL SWEEP','WET S-BENDS','STORM JUMP','WAREHOUSE ROW','RIVER TURN','DOWNTOWN STRAIGHT'],
  ['EMBER GATE','BASALT SWEEP','ASH S-BENDS','CALDERA JUMP','LAVA EDGE','CRATER TURN','CINDER STRAIGHT'],
  ['VELOCITY GRID','ION SWEEP','SOLAR PARK','ORBIT JUMP','REACTOR ROW','VECTOR TURN','HYPER STRAIGHT'],
  ['CHAMPION GRID','GRANDSTAND SWEEP','TECHNICAL SECTOR','VICTORY JUMP','PIT COMPLEX','FINAL HAIRPIN','CHAMPIONS STRAIGHT']
];
const bosses: Circuit['boss'][]=[
  {name:'JACK IRON',car:'bulldog',color:'#292c35',move:'IRON CHARGE',item:'mine'},
  {name:'KIRA NEON',car:'drift',color:'#8e5fc9',move:'NEON PULSE',item:'emp'},
  {name:'DUNE REAPER',car:'raptor',color:'#dba065',move:'SANDSTORM',item:'oil'},
  {name:'CAPTAIN STEEL',car:'rhino',color:'#5d8490',move:'ANCHOR CHARGE',item:'ram'},
  {name:'EAGLE VALE',car:'phantom',color:'#dad6b1',move:'RIDGE STRIKE',item:'missile'},
  {name:'IVY FROST',car:'volt',color:'#9cdce8',move:'FROST SHOCK',item:'shock'},
  {name:'STORM RAVEN',car:'drift',color:'#708ab6',move:'THUNDER RUN',item:'multi'},
  {name:'ASH WARDEN',car:'rhino',color:'#b96b4b',move:'EMBER CHARGE',item:'mine'},
  {name:'ZERO VECTOR',car:'nightfall',color:'#70d6cb',move:'ION OVERDRIVE',item:'emp'},
  {name:'APEX ONE',car:'nightfall',color:'#d4b777',move:'CHAMPION SURGE',item:'multi'}
];
export const CIRCUITS:Circuit[]=REGIONS.map(([name,description],i)=>{
  const [ground,asphalt,verge,accent,sky,grip,roughness,width]=themes[i];
  return {name,description,ground,asphalt,verge,accent,sky,grip,roughness,width,sections:sectionNames[i],points:layouts[i],boss:bosses[i]};
});
export const validRegion=(value:unknown):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<CIRCUITS.length;
