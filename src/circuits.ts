import { REGIONS, type Item } from './data.ts';

export interface Circuit {
  name:string; description:string; ground:string; asphalt:string; verge:string; accent:string; sky:string;
  grip:number; roughness:number; width:number; sections:string[]; points:number[][];
  difficulty:number; character:string; tip:string; shortcut:[number,number]; narrowing:[number,number,number]; layoutVersion:number;
  boss:{name:string;car:string;color:string;move:string;item:Item};
}
const layouts:number[][][]=[[],
  // Broad city loop, tri-oval, dockside L, switchbacks, ice lobes, street hooks, W, chicane, technical finale.
  [[1700,3800],[1700,2300],[2100,1400],[3300,1100],[4500,1400],[5000,2300],[5000,3800],[4500,4700],[3300,5000],[2100,4700]],
  [[1800,4000],[2100,2800],[2900,1300],[3400,1000],[4100,1400],[5100,3500],[5100,4200],[4300,4800],[2500,4900]],
  [[1700,4400],[1700,2800],[1700,1500],[2300,1000],[3000,1300],[3200,2100],[3200,2900],[3900,3100],[4700,3100],[5200,3700],[4900,4700],[3900,4900],[2600,4900]],
  [[1550,4500],[1550,3000],[1550,1600],[2100,1100],[2900,1000],[3750,1450],[3350,2150],[2600,2450],[2650,3000],[3200,3100],[4100,3100],[4600,2400],[5000,2400],[5300,3000],[5150,4000],[4500,4700],[3300,5100],[2200,5100]],
  [[1600,4300],[1400,3300],[1800,2200],[2700,1500],[3600,1200],[4600,1500],[5000,2300],[4600,2850],[4000,3200],[4000,3900],[4500,4500],[4200,5100],[3300,5200],[2400,4800]],
  [[1600,4500],[1600,3300],[2000,2700],[2900,2700],[3300,2200],[3000,1600],[2050,1600],[2100,950],[3500,850],[4600,1200],[5000,2100],[4700,2800],[4400,3300],[4800,4100],[4500,4900],[3300,5100],[2200,5100]],
  [[1600,4400],[1600,3100],[1800,1900],[2300,1100],[2900,1200],[3100,2000],[3100,2900],[3250,3450],[3550,3650],[3850,3450],[4000,2900],[4000,1900],[4400,1400],[5000,1700],[5300,2800],[5200,4200],[4500,5000],[3300,5000],[2200,5000]],
  [[1650,4400],[1650,3000],[1650,1600],[2400,950],[3700,950],[4800,1200],[5250,2000],[5250,3300],[4800,3700],[4100,3550],[3750,4100],[4200,4650],[3900,5150],[2700,5150],[1900,5000]],
  [[1450,4000],[1550,3150],[1900,2550],[2600,2350],[2900,1750],[2500,1200],[2950,850],[4000,1100],[4700,1700],[5100,2500],[4800,3150],[4050,3200],[3650,3650],[3950,4100],[4800,4300],[5000,4900],[4250,5250],[3300,4900],[2300,5200],[1600,4800]]
];
const routes:{difficulty:number;character:string;tip:string;shortcut:[number,number];narrowing:[number,number,number]}[]=[
  {difficulty:2,character:'해안 복합 코스',tip:'긴 직선에서 가속하고 항구의 좁은 코너 전에 감속하세요.',shortcut:[10,12],narrowing:[.38,.47,50]},
  {difficulty:1,character:'넓은 시티 루프',tip:'완만한 네 코너에서 조향을 익히고 긴 직선에서 추월하세요.',shortcut:[4,5.5],narrowing:[0,0,0]},
  {difficulty:1,character:'사막 트라이오벌',tip:'세 개의 큰 곡선을 이어 달리고 긴 대각선 직선에서 니트로를 쓰세요.',shortcut:[5.5,7],narrowing:[0,0,0]},
  {difficulty:2,character:'항구 L자 브레이킹',tip:'직선 끝에서 먼저 감속한 뒤 두 번의 방향 전환을 빠져나오세요.',shortcut:[8,10],narrowing:[.30,.43,25]},
  {difficulty:3,character:'산악 연속 스위치백',tip:'좌우 헤어핀 사이에서 무리하게 가속하지 말고 다음 코너를 준비하세요.',shortcut:[14,16],narrowing:[.28,.57,25]},
  {difficulty:3,character:'빙판 더블 에이펙스',tip:'긴 곡선과 잘록한 연결 구간에서 브레이크와 조향을 부드럽게 쓰세요.',shortcut:[10,12],narrowing:[.53,.69,30]},
  {difficulty:4,character:'도심 더블 헤어핀',tip:'좁은 도심의 연속 방향 전환을 늦은 진입과 짧은 가속으로 공략하세요.',shortcut:[13,15],narrowing:[.18,.42,20]},
  {difficulty:4,character:'화산 W자 테크니컬',tip:'깊게 들어간 W자 구간은 탈출 방향을 먼저 잡아야 속도가 살아납니다.',shortcut:[14,16],narrowing:[.25,.60,20]},
  {difficulty:4,character:'초고속 직선과 시케인',tip:'긴 직선에서 속도를 얻고 마지막 좌우 시케인 전에 충분히 감속하세요.',shortcut:[5,7],narrowing:[.62,.83,30]},
  {difficulty:5,character:'챔피언 연속 S자',tip:'연속 S자·헤어핀·고속 코너를 연결하는 종합 코스. 탈출 속도를 우선하세요.',shortcut:[8.5,10],narrowing:[.18,.37,50]}
];
export const DIFFICULTY_LABELS=['','초급','중급','중상급','상급','최상급'];
const themes=[
  ['#87946b','#3a4242','#b7aa8b','#ff793c','#94b5ad',1,1,290],
  ['#182236','#303747','#505371','#56e4ee','#172237',.98,.8,340],
  ['#bb9160','#806650','#d6b47b','#ffd37a','#d9bb90',.90,1.6,360],
  ['#657778','#384449','#92928a','#f3ae51','#9aaeb0',.97,1.3,300],
  ['#74836e','#4a5050','#a3977c','#f2d2a0','#a8c4c0',.94,1.5,270],
  ['#d4e2e5','#768d9b','#e8f3f3','#74d8ff','#bacddf',.78,1.15,330],
  ['#52666d','#354955','#7c8b8d','#e4be69','#8299ab',.84,1,270],
  ['#493d3c','#4a4345','#7d5a4e','#ff8450','#9a7770',.94,1.65,280],
  ['#557b89','#304c62','#a7c4c7','#8cf4e3','#9dcfda',1.04,.7,290],
  ['#64816b','#35444b','#c1c2b0','#efc567','#a5c8c1',1,1.2,230]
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
  return {name,description,ground,asphalt,verge,accent,sky,grip,roughness,width,sections:sectionNames[i],points:layouts[i],boss:bosses[i],layoutVersion:i===0?1:2,...routes[i]};
});
export const validRegion=(value:unknown):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<CIRCUITS.length;
