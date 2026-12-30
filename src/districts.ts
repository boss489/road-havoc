import * as THREE from 'three';
import {clamp,rng} from './data.ts';
import {elevation} from './terrain.ts';
import {UNIT,box,part,cylinder} from './models.ts';
import type {Track} from './track.ts';
import {junctions,type Junction} from './traffic.ts';

type XY=[number,number];
type Site={kind:string;x:number;z:number;radius:number;clearance:number};
const size=6600,river=(y:number)=>3040+Math.sin(y/400)*185+Math.sin(y/151)*48;
const channel=(x:number,y:number)=>Math.abs(x-river(y));
const basin=(x:number,y:number)=>x>5450||y>5310||(x>3620&&x<4530&&y<1980)||
  (x>2340&&x<2780&&y>2760&&y<4210)||(x>3380&&x<4800&&y>3180&&y<3650);
const decal=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const cone=new THREE.ConeGeometry(1,1,7),stone=new THREE.DodecahedronGeometry(1);
const heights=(r:number,x:number,y:number)=>{
  const base=elevation(r,x,y)-8;
  if(r===3&&basin(x,y))return -27;
  if(r!==4)return base;
  const gorge=clamp((315-channel(x,y))/178,0,1);
  return base-(base+92)*gorge;
};

// Paint a single world-space land-use map. Road centre lines, plots and
// water channels use the same coordinates as the relief and the traffic.
export function districts(scene:THREE.Object3D,track:Track,group:(x:number,z:number)=>THREE.Group,
  sites:Site[],clearance:(x:number,z:number,r:number)=>number){
  const r=track.region,town=r===2,port=r===3,alpine=r===4,city=r===1,rand=rng(901+r);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d')!;c.scale(canvas.width/size,canvas.width/size);
  const ink=(color:string,x:number,y:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  function stroke(points:XY[],color:string,width:number,dash:number[]=[]){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
  }
  const streets:XY[][]=[];
  function street(...path:XY[]){streets.push(path);}
  const gates=junctions(track),[first,last]=gates;
  const cut=first.y;
  const north=town?920:city?520:670;
  const xs=town?[450,1120,2290,2990]:city?[320,990,2290,3040,3740,4540,5850]:[410,1080,2160,3020,3520,4730];
  const ys=[cut-1160,cut-575,cut,cut+560,cut+1120,cut+1690,cut+2270];
  ink(['','#212c43','#d9ad70','#849093','#537461'][r],0,0,size,size);
  for(let i=0;i<2100;i++){
    c.fillStyle=(alpine?['#2c544638','#89a86344','#b6c7952b']:['#00000009','#ffffff0c'])[i%(alpine?3:2)];
    c.beginPath();c.ellipse(rand()*size,rand()*size,35+rand()*280,28+rand()*140,rand()*3,0,7);c.fill();
  }
  if(alpine){
    const line:XY[]=Array.from({length:221},(_,i)=>[river(i*30),i*30]);
    for(const [w,color] of [[700,'#425447'],[570,'#77786b'],[435,'#aca48b'],[355,'#605c58'],[305,'#abc0ae'],[274,'#358289'],[216,'#246778']] as const)
      stroke(line,color,w);
    for(let i=0;i<900;i++){
      const y=rand()*size,x=river(y)+(rand()-.5)*236;
      stroke([[x,y],[x+river(y+36)-river(y),y+36]],i%9?'#7bd4cf60':'#c7eee9',3+rand()*5);
    }
    street([0,cut],[2050,cut]);street([840,600],[920,1420],[840,cut],[560,3610],[840,5060],[2080,5860]);
    street([5180,5600],[5800,4380],[6020,2010],[5480,660]);
    for(let i=0;i<5;i++)stroke([[2020,cut-80+i*37],[2110,cut-80+i*37]],'#dfd5ac',6);
  }else{
    if(town){
      // Striped farmland follows irrigation canals to the south and east.
      for(let i=0;i<4;i++)for(let j=0;j<5;j++){
        const x=3020+i*610,y=2350+j*530;
        const color=['#9d9949','#b77e42','#76894f','#d0aa50'][(j+3*i)%4];
        ink(color,x,y,582,496);
        for(let k=12;k<480;k+=34)ink('#412a2039',x,y+k,582,11);
        ink('#876538',x,y+498,601,16);ink('#50a7a4',x,y+500,601,10);
      }
      for(let i=0;i<10;i++)stroke([[3080+i*29,1500],[3580+i*25,1240],[3890+i*42,850]],'#debb86',9);
      street([2920,3070],[3650,3070],[4230,3560],[6030,3560]);
      street([4200,720],[4210,last.y],[4230,3560],[4200,5240]);
      street([5660,1400],[5660,5200]);
    }
    if(port){
      for(const [x,y,w,h] of [[5450,0,1150,size],[0,5310,size,1290],[3620,0,910,1980],[2340,2760,440,1450],[3380,3180,1420,470]]){
        ink('#4a5954',x-42,y-42,w+84,h+84);ink('#eed78e',x-24,y-24,w+48,h+48);
        ink('#266879',x,y,w,h);
        for(let i=0;i<w*h/1700;i++)ink(i%3?'#5596a2':'#3c8195',x+rand()*(w-70),y+rand()*h,12+rand()*52,3);
      }
      for(let k=0;k<3;k++)stroke([[620+k*31,80],[620+k*31,4250],[950+k*31,5230]],'#535553',11);
    }
    for(const x of xs)street([x,north],[x,port?5150:5520]);
    for(const y of ys){
      if(y===cut)continue;
      if(port){street([0,y],[2180,y]);if(y>4000)street([2790,y],[5400,y]);}
      else street([0,y],[town?2990:size,y]);
    }
    if(city){
      street([0,710],[size,710]);street([0,5360],[size,5360]);
      street([1010,cut+560],[2270,cut+1120],[3040,cut+1690]);
    }
    street([0,cut],[port?3090:2900,cut],...(last?[[3890,last.y],[size,last.y]] as XY[]:[]));
  }
  for(const path of streets)stroke(path,city?'#32476a':port?'#bbbdb1':'#efd19a',166);
  for(const path of streets)stroke(path,city?'#171f31':town?'#887767':'#505963',126);
  for(const path of streets)stroke(path,city?'#69bac9':'#f6de99',5,[32,30]);
  const ground=(x:number,y:number)=>heights(r,x,y);
  function reserve(kind:string,x:number,y:number,radius:number,streetGap=71){
    if(port&&basin(x,y)||alpine&&channel(x,y)<310+radius)return false;
    const gap=clearance(x*UNIT,y*UNIT,radius*UNIT);
    if(gap<.98)return false;
    for(const path of streets)for(let i=1;i<path.length;i++){
      const [u,v]=path[i-1],dx=path[i][0]-u,dy=path[i][1]-v;
      const a=clamp(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy),0,1);
      if(Math.hypot(x-u-a*dx,y-v-a*dy)<radius+streetGap)return false;
    }
    if(sites.some(s=>Math.hypot(s.x-x*UNIT,s.z-y*UNIT)<s.radius+radius*UNIT))return false;
    sites.push({kind,x:x*UNIT,z:y*UNIT,radius:radius*UNIT,clearance:gap});
    c.fillStyle='#14192747';c.beginPath();c.ellipse(x+16,y+19,radius,radius*.82,.5,0,7);c.fill();
    return true;
  }
  // Parts are in track units and merged into the existing 20-unit culling cells.
  function plot(x:number,y:number){
    const g=group(x*UNIT,y*UNIT),h=ground(x,y);
    function block(color:string,u:number,v:number,z:number,w:number,d:number,height:number){
      return box(g,color,(x+u)*UNIT,(h+z)*UNIT,(y+v)*UNIT,w*UNIT,height*UNIT,d*UNIT);
    }
    function drum(color:string,u:number,v:number,z:number,radius:number,height:number){
      return cylinder(g,color,(x+u)*UNIT,(h+z)*UNIT,(y+v)*UNIT,radius*UNIT,height*UNIT);
    }
    function paint(color:string,u:number,v:number,z:number,w:number,d:number){
      return part(g,decal,color,(x+u)*UNIT,(h+z)*UNIT,(y+v)*UNIT,w*UNIT,1,d*UNIT);
    }
    return {block,drum,g,h,paint};
  }
  function cottage(x:number,y:number,big:boolean){
    const w=big?158:113,d=big?114:88,h=big?73:54;
    if(!reserve('cottage',x,y,big?104:82,49))return;
    const {block,paint}=plot(x,y);
    // Paving, paths and courtyard walls belong to the parcel, not the racetrack.
    ink(alpine?'#948e69':'#d59e62',x-w*.61,y-d*.7,w*1.22,d*1.4);
    ink('#f1d3a6',x-14,y+24,28,64);
    for(const sign of [-1,1])block(alpine?'#6d4d38':'#edb477',sign*(w/2+17),4,4,5,d+46,14);
    const tile=alpine?'#554142':['#ad4432','#d6693a','#288d94','#cc5932'][Math.floor(rand()*4)];
    block('#ddbc88',0,0,0,w+28,d+38,16);
    block(alpine?'#9b6547':'#ffe0ac',0,0,h*.45-8,w,d,h*1.1+16);
    for(const sign of [-1,1]){
      const roof=block(tile,0,sign*d*.26,h+8,w+16,d*.63,10);
      roof.rotation.x=sign*.43;
      for(const u of [-.39,-.23,-.07,.09,.25,.41]){
        paint(alpine?'#624834':'#e39366',w*u,sign*d*.26,h+15,2.8,d*.62).rotation.x=sign*.43;
      }
      for(const j of [-1,0,1])block('#28414d',j*w*.29,sign*(d*.5+1),h*.48,17,4,22);
      block('#edac78',0,sign*d*.54,h-8,w+12,6,5);
    }
    block('#f2a05f',0,0,h+14+d*.12,w+20,6,6);
    block('#f9d097',w*.31,-d*.21,h+18,16,17,34);
    if(big){
      block('#f0ead5',0,d*.61,45,w*.78,28,5);
      for(let k=-2;k<=2;k++)paint('#c8422e',k*24,d*.61,49,13,29);
    }
  }
  function pine(x:number,y:number,scale:number){
    if(!reserve('pine',x,y,scale*.36))return;
    const {block,g,h}=plot(x,y);block('#614529',0,0,scale*.23,10,10,scale*.58);
    const greens=rand()<.48?['#1e463d','#286553','#428063']:['#224640','#32705d','#6a925e'];
    for(let j=0;j<3;j++)part(g,cone,greens[j],x*UNIT,(h+scale*(.45+j*.23))*UNIT,y*UNIT,
      scale*(.36-j*.064)*UNIT,.66*scale*UNIT,scale*(.36-j*.064)*UNIT);
  }
  function crown(x:number,y:number){
    if(!reserve('grove',x,y,30))return;
    const {g,h}=plot(x,y);
    part(g,stone,rand()>.5?'#6f933d':'#496e3a',x*UNIT,(h+24)*UNIT,y*UNIT,.85,.79,.87);
  }
  if(town||alpine){
    for(const x of (town?[640,900,1336,2080,2490,2770]:[1080,1300,1830])){
      if(alpine){for(let i=-2;i<=2;i++)cottage(x,cut+285*i+143,i%2===0);}
      else for(const y of ys.slice(0,-1))for(const offset of [168,389]){
        if(x===2080&&y===cut-575||x===1336&&y===cut)continue;
        cottage(x,y+offset,offset===168&&rand()>.26);
      }
    }
  }
  if(town){
    for(let i=0;i<18;i++)for(let j=0;j<13;j++)crown(3275+i*96,2610+j*92);

    // A tiled bell tower and clock cupola mark the market square.
    for(const [x,y] of [[2080,cut-305],[1350,cut+286],[2570,cut+832]]){
      if(!reserve('bell tower',x,y,70))continue;
      const {block,drum,g,h}=plot(x,y);
      block('#f8d39a',0,0,72,78,78,148);block('#fef2cf',0,0,130,94,94,13);
      block('#25393b',0,0,103,80,34,31);drum('#168784',0,0,153,53,12);
      part(g,cone,'#32af9a',x*UNIT,(h+186)*UNIT,y*UNIT,1.2,1.6,1.2);
      for(let j=0;j<3;j++)block('#db864c',0,0,25+j*33,81,81,4);
    }
    for(let i=0;i<210;i++)crown(810+rand()*2030,1900+rand()*2650);
    for(const [x,y] of [[2060,cut+275],[1350,cut-286],[2080,cut+855]]){
      if(!reserve('fountain',x,y,60))continue;
      const {drum}=plot(x,y);
      drum('#ffcf8c',0,0,4,60,12);drum('#129d9b',0,0,12,49,6);
      drum('#c4f8e0',0,0,18,23,7);drum('#fdf3ca',0,0,33,9,34);
    }
  }
  if(alpine||town){
    const count=alpine?1800:620;
    for(let i=0;i<count;i++){
      const x=480+rand()*5520,y=310+rand()*5520;
      if(town&&y>2040&&x<4880)continue;
      if(alpine&&rand()<.74){pine(x,y,65+rand()*93);continue;}
      const a=35+rand()*99;
      if(!reserve('bluff',x,y,a))continue;
      const {g,h}=plot(x,y),n=alpine?2:3;
      for(let k=0;k<n;k++){
        const u=a*UNIT*(1-k*.18);
        const color=alpine?['#575350','#928473'][k]:['#a35336','#bc6340','#dc9255'][k];
        part(g,stone,color,x*UNIT,(h+a*(k*.39-.04))*UNIT,y*UNIT,u,a*UNIT*.46,u*.83,.62);
      }
    }
  }
  if(alpine){
    // The short mountain access road ends inside a covered depot.
    const depot=first.east;
    const {block}=plot(depot,cut);
    for(const v of [-1,1])block('#74513e',0,v*72,45,182,9,106);
    block('#353e48',0,0,104,201,165,12);
    for(let u=-80;u<=80;u+=40)block('#8e9694',u,0,113,8,166,6);
    // Exposed rock strata on both banks, interrupted only by bridge spans.
    for(let i=0;i<87;i++)for(const side of [-1,1]){
      const y=120+i*74,x=river(y)+side*(242+30*Math.sin(i*1.43)),top=elevation(r,x,y)-13;
      if(clearance(x*UNIT,y*UNIT,1.55)<.25)continue;
      const height=top+85;
      const g=group(x*UNIT,y*UNIT);
      for(const [k,color] of ['#464540','#695f54','#998675'].entries()){
        const a=(.95-.14*k)*(64+rand()*32);
        part(g,stone,color,x*UNIT,(-81+height*(.17+k*.24))*UNIT,y*UNIT,a*UNIT,height*.32*UNIT,2.16,i);
      }
    }
    // Viaduct piers and paired girders over the gorge, including its lower bend.
    for(let i=0;i<track.samples.length;i+=6){
      const p=track.samples[i],next=track.samples[(i+6)%track.samples.length];
      if(channel(p.x,p.y)>346)continue;
      const h=track.heightAt(p.x,p.y),g=group(p.x*UNIT,p.y*UNIT);
      if(i%12===0)box(g,'#7f7b73',p.x*UNIT,(h-99)*UNIT*.5,p.y*UNIT,1.3,(h+100)*UNIT,1.3);
      for(const side of [-1,1]){
        const dx=-Math.sin(p.heading)*side*(p.width/2+25),dy=Math.cos(p.heading)*side*(p.width/2+25);
        const len=Math.hypot(next.x-p.x,next.y-p.y);
        box(g,'#ae4129',(p.x+dx)*UNIT,(h-18)*UNIT,(p.y+dy)*UNIT,len*UNIT*1.24,.72,.16,-p.heading);
      }
    }
  }
  if(city){
    for(let i=0;i<xs.length-1;i++)for(const y of [cut-1670,...ys]){
      const x=xs[i]+(xs[i+1]-xs[i])*.5;
      for(const side of [-1,1]){
        const px=x+side*(xs[i+1]-xs[i])*.208,py=y+263;
        const w=123+rand()*36,d=158+rand()*42;
        if(!reserve('block',px,py,Math.hypot(w,d)*.5,52))continue;
        const {block,drum}=plot(px,py),level=3+Math.floor(rand()*6),h=level*27;
        const light=rand()>.5?'#24e2ff':'#ff4782';
        block('#233249',0,0,h/2-20,w,d,h+40);
        for(let j=0;j<level;j++)block(j===level-1?light:'#4c7290',0,0,j*27+17,w+4,d+4,j===level-1?5:8);
        block('#435270',0,0,h+3,w+13,d+13,9);
        block('#253047',0,0,h+8,w-10,d-10,6);
        block('#64718a',-24,40,h+17,64,78,14);
        for(const z of [20,58])drum('#27324a',-25,z,h+26,16,7);
        if(level>5){block('#dee6f2',43,-63,h+34,5,5,66);block('#ff635e',43,-63,h+68,10,10,10);}
        else for(let j=0;j<4;j++)block(light,j*21-33,-64,h+13,10,49,4);
      }
    }
    // Low market stalls keep sightlines clear at the junctions.
    for(let x=530;x<5850;x+=165)for(const y of [cut+112,cut-119,cut+1000,cut-760]){
      if(!reserve('market',x,y,69,39))continue;
      const {block,paint}=plot(x,y);
      block('#23384a',0,0,25,110,64,62);
      block(rand()>.5?'#fc9a4b':'#33b9bd',0,0,59,119,68,8);
      for(let k=-2;k<=2;k++)paint('#f2e7de',k*22,0,65,7,69);
    }
    for(const px of [1320,2040,4860,5580])for(let py=1080;py<=5180;py+=260){
      if(!reserve('storefront',px,py,81,52))continue;
      const {block}=plot(px,py);
      const color=rand()<.5?'#26f4d3':'#ff4091';
      block('#394565',0,0,43,108,122,112);
      block(color,0,0,97,118,130,10);
      block('#192441',0,0,105,104,118,8);
      for(const z of [-27,0,27])block(color,0,z,111,60,8,4);
    }
    for(let i=0;i<540;i++)crown(660+rand()*5060,560+rand()*4900);
  }
  if(port){
    for(const [x,y] of [[2560,3470],[4100,1250],[5840,3120],[4140,5550]]){
      const {block}=plot(x,y);
      const horizontal=y>5000;
      function deck(tint:string,u:number,v:number,z:number,w:number,d:number,height:number){
        block(tint,horizontal?v:u,horizontal?u:v,z,horizontal?d:w,horizontal?w:d,height);
      }
      deck('#193340',0,0,11,214,810,32);deck('#eae0b9',0,0,30,196,787,12);
      deck('#f9e4ba',0,300,78,167,122,78);deck('#366989',0,300,114,178,138,20);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++)deck(['#cd5933','#168b9a','#d3ac55'][(j+i)%3],j*59-59,i*150-291,54,52,125,39);
    }
    for(const x of [820,1280,1920,2600,3290,3820,4340,5080,5290])for(let y=770;y<5090;y+=222){
      if(!reserve('freight',x,y,97))continue;
      const {block,drum,paint}=plot(x,y);
      if(rand()<.28){
        drum('#5d7477',0,0,37,79,92);drum('#e7d4b8',0,0,85,80,8);drum('#5d6d72',0,0,95,15,16);
      }else for(const k of [-1,0,1]){
        const h=rand()>.5?40:76;
        block(['#c85136','#14658b','#d9a336','#318b85'][Math.floor(rand()*4)],k*52,0,h/2-5,48,114,h+10);
        for(let j=-1;j<2;j++)paint('#242c37',k*52,j*42,h+2,45,3);
      }
    }
    for(const x of [860,1960,3100,3820,4260,4880])for(const y of [720,1940,4500,4840]){
      if(!reserve('warehouse',x,y,150,55))continue;
      const {block}=plot(x,y);
      block('#4b6571',0,0,42,232,143,90);
      block('#a1b6b5',0,0,92,245,152,12);
      for(let i=-2;i<=2;i++){
        block('#28414b',42*i,0,101,25,117,5);
        block('#ffaf40',42*i,73,28,30,6,58);
      }
    }
    for(const [x,y] of [[2130,3110],[2160,3850],[3530,1290],[5340,1870],[5440,4050],[4410,5100],[3130,3500]]){
      if(clearance(x*UNIT,y*UNIT,2.1)<1.6)continue;
      const {block}=plot(x,y);
      for(const side of [-1,1])block('#eb982f',side*42,0,106,18,94,245);
      block('#ffb33e',80,0,226,300,38,20);block('#2b404f',-83,0,210,75,71,61);
      block('#2c4554',193,0,156,5,5,144);block('#f6c04c',193,0,84,37,19,11);
    }
  }
  for(let k=0;k<41000;k++)ink(k%2?'#00000013':'#ffffff13',rand()*size,rand()*size,3+rand()*6,3+rand()*5);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.userData.generated=true;
  const mat=new THREE.MeshBasicMaterial({map});
  // Split terrain into tiles for frustum culling on narrow screens.
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    const width=size/6,div=alpine&&i>=2&&i<=3?26:port?14:8;
    const geo=new THREE.PlaneGeometry(width*UNIT,width*UNIT,div,div);
    geo.rotateX(-Math.PI/2);const v=geo.attributes.position;
    for(let k=0;k<v.count;k++){
      const x=(i+.5)*width+v.getX(k)/UNIT,y=(j+.5)*width+v.getZ(k)/UNIT;
      v.setXYZ(k,x*UNIT,ground(x,y)*UNIT,y*UNIT);
      geo.attributes.uv.setXY(k,x/size,1-y/size);
    }
    const mesh=new THREE.Mesh(geo,mat);mesh.name='district';scene.add(mesh);
  }
}

export function crossingMarks(track:Track,j:Junction,group:(x:number,z:number)=>THREE.Group){
  // Extend the service street across both shoulders. Thin seams trace the
  // racing boundary where the full-height barrier breaks for cross traffic.
  const g=group(j.x*UNIT,j.y*UNIT);
  const stripe=(color:string,u:number,v:number,w:number,d:number,h=.11)=>{
    const x=j.x+u,y=j.y+v;
    const m=part(g,decal,color,x*UNIT,track.heightAt(x,y)*UNIT+h,y*UNIT,w*UNIT,1,d*UNIT);
    m.rotation.z=Math.atan((track.heightAt(x+w/2,y)-track.heightAt(x-w/2,y))/w);
    m.rotation.x=-Math.atan((track.heightAt(x,y+d/2)-track.heightAt(x,y-d/2))/d);
  };
  for(let i=-10;i<=10;i++){
    for(const side of [-1,1]){
      stripe('#f9e4b2',i*j.width/22,side*93,9,38);
      stripe('#fad390',side*(j.width/2+26),i*8,7,5);
    }
  }
  for(const sign of [-1,1]){
    for(let i=-4;i<=4;i++)stripe('#fff6ce',i*31,sign*126,28,6);
    for(const v of [-1,1]){
      const x=j.x+sign*(j.width*.5+54),y=j.y+v*100;
      box(g,'#1f2c32',x*UNIT,track.heightAt(x,y)*UNIT+.44,y*UNIT,.28,1.1,.28);
    }
  }
}
