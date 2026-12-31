import {clamp} from './data.ts';

// Relative to dry tarmac. Loose surfaces scrub speed, whereas ice mostly loses lateral grip.
export const surfaces={
  asphalt:{label:'포장',grip:1,steer:1,drive:1,brake:1,drag:5,color:'#b7caca',frequency:480},
  wet:{label:'젖은 도로',grip:.83,steer:.92,drive:.96,brake:.86,drag:10,color:'#639eb5',frequency:3300},
  water:{label:'얕은 물',grip:.73,steer:.84,drive:.87,brake:.82,drag:56,color:'#53cae1',frequency:4900},
  dirt:{label:'흙길',grip:.81,steer:.91,drive:.94,brake:.9,drag:24,color:'#b17248',frequency:730},
  sand:{label:'모래',grip:.75,steer:.86,drive:.86,brake:.95,drag:43,color:'#e1af69',frequency:1100},
  gravel:{label:'자갈',grip:.76,steer:.88,drive:.92,brake:.86,drag:21,color:'#867b70',frequency:1850},
  snow:{label:'눈길',grip:.74,steer:.86,drive:.87,brake:.83,drag:34,color:'#839bb6',frequency:1260},
  ice:{label:'빙판',grip:.58,steer:.78,drive:.83,brake:.65,drag:3,color:'#427caa',frequency:2600},
  ash:{label:'화산재',grip:.77,steer:.88,drive:.91,brake:.89,drag:28,color:'#685e61',frequency:900}
};
export type Surface=keyof typeof surfaces;
type Stage={zones:[number,Surface][];climb:[number,number,number];bank?:number};
// Each zone begins at a fraction of lap distance. Elevation is continuous in world
// coordinates, so the shortcut, both road edges and everything on them share it.
const stages:Record<number,Stage>={
  1:{zones:[[0,'asphalt'],[.046,'wet'],[.104,'asphalt'],[.398,'wet'],[.562,'asphalt'],[.665,'wet'],[.72,'asphalt']],climb:[3350,2020,148]},
  2:{zones:[[0,'dirt'],[.06,'asphalt'],[.17,'sand'],[.29,'dirt'],[.45,'gravel'],[.61,'asphalt'],[.71,'sand'],[.82,'dirt']],climb:[3050,1820,84],bank:.12},
  3:{zones:[[0,'asphalt'],[.036,'water'],[.069,'wet'],[.125,'asphalt'],[.322,'water'],[.358,'asphalt'],[.625,'wet'],[.786,'water'],[.82,'asphalt']],climb:[2630,1810,58]},
  4:{zones:[[0,'asphalt'],[.255,'gravel'],[.352,'asphalt'],[.574,'dirt'],[.678,'asphalt']],climb:[4120,1020,365],bank:.18},
  5:{zones:[[0,'asphalt'],[.12,'snow'],[.24,'ice'],[.31,'snow'],[.40,'gravel'],[.47,'snow'],[.61,'ice'],[.69,'snow'],[.86,'asphalt']],climb:[3740,1450,235],bank:-.12},
  6:{zones:[[0,'wet'],[.036,'water'],[.055,'wet'],[.20,'asphalt'],[.29,'wet'],[.40,'asphalt'],[.49,'wet'],[.65,'asphalt'],[.705,'gravel'],[.752,'water'],[.79,'wet']],climb:[3230,1520,118],bank:.16},
  7:{zones:[[0,'asphalt'],[.10,'dirt'],[.20,'ash'],[.33,'gravel'],[.41,'asphalt'],[.50,'ash'],[.64,'gravel'],[.76,'ash'],[.85,'dirt'],[.92,'asphalt']],climb:[3970,1460,292],bank:.10},
  8:{zones:[[0,'asphalt'],[.39,'wet'],[.49,'asphalt']],climb:[3270,1410,202]},
  9:{zones:[[0,'asphalt'],[.113,'gravel'],[.202,'asphalt'],[.355,'wet'],[.453,'asphalt'],[.626,'dirt'],[.737,'asphalt'],[.83,'wet'],[.925,'asphalt']],climb:[3310,1280,163],bank:-.21},
  10:{zones:[[0,'asphalt'],[.21,'ash'],[.29,'asphalt'],[.54,'gravel'],[.61,'asphalt'],[.76,'ash'],[.83,'asphalt']],climb:[3710,1250,235],bank:.09},
};
export function surfaceList(region:number){
  return [...new Set(stages[region]?.zones.map(([,kind])=>kind)??['asphalt' as const])];
}
export function materialAt(region:number,fraction:number):Surface{
  const zones=stages[region]?.zones;
  if(zones)for(let i=zones.length-1;i>=0;i--)if(fraction>=zones[i][0])return zones[i][1];
  return 'asphalt';
}
export function slopeAt(region:number,x:number,y:number,heading:number){
  const dx=40*Math.cos(heading),dy=40*Math.sin(heading);
  return (elevation(region,x+dx,y+dy)-elevation(region,x-dx,y-dy))/80;
}
export function elevation(region:number,x:number,y:number){
  const stage=stages[region];if(!stage)return 0;
  const [foot,peak,rise]=stage.climb;
  const u=clamp((foot-y+(x-3000)*(stage.bank??0))/(foot-peak),0,1);
  return rise*u*u*(3-2*u);
}
