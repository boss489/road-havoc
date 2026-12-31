import {surfaces,surfaceList} from './terrain.ts';
import { REGIONS, type Item } from './data.ts';

export interface Circuit {
  name:string; description:string; ground:string; asphalt:string; verge:string; accent:string; sky:string;
  grip:number; roughness:number; width:number; sections:string[]; points:number[][];
  difficulty:number; character:string; tip:string; shortcut:[number,number]; narrowing:[number,number,number]; layoutVersion:number; widthProfile?:ReadonlyArray<readonly [number,number]>;
  boss:{name:string;car:string;color:string;move:string;item:Item};
}
export const MAGMA_RIFT=10;
export const TOUR_COUNT=10;
const layouts:number[][][]=[[],
  // Downtown viaduct, dunes, docks, switchbacks, ice lobes, street hooks, caldera, speedway, finale.
  [[1700,4050],[1700,3100],[1700,1900],[2100,1350],[2650,1450],[3050,2020],[3580,2030],[3900,1400],[4460,1000],[5100,1260],[5250,1960],[5250,2780],[4760,3110],[4080,3150],[3700,3500],[4060,3920],[4860,3960],[5120,4450],[4690,4970],[3670,4640],[2800,5020],[1804,4890]],
  [[1740,4070],[1740,3100],[1740,2000],[2180,1260],[3000,1330],[3670,1900],[4530,1810],[4920,2410],[5020,3410],[4770,4160],[4010,4660],[3120,4260],[2240,4790],[1800,4480]],
  [[1600,4440],[1600,3380],[1600,2440],[2110,2000],[1830,1230],[2440,1000],[3130,1390],[3160,2290],[3680,2690],[4550,2200],[5170,2750],[5170,3810],[4470,4500],[3550,4270],[2780,4900],[1728,4900]],
  [[1550,4500],[1550,3000],[1550,1600],[2270,940],[3210,930],[3890,1380],[3560,1940],[2370,2250],[2400,2890],[3450,3160],[4200,2760],[4380,1600],[5080,1600],[5180,2710],[5170,4010],[4500,4700],[3300,5100],[1712,5100]],
  [[2250,4800],[3300,4800],[4330,4750],[4980,4050],[4800,3300],[3910,3020],[3550,2260],[4250,1650],[5000,1310],[4580,760],[3450,850],[2550,1500],[1800,1800],[1300,2850],[1630,3650],[1150,4300],[1400,5000]],
  [[1450,4610],[1450,3460],[1450,2130],[2140,1450],[3120,1450],[3530,930],[4600,930],[5220,1500],[5220,2430],[4380,2780],[3500,2780],[3330,3590],[4070,4140],[5030,4140],[4770,5010],[3550,5200],[2630,4940],[2050,5260],[1450,5110]],
  [[1620,4510],[1620,3330],[2070,2480],[2880,2480],[3050,1660],[2580,890],[3240,780],[4380,980],[5150,1740],[4950,2480],[4120,2730],[3650,3500],[4140,4020],[4950,4380],[4720,5000],[3830,5270],[2990,4710],[2240,5100],[1620,5070]],
  [[1650,4400],[1650,3000],[1650,1600],[2320,960],[3690,960],[4800,1200],[5250,2000],[5250,3300],[4810,3760],[3900,3350],[3350,3960],[4200,4650],[3900,5150],[2700,5150],[1900,5000]],
  [[1430,3950],[1440,2970],[1830,2420],[2550,2320],[2890,1750],[2520,1150],[3080,730],[4170,850],[4880,1440],[5310,2300],[4900,3050],[3990,3130],[3490,3630],[3860,4060],[4900,4120],[5220,4870],[4530,5330],[3820,5040],[3000,4400],[2330,4610],[1930,5210],[1410,4890]],
  [[1550,4210],[1550,3160],[1550,2010],[1630,1300],[2340,920],[3050,1070],[3670,1750],[4490,1490],[5160,1800],[5250,2630],[4700,3050],[3720,2800],[3060,3160],[3380,3770],[4420,3910],[4940,4430],[4490,5050],[3630,5090],[2780,4470],[2050,4920],[1550,4790]]
];
const routes:{difficulty:number;character:string;tip:string;shortcut:[number,number];narrowing:[number,number,number]}[]=[
  {difficulty:2,character:'해안 복합 코스',tip:'긴 직선에서 가속하고 항구의 좁은 코너 전에 감속하세요.',shortcut:[10,12],narrowing:[.38,.47,50]},
  {difficulty:2,character:'야시장 사거리와 고가 시케인',tip:'고가도로의 좌우 굴곡을 지나면 젖은 내리막입니다. 헤어핀에 들어가기 전에 감속하세요.',shortcut:[16,18],narrowing:[.54,.71,32]},
  {difficulty:1,character:'사막 마을과 과수원 고개',tip:'마을 교차로를 지나 모래 능선과 과수원 사이를 달립니다. 모래로 진입하기 전에 속도를 줄이세요.',shortcut:[8,10],narrowing:[0,0,0]},
  {difficulty:2,character:'부두 하역장과 운하 다리',tip:'컨테이너 사이의 좌우 굴곡은 짧게 꺾고, 얕은 물길은 바퀴를 곧게 맞춰 건너세요.',shortcut:[10.5,12.5],narrowing:[.30,.43,25]},
  {difficulty:3,character:'침엽수 협곡과 절벽 교량',tip:'첫 고개를 넘은 뒤 자갈길에서 감속하세요. 두 번째 내리막 끝에서 점프 지름길로 진입할 수 있습니다.',shortcut:[14,16],narrowing:[.28,.57,25]},
  {difficulty:3,character:'설산 마을과 케이블카 고갯길',tip:'마을의 제설도로를 지나 호숫가 얼음과 굽이진 산길을 달립니다. 눈길 셔틀을 추월하기 전 시야를 확인하세요.',shortcut:[14,16],narrowing:[0,0,0]},
  {difficulty:4,character:'운하 시장과 실제 도심 블록',tip:'시장 골목의 연속 코너와 수변 하역도로를 통과하세요. 젖은 도로와 사거리 차량, 횡단보도에 주의하세요.',shortcut:[12,14],narrowing:[0,0,0]},
  {difficulty:4,character:'현무암 채석장과 광산 작업로',tip:'채석장의 자갈길과 계단식 운반도로를 오르내립니다. 광산 작업차와 비포장 구간에서 감속하세요.',shortcut:[12,14],narrowing:[0,0,0]},
  {difficulty:4,character:'초고속 직선과 시케인',tip:'고가 직선에서 니트로를 쓰고 젖은 내리막 전에 감속하세요. 마지막 좌우 시케인에 주의하세요.',shortcut:[5,7],narrowing:[.62,.83,30]},
  {difficulty:5,character:'챔피언 연속 S자',tip:'연속 자갈과 빗길, 흙길을 차례로 지납니다. 결승선 앞 젖은 S자에서 제동 거리를 확보하세요.',shortcut:[8.5,10.4],narrowing:[.18,.37,50]},
  {difficulty:4,character:'용암 다리와 화산암 낙하',tip:'원은 낙하 범위입니다. 시간이 0이 되기 전에 차량 중심을 원 밖으로 옮기세요.',shortcut:[8,10],narrowing:[.48,.58,30]}
];
export const DIFFICULTY_LABELS=['','초급','중급','중상급','상급','최상급'];
const themes=[
  ['#87946b','#3a4242','#b7aa8b','#ff793c','#94b5ad',1,290],
  ['#182236','#303747','#505371','#56e4ee','#172237',.8,294],
  ['#bb9160','#625551','#d6b47b','#ffd37a','#d9bb90',1.6,360],
  ['#657778','#384449','#92928a','#f3ae51','#9aaeb0',1.3,300],
  ['#74836e','#4a5050','#a3977c','#f2d2a0','#a8c4c0',1.5,270],
  ['#d7e6eb','#647880','#b7c4c9','#d7a05d','#b7cbd6',1.05,330],
  ['#64757a','#424e53','#92958c','#dfaf68','#8096a2',1,300],
  ['#76665a','#524841','#9a8870','#e9af62','#c09f83',1.55,330],
  ['#557b89','#304c62','#a7c4c7','#8cf4e3','#9dcfda',.7,290],
  ['#64816b','#35444b','#c1c2b0','#efc567','#a5c8c1',1.2,230],
  ['#221927','#343643','#611f25','#ffb25a','#4b222b',1,340]
] as const;
const sectionNames=[
  ['SUNSET PROMENADE','COASTLINE S-BENDS','LUMEN PARK','HARBOR JUMP','CONTAINER YARD','IRON HAIRPIN','SKYLINE STRAIGHT'],
  ['NEON AVENUE','SKYBRIDGE S','ARCADE ROW','RAIN DESCENT','VIOLET HAIRPIN','NIGHT MARKET','MIDNIGHT STRAIGHT'],
  ['ADOBE MARKET','MESA CLIMB','OASIS PASS','ORCHARD ROAD','QUARRY JUMP','CANAL BEND','VILLAGE LANE'],
  ['DOCK GATE','CRANE ALLEY','TANK FARM','FREIGHT JUMP','CONTAINER RUN','SHIPYARD TURN','IRON STRAIGHT'],
  ['PINE VILLAGE','RIDGE CLIMB','RAVINE BRIDGE','CLIFF SWITCHBACK','STONE PASS','EAGLE JUMP','VALLEY STRAIGHT'],
  ['LODGE STREET','PINE SWITCHBACK','LIFT STATION','ICE LAKE ROAD','FOREST SERVICE','SNOWBANK JUMP','ALPINE HAMLET'],
  ['MARKET STREET','OLD TOWN BLOCK','RAIL YARD','CANAL WAREHOUSES','RIVERSIDE LANE','DEPOT CUT','DOWNTOWN AVENUE'],
  ['WORKERS ROW','GRAVEL CUT','UPPER QUARRY','HAUL ROAD','CRUSHER YARD','SERVICE CUT','MINE DEPOT'],
  ['VELOCITY GRID','ION SWEEP','SOLAR PARK','ORBIT JUMP','REACTOR ROW','VECTOR TURN','HYPER STRAIGHT'],
  ['CHAMPION GRID','GRANDSTAND SWEEP','TECHNICAL SECTOR','VICTORY JUMP','PIT COMPLEX','FINAL HAIRPIN','CHAMPIONS STRAIGHT'],
  ['RIFT BRIDGE','CALDERA RIM','BASALT ARCH','FIRE JUMP','CRATER HOOK','CINDER LAKE','FAULT LINE']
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
const widthProfiles:Record<number,ReadonlyArray<readonly [number,number]>>={
  5:[[0,330],[.11,330],[.22,275],[.34,305],[.47,350],[.63,265],[.75,300],[.88,340],[1,330]],
  6:[[0,330],[.13,330],[.24,270],[.35,335],[.48,285],[.59,255],[.71,320],[.83,280],[.94,330],[1,330]],
  7:[[0,345],[.12,345],[.23,280],[.34,320],[.46,360],[.60,280],[.70,350],[.82,320],[.94,345],[1,345]]
};
export const CIRCUITS:Circuit[]=REGIONS.map(([name,description],i)=>{
  const [ground,asphalt,verge,accent,sky,roughness,width]=themes[i];
  const grip=Math.min(...surfaceList(i).map(kind=>surfaces[kind].grip));
  return {name,description,ground,asphalt,verge,accent,sky,grip,roughness,width,sections:sectionNames[i],points:layouts[i],boss:bosses[i===MAGMA_RIFT?7:i],layoutVersion:i===0||i===MAGMA_RIFT?1:i<=7?4:3,...(widthProfiles[i]?{widthProfile:widthProfiles[i]}:{}),...routes[i]};
});
export const validRegion=(value:unknown):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<CIRCUITS.length;
