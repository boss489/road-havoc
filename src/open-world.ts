import * as THREE from 'three';
import { clamp,rng } from './data.ts';
import { UNIT,box,part,cylinder } from './models.ts';
import type { Track } from './track.ts';
import { junctions } from './traffic.ts';
import { crosswalkAt } from './patrol.ts';

type XY=[number,number];
type Site={kind:string;x:number;z:number;radius:number;clearance:number};
type Street={path:XY[];width:number;kind:'public'|'service'|'trail'|'rail'};
const SIZE=6600;
export const hasOpenWorld=(region:number)=>region>=5&&region<=7;
const cone=new THREE.ConeGeometry(1,1,7),stone=new THREE.DodecahedronGeometry(1),sphere=new THREE.IcosahedronGeometry(1,0);
const sq=(n:number)=>n*n;
function segmentDistance(x:number,y:number,a:XY,b:XY){const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/Math.max(1,dx*dx+dy*dy),0,1);return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);}
const pathDistance=(x:number,y:number,path:XY[])=>path.slice(1).reduce((best,p,i)=>Math.min(best,segmentDistance(x,y,path[i],p)),Infinity);
const ellipseDistance=(x:number,y:number,cx:number,cy:number,rx:number,ry:number)=>Math.sqrt(sq((x-cx)/rx)+sq((y-cy)/ry));

// Each region is a deliberately planned geographical map, not a repeated
// roadside ring of props. All coordinates are the same units as track physics.
export function buildOpenWorld(scene:THREE.Object3D,track:Track,group:(x:number,z:number)=>THREE.Group,sites:Site[],clearance:(x:number,z:number,radius:number)=>number){
  const r=track.region,snow=r===5,rain=r===6,rand=rng(5801+r*97);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d')!;c.scale(canvas.width/SIZE,canvas.height/SIZE);
  const streets:Street[]=[],landmarks:Record<string,number>={};
  const road=(path:XY[],width=145,kind:Street['kind']='public')=>{streets.push({path,width,kind});};
  const rect=(color:string,x:number,y:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  function area(color:string,points:XY[]){c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill();}
  function oval(color:string,x:number,y:number,w:number,h:number,rotation=0){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,rotation,0,Math.PI*2);c.fill();}
  function stroke(path:XY[],color:string,width:number,dash:number[]=[]){c.beginPath();for(const [x,y] of path)c.lineTo(x,y);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.setLineDash(dash);c.stroke();c.setLineDash([]);}
  function label(text:string,x:number,y:number,color:string,size=48){c.save();c.font=`800 ${size}px sans-serif`;c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y);c.restore();}
  const gates=junctions(track);
  // Intersections are tied to actual traffic endpoints, including future layout changes.
  for(const j of gates)road([[Math.max(0,j.west-420),j.y],[j.west,j.y],[j.x,j.y],[j.east,j.y],[Math.min(SIZE,j.east+420),j.y]],170,'public');
  const lake={x:4060,y:3660,rx:850,ry:650};
  const canal:XY[]=Array.from({length:101},(_,i)=>{const y=i*66;return [3600+270*Math.sin(y/940)+100*Math.sin(y/327),y];});
  const quarry={x:3470,y:2270,rx:810,ry:660};
  const ashPond={x:5200,y:3850,rx:610,ry:425};
  const withinLake=(x:number,y:number,m=0)=>ellipseDistance(x,y,lake.x,lake.y,lake.rx+m,lake.ry+m)<1;
  const withinPit=(x:number,y:number,m=0)=>ellipseDistance(x,y,quarry.x,quarry.y,quarry.rx+m,quarry.ry+m)<1;
  const withinPond=(x:number,y:number,m=0)=>ellipseDistance(x,y,ashPond.x,ashPond.y,ashPond.rx+m,ashPond.ry+m)<1;
  const blocked=(x:number,y:number,m:number)=>snow?withinLake(x,y,m):rain?pathDistance(x,y,canal)<168+m:withinPit(x,y,m)||withinPond(x,y,m);
  // Relief follows the road's existing elevation; water and quarry depressions
  // are visual and smoothly flatten near the race or shortcut to avoid gaps.
  function ground(x:number,y:number){
    const base=track.heightAt(x,y)-9;
    let depth=0;
    if(snow)depth=Math.max(0,1-ellipseDistance(x,y,lake.x,lake.y,lake.rx,lake.ry))*22;
    else if(rain)depth=Math.max(0,1-pathDistance(x,y,canal)/180)*32;
    else depth=Math.max(0,1-ellipseDistance(x,y,quarry.x,quarry.y,quarry.rx,quarry.ry))*75+Math.max(0,1-ellipseDistance(x,y,ashPond.x,ashPond.y,ashPond.rx,ashPond.ry))*25;
    if(depth){const gap=clearance(x*UNIT,y*UNIT,0);depth*=clamp(gap/6,0,1);}
    return base-depth;
  }
  rect(snow?'#d5e4e8':rain?'#727f7f':'#766a61',0,0,SIZE,SIZE);
  // Broad, non-tiled colour fields and small natural grains make the atlas coherent.
  for(let i=0;i<1500;i++)oval((snow?['#b0c9d25f','#f4fbff88','#c6d9e458']:rain?['#43595c22','#92a49c38','#99b0ac28']:['#403d382b','#b28a6540','#94857a44'])[i%3],rand()*SIZE,rand()*SIZE,80+rand()*470,45+rand()*290,rand()*3.14);
  if(snow){
    // Winter resort: compact village streets and a serviced ski mountain.
    area('#b6ccdc',[[400,650],[2350,430],[3100,1050],[2530,1920],[780,2220]]);
    area('#c0d8d8',[[4840,160],[6500,200],[6500,2600],[5190,2770],[4380,1300]]);
    area('#bfced9',[[600,4350],[2250,4240],[2810,5410],[2570,6600],[400,6600]]);
    for(let i=0;i<11;i++){
      const path:XY[]=Array.from({length:31},(_,k)=>[400+k*195,750+i*138+Math.sin(k*.24+i)*130]);
      stroke(path,i%3?'#f6fbfc88':'#a9bfcb75',i%3?10:23);
    }
    for(const [w,h,color] of [[950,745,'#a0becf'],[895,695,'#edfafb'],[850,650,'#739dbb'],[785,585,'#91b7cc']] as const)oval(color,lake.x,lake.y,w,h,.12);
    for(let i=0;i<34;i++){
      const a=rand()*Math.PI*2,rad=.12+rand()*.81,x=lake.x+Math.cos(a)*lake.rx*rad,y=lake.y+Math.sin(a)*lake.ry*rad;
      const pts:XY[]=[[x,y]];for(let k=1;k<=4;k++)pts.push([x+k*(18+rand()*15),y+Math.sin(k+i)*35]);stroke(pts,i%4?'#e6fbff88':'#c1e6f4',7);
    }
    // Frozen lakeside walking trail, village blocks, ploughed road to lift station.
    const lakeLoop:XY[]=Array.from({length:37},(_,i)=>[lake.x+Math.cos(i*Math.PI/18)*1080,lake.y+Math.sin(i*Math.PI/18)*865]);road(lakeLoop,76,'trail');
    for(const x of [690,1110,2110,2690])road([[x,2540],[x,3350],[x+80,3910],[x,4690],[x+140,5330]],112,'service');
    for(const y of [2580,3140,3780,4410,5040])road([[310,y],[1150,y],[2110,y],[2690,y],[3150,y+120]],128,'public');
    road([[310,2580],[310,5040],[520,5450],[1250,5500]],110,'service');road([[3150,2700],[3150,3260],[3150,3900],[3150,4530],[3150,5160]],99,'service');
    road([[2920,2730],[3310,2390],[3870,1930],[4520,1630],[5190,1240],[6150,1100]],120,'service');
    road([[510,1300],[1230,1800],[2280,1510],[2790,970],[3840,610],[4970,650],[5940,490]],95,'service');
    road([[4860,1900],[5510,2400],[5920,3360],[5680,4350],[6020,5260]],105,'service');
    for(let i=0;i<4;i++){
      const x=3950+i*350;stroke([[x,820],[x+150,1300],[x+30,1820],[x-380,2370]],'#eef8ff',67);stroke([[x,820],[x+150,1300],[x+30,1820],[x-380,2370]],'#a1b5c960',5,[25,24]);
    }
    label('FROST VILLAGE',1530,4820,'#5e859f',68);label('AURORA LAKE',lake.x,lake.y+22,'#d6f0f9',66);label('SUMMIT LIFTS',5070,930,'#587591',58);
  }else if(rain){
    // A canal divides the old market district from the freight and business city.
    area('#879a8c',[[0,0],[1400,0],[1580,1070],[710,2120],[0,1930]]);
    area('#819d8c',[[4950,4430],[6200,4250],[6600,4590],[6600,6600],[4520,6600]]);
    for(const [w,color] of [[470,'#606a66'],[402,'#b4b9aa'],[336,'#354e53'],[294,'#306b79'],[236,'#397b8c']] as const)stroke(canal,color,w);
    for(let i=0;i<750;i++){const a=canal[Math.floor(rand()*canal.length)],x=a[0]+(rand()-.5)*218,y=a[1]+rand()*42;stroke([[x,y],[x+18+rand()*40,y-2]],i%8?'#8bc2bd66':'#e2ebd2a0',4);}
    const xs=[420,1030,1770,2490,3030,4350,4890,5590,6210],ys=[420,1050,1660,2250,2880,3490,4110,4740,5390,6050];
    // Individual coloured parcels separated by sidewalks and access lanes.
    for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
      const x=xs[i]+92,y=ys[j]+92,w=xs[i+1]-xs[i]-184,h=ys[j+1]-ys[j]-184;
      if(w<30||pathDistance(x+w*.5,y+h*.5,canal)<360)continue;
      rect(['#94978e','#7c898b','#87998d','#8c928e'][((i*2+j)%4)],x,y,w,h);
      rect('#b4beb776',x+14,y+14,w-28,h-28);
      if((i+j)%3===0){rect('#586d72',x+46,y+45,w-92,h-90);for(let k=40;k<w-100;k+=34)rect('#d8d8bf',x+46+k,y+47,4,63);}
      else if(j%3===1){rect('#9ba88c',x+35,y+35,w-70,h-70);stroke([[x+45,y+h*.5],[x+w-45,y+h*.5]],'#c4c7af',23);}
    }
    for(const x of xs)road([[x,0],[x,6500]],regionIndustrial(x)?160:138,'public');
    for(const y of ys)road([[0,y],[SIZE,y]],y%3===0?166:138,'public');
    road([[390,5300],[1270,4460],[2220,4560],[2950,5360],[4580,6000],[5940,5320]],114,'service');
    const walk=crosswalkAt(track);if(walk){const dx=-Math.sin(walk.heading),dy=Math.cos(walk.heading);road([[walk.x-dx*510,walk.y-dy*510],[walk.x,walk.y],[walk.x+dx*510,walk.y+dy*510]],94,'trail');}
    // Market courtyard, formal park and logistics lots are clearly distinct from blocks.
    for(const [x,y,w,h] of [[1210,2950,430,460],[1950,4140,420,460],[5020,1680,360,440]] as const){rect('#acae95',x,y,w,h);for(let k=0;k<=w;k+=46)rect('#878f82',x+k,y,3,h);for(let k=0;k<=h;k+=46)rect('#878f82',x,y+k,w,3);}
    for(const [x,y,w,h] of [[4460,3540,430,500],[5050,4220,450,500]] as const){rect('#525f63',x,y,w,h);for(let k=20;k<w-20;k+=33)rect('#d9d3b8',x+k,y+16,3,78);for(let k=20;k<w-20;k+=33)rect('#d9d3b8',x+k,y+h-92,3,78);}
    for(let i=0;i<94;i++){const x=420+rand()*5800,y=500+rand()*5400;if(pathDistance(x,y,canal)<200)continue;oval(['#b9d9d35c','#829cae70','#3c6a7d54'][i%3],x,y,35+rand()*130,10+rand()*18,rand()*.3);}
    label('RIVERSIDE MARKET',1440,3170,'#e5ede1',48);label('FREIGHT DEPOT',5270,4740,'#d2d4c2',54);label('CITY PARK',5400,5860,'#587b65',62);
  }else{
    // Terraced open quarry, basalt ridge and muddy service roads around a mill.
    area('#95816b',[[0,750],[2180,0],[2900,1770],[1880,2250],[310,3140]]);
    area('#5e5a55',[[4350,60],[6600,150],[6600,2550],[5480,2250],[4710,1410]]);
    area('#7e9280',[[250,5000],[2000,4830],[2840,5820],[2240,6600],[150,6600]]);
    for(const [rx,ry,color] of [[1010,845,'#a98c71'],[930,760,'#776554'],[850,680,'#4f4741'],[790,620,'#ad8768'],[720,550,'#625247'],[645,470,'#a4795f'],[565,400,'#57443e'],[465,335,'#99705b'],[355,240,'#463c39']] as const)oval(color,quarry.x,quarry.y,rx,ry,.10);
    for(let k=0;k<7;k++){const a=k*Math.PI/3.5,pts:XY[]=[];for(let j=0;j<4;j++)pts.push([quarry.x+Math.cos(a+j*.045)*(950-j*170),quarry.y+Math.sin(a+j*.045)*(740-j*120)]);stroke(pts,'#bca184',30);}
    for(const [rx,ry,color] of [[690,500,'#a58c66'],[638,450,'#504940'],[610,425,'#4c6861'],[545,360,'#6f8d7e']] as const)oval(color,ashPond.x,ashPond.y,rx,ry,-.12);
    for(let i=0;i<180;i++){const a=rand()*6.28,rad=rand()*.86;stroke([[ashPond.x+Math.cos(a)*ashPond.rx*rad,ashPond.y+Math.sin(a)*ashPond.ry*rad],[ashPond.x+Math.cos(a)*ashPond.rx*rad+25,ashPond.y+Math.sin(a)*ashPond.ry*rad+2]],'#a7b9a880',4);}
    const haul:XY[]=Array.from({length:29},(_,i)=>[quarry.x+Math.cos(i*Math.PI/14)*1120,quarry.y+Math.sin(i*Math.PI/14)*930]);road(haul,138,'service');
    road([[380,1160],[1290,1260],[2110,1120],[2960,900],[4420,970],[5490,1210],[6500,1350]],146,'service');
    road([[850,1250],[910,2470],[1120,3910],[1310,5110],[2150,5740]],124,'service');
    road([[2320,870],[2110,2050],[2110,3320],[2730,4100],[3650,4760],[4850,4780],[5770,5250]],148,'service');
    road([[4550,1080],[5410,1770],[5780,2920],[5820,4110],[5330,5540]],140,'service');
    road([[0,4150],[950,4150],[2070,4140],[2850,4430],[4500,4480],[6200,4490]],166,'public');
    for(const y of [5220,5660,6090])road([[410,y],[1580,y],[2390,y],[3210,y]],112,'service');
    road([[550,6190],[770,5220],[1340,4600],[2420,4450],[3230,4780],[4770,4770],[6020,5200],[6530,5800]],52,'rail');
    // Concrete pads and yellow safety markings for the processing yard.
    for(const [x,y,w,h] of [[1110,3370,650,620],[2200,4410,850,550],[4000,5100,800,600],[5180,1740,620,700]] as const){rect('#77716a',x,y,w,h);rect('#aba18b',x+28,y+28,w-56,h-56);for(let j=12;j<w;j+=52)rect('#7d7464',x+j,y+18,3,h-36);}
    label('BASALT QUARRY',quarry.x,quarry.y+28,'#d8c2a6',61);label('ORE PROCESSING',2700,4690,'#e1c59c',53);label('SETTLING POND',ashPond.x,ashPond.y,'#b5d1a5',55);
  }
  function regionIndustrial(x:number){return x>4300;}
  // Keep atlas roads coherent, with specific snowbanks/sidewalks/gravel shoulders.
  for(const s of streets){
    const {path,width,kind}=s;
    if(kind==='rail'){stroke(path,'#3c3832',width+21);stroke(path,'#88796a',width+10);stroke(path,'#302d2b',width*.72);stroke(path,'#77776e',width*.33);stroke(path,'#b2a58c',4,[14,18]);continue;}
    if(kind==='trail'){stroke(path,rain?'#536e7466':'#9fb5bd66',width+20);stroke(path,rain?'#b6c4b9':'#edf7f8',width);continue;}
    const shoulder=snow?'#f3f8fa':rain?'#b8bcb1':'#9c8c77',roadColor=snow?kind==='service'?'#8c9da7':'#6c7d87':rain?'#46545d':kind==='service'?'#89715b':'#575957';
    stroke(path,shoulder,width+(rain?52:34));stroke(path,rain?'#78857e':snow?'#b3c5cc':'#706653',width+8);stroke(path,roadColor,width);
    if(kind==='public'){stroke(path,snow?'#e6edefa9':rain?'#e6dba0aa':'#ddd1a6a0',5,[45,45]);}
    else if(snow){stroke(path,'#dfeaf08c',9,[38,31]);}
    else if(!rain){stroke(path,'#b59f836e',9,[75,45]);}
  }
  function reserve(kind:string,x:number,y:number,radius:number,allowTrail=false,gap=.75){
    if(x-radius<30||y-radius<30||x+radius>SIZE-30||y+radius>SIZE-30||blocked(x,y,radius+10))return false;
    const margin=clearance(x*UNIT,y*UNIT,radius*UNIT);if(margin<gap)return false;
    for(const s of streets)if(!(allowTrail&&s.kind==='trail')&&pathDistance(x,y,s.path)<radius+s.width/2+18)return false;
    if(sites.some(s=>Math.hypot(s.x-x*UNIT,s.z-y*UNIT)<s.radius+radius*UNIT+.10))return false;
    sites.push({kind,x:x*UNIT,z:y*UNIT,radius:radius*UNIT,clearance:margin});landmarks[kind]=(landmarks[kind]??0)+1;
    oval(snow?'#65829b38':rain?'#1c353d40':'#392a2240',x+17,y+20,radius*.96,radius*.76,.34);return true;
  }
  function plot(x:number,y:number){
    const g=group(x*UNIT,y*UNIT),h=ground(x,y);
    return {g,h,block:(color:string,u:number,v:number,z:number,w:number,d:number,height:number,rotation=0)=>box(g,color,(x+u)*UNIT,(h+z)*UNIT,(y+v)*UNIT,w*UNIT,height*UNIT,d*UNIT,rotation),drum:(color:string,u:number,v:number,z:number,radius:number,height:number)=>cylinder(g,color,(x+u)*UNIT,(h+z)*UNIT,(y+v)*UNIT,radius*UNIT,height*UNIT)};
  }
  const roofColors=['#694c4a','#547c88','#886f59','#575d68'];
  function chalet(x:number,y:number,large=false){
    const w=large?190:135,d=large?128:90,hh=large?91:63,rr=Math.hypot(w+35,d+25)*.54;
    if(!reserve(large?'resort lodge':'snow cottage',x,y,rr))return false;
    rect('#eef5f4',x-w*.65,y-d*.70,w*1.3,d*1.4);rect('#a5b9c5',x-18,y+d*.42,36,54);
    const {block}=plot(x,y),roof=roofColors[Math.floor(rand()*roofColors.length)];
    block('#93aeb8',0,0,4,w+14,d+14,8);block(large?'#a26f50':'#b48c71',0,0,hh*.5,w,d,hh);
    for(const side of [-1,1]){
      const m=block(roof,0,side*d*.255,hh+9,w+23,d*.61,13);m.rotation.x=side*.47;
      const snowCap=block('#edf8fa',0,side*d*.25,hh+17,w+20,d*.61,6);snowCap.rotation.x=side*.47;
      for(let i=-1;i<=1;i++)block(i===0?'#efce8b':'#315667',i*w*.28,side*(d*.5+1),hh*.52,19,4,23);
      block('#d0c4ab',0,side*d*.5,hh*.30,w+5,4,5);
    }
    block('#eef9fa',0,0,hh+d*.14+19,w+23,6,6);block('#675b57',w*.28,-d*.18,hh+19,19,18,38);block('#f4f9fa',w*.28,-d*.18,hh+39,22,22,5);
    if(large){block('#315c73',0,d*.63,hh*.28,w*.70,24,8);for(let i=-2;i<=2;i++)block('#c7deea',i*26,d*.63,hh*.28+5,6,24,3);}
    return true;
  }
  function fir(x:number,y:number,scale:number){
    if(!reserve('snow fir',x,y,scale*.40,true))return false;
    const {g,h,block}=plot(x,y);block('#62584e',0,0,scale*.23,9,9,scale*.56);
    for(let j=0;j<3;j++){
      const radius=scale*(.40-j*.09),cy=h+scale*(.41+j*.24);
      part(g,cone,['#31545a','#426768','#537d7a'][j],x*UNIT,cy*UNIT,y*UNIT,radius*UNIT,scale*.68*UNIT,radius*UNIT);
      part(g,cone,j===0?'#d2e7e9':'#ebf5f5',x*UNIT,(cy+scale*.10)*UNIT,y*UNIT,radius*.84*UNIT,scale*.48*UNIT,radius*.84*UNIT);
    }
    return true;
  }
  function boulder(x:number,y:number,scale:number,kind:string,color:string,cap?:string){
    if(!reserve(kind,x,y,scale*1.06,true))return false;
    const {g,h}=plot(x,y);part(g,stone,color,x*UNIT,(h+scale*.30)*UNIT,y*UNIT,scale*UNIT,scale*.65*UNIT,scale*.81*UNIT,rand()*6.28);
    if(cap)part(g,stone,cap,x*UNIT,(h+scale*.72)*UNIT,y*UNIT,scale*.78*UNIT,scale*.33*UNIT,scale*.62*UNIT,rand()*3.14);return true;
  }
  function lift(x:number,y:number,station=false){
    const radius=station?156:53;if(!reserve(station?'ski lift station':'ski lift tower',x,y,radius,true))return false;
    const {block}=plot(x,y);
    if(station){block('#566e7d',0,0,37,235,126,74);block('#dcebf0',0,0,79,249,143,14);block('#2e4e64',0,0,87,200,104,7);for(let i=-2;i<=2;i++)block('#f5c977',i*40,65,39,26,4,32);block('#de8e49',0,0,99,125,16,17);}
    else {block('#536f82',0,0,75,12,12,150);block('#667f89',0,0,150,82,12,9);block('#d3e4e7',0,0,157,86,17,5);for(const u of [-33,33])block('#e6a853',u,0,126,24,22,34);}
    return true;
  }
  function cityBlock(x:number,y:number,kind:'apartment'|'office'|'storefront'|'warehouse'){
    const small=kind==='storefront',warehouse=kind==='warehouse',w=warehouse?220:small?117:142+rand()*30,d=warehouse?146:small?100:140+rand()*32,rr=Math.hypot(w+18,d+18)*.50;
    if(!reserve(kind,x,y,rr))return false;
    const {block,drum}=plot(x,y),distance=clearance(x*UNIT,y*UNIT,rr*UNIT),level=small?2:warehouse?2:distance<3.0?3:3+Math.floor(rand()*4),h=level*28;
    const color=warehouse?'#54656d':small?['#657c7c','#89847b','#786e6f'][Math.floor(rand()*3)]:['#67747a','#71868a','#8d9391','#6a8289'][Math.floor(rand()*4)];
    rect('#a9b2a8',x-w*.59,y-d*.59,w*1.18,d*1.18);block('#4a5b5d',0,0,4,w+12,d+12,8);block(color,0,0,h*.5,w,d,h);
    for(let j=0;j<level;j++){
      const stripe=rain&&j===0?'#bad1cb':'#415c67';block(stripe,0,0,j*28+17,w+2,d+2,7);
      if(!warehouse)for(const side of [-1,1])for(let k=-1;k<=1;k++)block(j===0&&small?'#fbcf82':'#8db7c2',k*w*.24,side*(d*.5+1),j*28+17,w*.13,4,7);
    }
    block('#b2c0b7',0,0,h+4,w+10,d+10,9);block('#5b676b',0,0,h+10,w-14,d-14,4);
    if(warehouse){for(let k=-2;k<=2;k++)block(k%2?'#8ba5ad':'#c3cabb',k*39,0,h+15,17,d*.78,7);for(let k=-1;k<=1;k++)block('#dfc68a',k*55,d*.50,h*.32,35,8,42);}
    else if(small){block(['#be7958','#67b0aa','#b3995d'][Math.floor(rand()*3)],0,d*.62,h*.43,w*.95,d*.23,8);}
    else {block('#809698',w*.24,-d*.24,h+18,34,38,17);drum('#4b646d',-w*.24,d*.22,h+16,12,13);}
    return true;
  }
  function market(x:number,y:number){
    if(!reserve('market awning',x,y,75))return false;
    const {block}=plot(x,y),color=['#c38656','#578e8a','#c7ab64','#9a7276'][Math.floor(rand()*4)];
    block('#586c6b',0,0,17,108,76,35);block(color,0,0,40,125,90,9);for(let k=-2;k<=2;k++)block('#e5e6ca',k*23,0,45,7,92,3);for(const u of [-49,49])block('#48565a',u,36,20,5,5,39);return true;
  }
  function parkTree(x:number,y:number,size:number){if(!reserve('rain garden tree',x,y,size*.5,true))return false;const {block,g,h}=plot(x,y);block('#605d51',0,0,size*.25,8,8,size*.60);part(g,sphere,'#4a7366',x*UNIT,(h+size*.62)*UNIT,y*UNIT,size*.46*UNIT,size*.52*UNIT,size*.44*UNIT,rand()*3);part(g,sphere,'#729887',x*UNIT,(h+size*.88)*UNIT,y*UNIT,size*.28*UNIT,size*.29*UNIT,size*.27*UNIT);return true;}
  function mineBuilding(x:number,y:number,kind:'crusher'|'workshop'|'ore bins'|'storage tanks'|'conveyor'|'worker house'){
    const radius=kind==='conveyor'?185:kind==='crusher'?142:kind==='storage tanks'?134:kind==='worker house'?94:126;
    if(!reserve(kind,x,y,radius))return false;
    const {block,drum,g,h}=plot(x,y);
    rect('#a69985',x-radius*.86,y-radius*.74,radius*1.72,radius*1.48);
    if(kind==='storage tanks'){
      for(const u of [-64,64]){drum('#656b65',u,0,48,49,94);drum('#a6a998',u,0,98,51,10);drum('#555450',u,0,111,14,17);block('#c69a54',u,0,61,5,103,6);}
    }else if(kind==='ore bins'){
      for(const u of [-70,0,70]){block('#794f40',u,0,34,61,124,64);block('#3c3733',u,0,68,55,116,7);for(let k=0;k<2;k++)part(g,stone,'#575047',(x+u+(k-.5)*20)*UNIT,(h+82)*UNIT,(y+(k-.5)*44)*UNIT,.57,.45,.65,k);}
    }else if(kind==='conveyor'){
      for(const u of [-130,0,130]){block('#716554',u,0,55,13,80,110);block('#bea172',u,0,103,46,84,12);}
      const belt=block('#514c43',0,0,126,290,56,22);belt.rotation.z=.12;const top=block('#bc9356',0,0,139,295,63,8);top.rotation.z=.12;
      for(const u of [-100,-60,-20,20,60,100])block('#7d6548',u,0,145+u*.12,12,70,7);
    }else{
      const worker=kind==='worker house',crusher=kind==='crusher',w=worker?142:213,d=worker?90:144,hh=worker?62:crusher?142:94;
      block(worker?'#ab9579':'#777267',0,0,hh*.5,w,d,hh);block(worker?'#785f4f':'#a58e6b',0,0,hh+7,w+14,d+13,14);
      for(const j of [-1,0,1])block('#384c4d',j*w*.28,d*.5+1,hh*.38,worker?17:38,5,worker?22:48);
      if(crusher){block('#795b3e',0,0,hh+45,w*.63,d*.64,79);drum('#b2a18b',w*.30,-d*.18,hh+55,18,106);drum('#796052',w*.30,-d*.18,hh+109,23,12);block('#c1a867',0,0,hh+87,w*.65,14,10);}
      else if(!worker){for(let k=-1;k<=1;k++)block('#c3b18d',k*53,0,hh+17,18,116,4);}
    }
    return true;
  }
  if(snow){
    // Place ski stations first, then develop the dense but irregular village parcels.
    const stationCandidates:XY[]=[];for(let x=3800;x<=6100;x+=190)for(let y=530;y<=2070;y+=190)stationCandidates.push([x,y]);
    stationCandidates.sort((a,b)=>Math.hypot(a[0]-5300,a[1]-1110)-Math.hypot(b[0]-5300,b[1]-1110));
    for(const [x,y] of stationCandidates){if((landmarks['ski lift station']??0)>=2)break;lift(x,y,true);}
    for(const x of [900,1350,1650,2390,2900])for(const y of [2860,3460,4090,4720,5290]){chalet(x,y,(x===1650||x===2390)&&y===3460);chalet(x+100,y+155,false);}
    for(let i=0;i<84;i++){const p=track.at((i+.31)/84*track.length);if(p.x>3370||p.y<2500)continue;for(const side of [-1,1]){for(const d0 of [175,245,340]){const off=side*(p.width/2+d0),x=p.x-Math.sin(p.heading)*off,y=p.y+Math.cos(p.heading)*off;if(chalet(x,y,i%6===0))break;}}}
    for(const x of [500,905,1330,1890,2360,2850])for(const y of [2760,2960,3420,3610,3990,4190,4610,4880,5330])chalet(x+(rand()-.5)*56,y+(rand()-.5)*54,(x===1890||x===2360)&&y%3===0);
    for(const x of [3990,4510,5010,5420,5890])for(const y of [890,1320,2010,2460])if(rand()>.36)chalet(x,y,true);
    for(const [x,y] of [[4210,870],[5050,1540],[5610,1920],[3030,2700]])lift(x,y,true);
    for(let i=0;i<9;i++){lift(4630+i*142,630+i*185);lift(5450-i*135,460+i*214);}
    // Well-defined groves rather than random decoration bands on both shoulders.
    for(let i=0;i<920;i++){
      const cluster=i%4;const center=[[1250,1330],[5500,3050],[2750,5900],[4870,5550]][cluster];const x=center[0]+(rand()-.5)*2350,y=center[1]+(rand()-.5)*2300;
      fir(x,y,61+rand()*88);
    }
    for(let i=0;i<150;i++){const p=track.at((i+.32)/150*track.length),off=(i%2?1:-1)*(p.width/2+145+rand()*185),x=p.x-Math.sin(p.heading)*off,y=p.y+Math.cos(p.heading)*off;if(i%4===0)boulder(x,y,38+rand()*40,'snow bluff','#8394a2','#eef4f5');else fir(x,y,58+rand()*79);}
    for(let i=0;i<120;i++)boulder(300+rand()*6000,200+rand()*2300,38+rand()*57,'snow bluff','#8c9faa','#edf7f6');
  }else if(rain){
    // Market stalls first near the actual junction and pedestrian approach.
    for(const j of gates)for(const dx of [-760,-590,-420,420,590,760])for(const dy of [-220,220])market(j.x+dx,j.y+dy);
    const walk=crosswalkAt(track);if(walk)for(const dx of [-460,-290,290,460])for(const dy of [-270,270])market(walk.x+dx,walk.y+dy);
    // Real blocks fill the interiors, not street edges. Warehouses use wider
    // eastern parcels and shops occupy low, close-to-road frontage.
    const gx=[420,1030,1770,2490,3030,4350,4890,5590,6210],gy=[420,1050,1660,2250,2880,3490,4110,4740,5390,6050];
    for(let ix=0;ix<gx.length-1;ix++)for(let iy=0;iy<gy.length-1;iy++){
      const x=(gx[ix]+gx[ix+1])/2,y=(gy[iy]+gy[iy+1])/2,kind=x>4300&&y>3400?'warehouse':y>2500&&y<3600&&x<3100?'storefront':x>4300?'office':'apartment';
      if(!cityBlock(x,y,kind)){cityBlock(x-130,y-110,'storefront');cityBlock(x+130,y+110,'storefront');}
      else if(kind!=='warehouse'){cityBlock(x-142,y+142,'storefront');cityBlock(x+142,y-142,'storefront');}
    }
    for(let i=0;i<100;i++){const p=track.at((i+.22)/100*track.length),kind=i>54?'warehouse':i<24?'storefront':'apartment';for(const side of [-1,1])for(const d0 of [175,235,315,400]){const off=side*(p.width/2+d0),x=p.x-Math.sin(p.heading)*off,y=p.y+Math.cos(p.heading)*off;if(cityBlock(x,y,kind))break;}}
    const xs=[750,1330,2150,2780,4560,5210,5900],ys=[780,1340,1950,2570,3180,3810,4430,5060,5680];
    for(const x of xs)for(const y of ys)for(const u of [-116,116])for(const v of [-90,90]){
      const xx=x+u+(rand()-.5)*32,yy=y+v+(rand()-.5)*30;
      cityBlock(xx,yy,x>=4500&&y>=3500?'warehouse':y>=2700&&y<=3500&&x<=3000?'storefront':x>4000?'office':'apartment');
    }
    for(const x of [1180,1450,2060,2440,2800])for(const y of [2920,3150,3370,4190,4410])market(x,y);
    for(let i=0;i<245;i++){
      const center=i%2?[960,1560]:[5500,5760];parkTree(center[0]+(rand()-.5)*1780,center[1]+(rand()-.5)*1640,55+rand()*62);
    }
    // Low stores and small street trees in view along the actual road, never on it.
    for(let i=0;i<96;i++){const p=track.at((i+.4)/96*track.length),side=i%2?1:-1,off=side*(p.width/2+165+rand()*105),x=p.x-Math.sin(p.heading)*off,y=p.y+Math.cos(p.heading)*off;if(i%4===0)parkTree(x,y,60);else if(i%3===0)market(x,y);else cityBlock(x,y,'storefront');}
  }else{
    // Place distinctive industrial units before infill. Candidate grid is ranked
    // around the physical extraction and processing zones; each accepted footprint
    // still clears the actual route, shortcut, streets, and reserved plots.
    const candidates:XY[]=[];for(let x=560;x<=6100;x+=210)for(let y=630;y<=5950;y+=210)candidates.push([x,y]);
    for(const [kind,cx,cy,target] of [['crusher',4200,1530,4],['conveyor',2800,4410,4],['storage tanks',5420,2640,5],['ore bins',2030,3670,6],['workshop',4160,5400,9]] as const){
      const order=[...candidates].sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cy)-Math.hypot(b[0]-cx,b[1]-cy));
      for(const [x,y] of order){if((landmarks[kind]??0)>=target)break;mineBuilding(x,y,kind);}
    }
    // Ore handling flows from quarry rim to graded haul roads, bins, crusher and rail yard.
    for(const x of [1090,1590,2230,2700,4000,4530,5160,5680])for(const y of [1370,1880,2850,3450,3950,4800,5370]){
      if(rand()<.1)continue;const kinds=['crusher','workshop','ore bins','storage tanks','conveyor'] as const;
      mineBuilding(x+(rand()-.5)*55,y+(rand()-.5)*55,kinds[Math.floor(rand()*kinds.length)]);
    }
    for(const x of [780,1260,1770,2340,2850])for(const y of [5400,5850,6350])mineBuilding(x,y,'worker house');
    for(let i=0;i<470;i++){
      const clusters=[[4800,830],[5650,2450],[800,1500],[5930,5150],[3370,5790]],center=clusters[i%clusters.length],x=center[0]+(rand()-.5)*1850,y=center[1]+(rand()-.5)*1770;
      boulder(x,y,32+rand()*104,'basalt outcrop',i%3?'#5c504a':'#8d6754',i%4===0?'#9c7b61':undefined);
    }
    for(let i=0;i<120;i++){const p=track.at((i+.35)/120*track.length),side=i%2?1:-1,off=side*(p.width/2+190+rand()*160),x=p.x-Math.sin(p.heading)*off,y=p.y+Math.cos(p.heading)*off;if(i%5===0)mineBuilding(x,y,'workshop');else boulder(x,y,35+rand()*55,'basalt outcrop','#63554b',i%3===0?'#9b7558':undefined);}
  }
  for(let i=0;i<26000;i++)rect(i%2?'#1b262625':'#ffffff25',rand()*SIZE,rand()*SIZE,3+rand()*10,3+rand()*8);
  // Single original atlas, subdivided geometry for narrow phone frustum culling.
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;texture.userData.generated=true;texture.name=['Frostline resort atlas','Rain City urban atlas','Ember Pass quarry atlas'][r-5];
  const mat=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    const width=SIZE/6,geo=new THREE.PlaneGeometry(width*UNIT,width*UNIT,14,14);geo.rotateX(-Math.PI/2);
    const positions=geo.attributes.position,uv=geo.attributes.uv;
    for(let k=0;k<positions.count;k++){
      const x=(i+.5)*width+positions.getX(k)/UNIT,y=(j+.5)*width+positions.getZ(k)/UNIT;
      positions.setXYZ(k,x*UNIT,ground(x,y)*UNIT,y*UNIT);uv.setXY(k,x/SIZE,1-y/SIZE);
    }
    geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,mat);mesh.name='open-world-terrain';scene.add(mesh);
  }
  scene.userData.openWorld={region:r,landmarks,streetCount:streets.length,streetKinds:[...new Set(streets.map(s=>s.kind))],atlasSize:canvas.width,tiles:36};
}
