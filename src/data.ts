export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const TAU = Math.PI * 2;
export const STEP = 1 / 120;
export const PARTS = ['engine', 'turbo', 'tires', 'brakes', 'suspension', 'armor', 'nitro', 'weapon'] as const;
export type Part = typeof PARTS[number];
export const PART_LABELS: Record<Part, string> = { engine: '엔진', turbo: '터보', tires: '타이어', brakes: '브레이크', suspension: '서스펜션', armor: '장갑', nitro: '니트로', weapon: '무기' };
export type Upgrades = Record<Part, number>;
export const emptyUpgrades = (): Upgrades => Object.fromEntries(PARTS.map(p => [p, 0])) as Upgrades;
export interface CarSpec { id: string; name: string; tag: string; color: string; price: number; speed: number; acceleration: number; grip: number; mass: number; hp: number; drift: number; nitro: number; width: number; length: number; description: string }
export const CARS: CarSpec[] = [
  { id:'viper', name:'VIPER GT', tag:'STREET / BALANCED', color:'#ff793c', price:0, speed:550, acceleration:215, grip:7.8, mass:1250, hp:115, drift:1, nitro:100, width:38, length:77, description:'첫 코너부터 마지막 직선까지. 균형 잡힌 핸들링의 스트리트 머신.' },
  { id:'bulldog', name:'BULLDOG', tag:'MUSCLE / IMPACT', color:'#d54b47', price:6500, speed:530, acceleration:245, grip:6.8, mass:1750, hp:155, drift:.9, nitro:100, width:43, length:82, description:'묵직한 차체와 거친 가속. 경쟁자를 밀어내고 길을 만든다.' },
  { id:'phantom', name:'PHANTOM X', tag:'EXOTIC / SPEED', color:'#eee4cd', price:14000, speed:640, acceleration:205, grip:7.5, mass:1020, hp:85, drift:1, nitro:100, width:39, length:80, description:'가벼운 차체와 높은 최고 속도. 한계에서 빛나는 정교한 머신.' },
  { id:'drift', name:'DRIFT KING', tag:'TUNER / TECHNICAL', color:'#51d3c3', price:10000, speed:540, acceleration:220, grip:8.3, mass:1180, hp:110, drift:1.5, nitro:115, width:39, length:78, description:'옆으로 흐르는 순간이 가장 빠르다. 드리프트 충전량 50% 증가.' },
  { id:'rhino', name:'RHINO', tag:'ARMORED / DEFENSE', color:'#a0ad6d', price:12000, speed:480, acceleration:195, grip:7.2, mass:2400, hp:230, drift:.8, nitro:100, width:46, length:84, description:'철갑을 두른 요새. 높은 내구도와 질량으로 전장을 지배한다.' },
  { id:'volt', name:'VOLT', tag:'ELECTRIC / ACCELERATION', color:'#668bff', price:18000, speed:585, acceleration:275, grip:8, mass:1450, hp:100, drift:1.1, nitro:110, width:40, length:79, description:'즉각적인 전기 토크. 주행 중 에너지가 조금씩 회복된다.' },
  { id:'raptor', name:'RAPTOR', tag:'RALLY / OFFROAD', color:'#e9bd52', price:9000, speed:520, acceleration:225, grip:7.6, mass:1580, hp:150, drift:1, nitro:110, width:44, length:82, description:'모래길에서도 멈추지 않는다. 비포장 손실 감소와 안정적인 착지.' },
  { id:'nightfall', name:'NIGHTFALL', tag:'HYPER / OVERDRIVE', color:'#ba8bff', price:32000, speed:610, acceleration:245, grip:8.2, mass:1180, hp:120, drift:1.2, nitro:135, width:41, length:80, description:'밤을 가르는 마지막 머신. 니트로 가동 시 짧은 보호막 발동.' }
];
export function tuned(spec: CarSpec, u: Upgrades): CarSpec {
  return { ...spec, speed:spec.speed * (1 + u.engine * .018), acceleration:spec.acceleration * (1 + u.engine * .022 + u.turbo * .012), grip:spec.grip * (1 + u.tires * .025 + u.suspension * .008), hp:spec.hp + u.armor * 12, nitro:spec.nitro + u.nitro * 8 };
}
export const upgradeCost = (level: number) => 500 + level * 400;
export const ITEMS = ['gun','missile','multi','mine','oil','emp','shock','shield','repair','jammer','armor','nitro','airstrike','ram'] as const;
export type Item = typeof ITEMS[number];
export const ITEM_LABELS: Record<Item,string> = {gun:'기관총',missile:'유도 미사일',multi:'다중 미사일',mine:'지뢰',oil:'오일',emp:'EMP',shock:'전기 충격파',shield:'에너지 실드',repair:'수리 키트',jammer:'교란 장치',armor:'중장갑',nitro:'슈퍼 니트로',airstrike:'공중 지원',ram:'충각'};
export type Mode = 'classic' | 'combat' | 'time' | 'boss';
export const REGIONS = [ ['SUNSET BAY','해안 도시'],['NEON DISTRICT','네온 야간 도시'],['DUST RUN','사막 고속도로'],['IRON HARBOR','산업 항구'],['CLIFF EDGE','산악 도로'],['FROSTLINE','설산'],['RAIN CITY','우천 도심'],['EMBER PASS','화산 지대'],['VELOCITY','미래 도시'],['CHAMPION CIRCUIT','챔피언 서킷'],['MAGMA RIFT','보너스 · 용암 협곡'] ];
export const AI_NAMES = ['R. VEGA', 'K. NOVA', 'M. CROSS', 'S. KAI', 'A. REYES', 'J. STORM', 'D. ECHO', 'Z. WOLF', 'N. SPARK', 'L. FROST', 'I. RUSH'];
export type Personality = 'aggressive' | 'technical' | 'defensive' | 'speedster' | 'chaotic';
export const PERSONALITIES: Personality[] = ['aggressive','technical','defensive','speedster','chaotic'];
export function rng(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
