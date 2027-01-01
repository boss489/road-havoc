import * as THREE from 'three';
import { bake, box, UNIT } from './models.ts';
import { sectorPoint } from './sector-geometry.ts';
import type { Race } from './race.ts';

// One mesh for the painted gates and one for the signal. Follow the actual
// crown and grade in short strips, so the signs follow the road surface.
export function sectorMarkers(r:Race){
  const run=r.sprint!,{start,split,end,id}=run.sector,track=r.track;
  const point=(d:number)=>sectorPoint(track,run.sector,d);
  const root=new THREE.Group(),paint=new THREE.Group(),signal=new THREE.Group();
  function stripe(group:THREE.Group,s:number,color:string,depth:number,leftOnly=false,checker=false){
    const p=point(s),size=p.width/16;
    for(let i=0;i<(leftOnly?8:16);i++){
      const offset=(i-7.5)*size,x=p.x-Math.sin(p.heading)*offset,y=p.y+Math.cos(p.heading)*offset;
      box(group,checker&&i%2?'#142235':color,x,track.heightAt(x,y)+4,y,depth,2,size+.25,-p.heading);
    }
  }
  function add(group:THREE.Group){
    const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    material.userData.owned=true;
    const mesh=bake(group,material);
    mesh.userData.ownedGeometry=true;mesh.scale.setScalar(UNIT);mesh.castShadow=false;
    root.add(mesh);
    return material;
  }
  function mark(group:THREE.Group,s:number,lane:number,color:string,length:number,width:number,angle=0){
    const p=point(s),x=p.x-Math.sin(p.heading)*lane*p.width,y=p.y+Math.cos(p.heading)*lane*p.width;
    box(group,color,x,track.heightAt(x,y)+(angle?5:4),y,length,2,width,-p.heading-angle);
  }
  // A dotted line of arrowheads follows the inside of the snow bend.
  // On gravel the pairs span the lane where the speed check stays live.
  function chevron(s:number,lane:number,color:string){
    for(const side of [-1,1])mark(paint,s,lane+side*.044,color,44,10,-side*.82);
  }
  if(start>0)stripe(paint,start+50,'#7affc8',10);
  if(run.sector.id==='apex'){
    const {min,max}=run.sector,lane=(min+max)/2/point(split).width;
    mark(paint,split,lane,'#67ffca',36,max-min);
    mark(paint,split+23,lane,'#ffffff',6,max-min);
    for(let d=split-420;d<split-30;d+=95)chevron(d,lane,'#67ffca');
  }else if(id==='pulse'||id==='dock'){
    const color=id==='pulse'?'#37d9ff':'#ffbf41';
    stripe(paint,split,color,22);
    stripe(paint,split+24,'#ffffff',6);
    for(let d=split-480;d<split-40;d+=100){
      for(const side of [-.28,.28]){
        if(id==='pulse')chevron(d,side,color);
        else mark(paint,d,side,color,12,80);
      }
    }
  }else if(run.sector.id==='convoy'){
    const {inner,outer}=run.sector;
    for(let d=start+300;d<split-50;d+=110)chevron(d,-(inner+outer)/2/point(d).width,'#37d9ff');
    stripe(paint,split,'#37d9ff',14);
    for(let d=split+135;d<end-50;d+=105)chevron(d,(inner+outer)/2/point(d).width,'#71ffc8');
    mark(paint,end,(inner+outer)/2/point(end).width,'#71ffc8',30,outer-inner);
  }else if(run.sector.id==='magma'){
    const {safeInner,safeOuter,finishHalf}=run.sector;
    for(let d=split-620;d<split+180;d+=100)chevron(d,-(safeInner+safeOuter)/2/point(d).width,'#71ffc8');
    const lane=-(safeInner+safeOuter)/2/point(split).width;
    mark(paint,split,lane,'#71ffc8',20,safeOuter-safeInner);
    for(let d=end-260;d<end;d+=60)for(const side of [-1,1])mark(paint,d,side*finishHalf/point(d).width,'#a1ffdc',52,7);
    mark(paint,end,0,'#71ffc8',28,finishHalf*2);
  }else if(run.sector.id==='jump'){
    const {boostStart,boostEnd,zoneEnd,halfWidth}=run.sector;
    for(let s=boostStart;s<=boostEnd;s+=40){
      for(const side of [-1,1])mark(paint,s,side*.12,'#42ddff',39,12,-side*.65);
    }
    const edge=halfWidth/point(split).width;
    for(const side of [-1,1]){
      mark(signal,(split+zoneEnd)/2,side*edge,'#fff',zoneEnd-split,8);
      for(let s=zoneEnd+20;s<end;s+=40)mark(paint,s,side*edge,'#f5fffc',39,6);
    }
    for(const s of [split,zoneEnd])mark(signal,s,0,'#fff',9,halfWidth*2+8);
    for(const angle of [-.7,.7])mark(signal,(split+zoneEnd)/2,0,'#fff',42,8,angle);
  }else if(run.sector.id==='slalom'){
    const {gates,inner,outer}=run.sector;
    for(const {s,side} of gates){
      const p=point(s),lane=side*(inner+outer)/2/p.width;
      mark(paint,s,lane,'#37d9ff',23,outer-inner);
      mark(paint,s+18,lane,'#dcfbff',6,outer-inner);
      for(const offset of [inner-6,outer+6]){
        const x=p.x-Math.sin(p.heading)*side*offset,y=p.y+Math.cos(p.heading)*side*offset;
        const base=track.heightAt(x,y);
        for(let i=0;i<4;i++)box(paint,i%2?'#52e6ff':'#093a5b',x,base+6+i*12,y,13,12,12,-p.heading);
      }
      for(let d=s-250;d<s-35;d+=85)chevron(d,lane,'#57e5ff');
    }
  }else if(run.sector.id==='ice'){
    const {zoneEnd,halfWidth}=run.sector;
    for(const gate of [split,zoneEnd])stripe(signal,gate,'#fff',15);
    for(let s=split+20;s<zoneEnd;s+=40)for(const side of [-1,1]){
      mark(signal,s,side*halfWidth,'#fff',39,18);
      mark(paint,s,side*halfWidth,'#253953',14,19,.45);
    }
    for(const side of [-1,1])mark(signal,(split+zoneEnd)/2,side*.055,'#fff',70,18);
  }else{
    stripe(paint,split,'#36cdff',22,id==='rail');
    stripe(paint,split+24,'#bef6ff',6,id==='rail');
  }
  if(id==='shuttle')for(let s=start+300;s<end-110;s+=150)chevron(s,-.24,'#1263a9');
  if(id==='gravel'){
    for(let s=5220;s<5800;s+=100)chevron(s,.22,'#ffcc54');
    for(let s=split+100;s<end-60;s+=135){
      for(const lane of [-.3,.3])chevron(s,lane,'#abffdf');
    }
  }
  if(id!=='magma'&&id!=='convoy'){
    stripe(paint,end-18,'#78ffba',7);
    stripe(paint,end,'#ffffff',20,false,true);
    stripe(paint,end+18,'#78ffba',7);
  }
  add(paint);
  const stop=r.cleanRun?.stopLine(r);
  if(stop!==undefined)stripe(signal,stop,'#ffffff',18);
  const bar=signal.children.length?add(signal):undefined;
  function update(){
    const hold=id==='ice'||id==='jump'?!run.split:(r.cleanRun?.wait(r)??0)>0;
    bar?.color.set(hold?'#ffb827':'#56ff95');
  }
  update();
  return {root,update};
}
