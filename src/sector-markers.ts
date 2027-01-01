import * as THREE from 'three';
import { bake, box, UNIT } from './models.ts';
import type { Race } from './race.ts';

// One mesh for the painted gates and one for the signal. Follow the actual
// crown and grade in short strips, so the signs follow the road surface.
export function sectorMarkers(r:Race){
  const run=r.cleanRun!,{start,split,end,id}=run.sector,track=r.track;
  const root=new THREE.Group(),paint=new THREE.Group(),signal=new THREE.Group();
  function stripe(group:THREE.Group,s:number,color:string,depth:number,leftOnly=false,checker=false){
    const p=track.at(s),size=p.width/16;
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
    const p=track.at(s),x=p.x-Math.sin(p.heading)*lane*p.width,y=p.y+Math.cos(p.heading)*lane*p.width;
    box(group,color,x,track.heightAt(x,y)+(angle?5:4),y,length,2,width,-p.heading-angle);
  }
  // A dotted line of arrowheads follows the inside of the snow bend.
  // On gravel the pairs span the lane where the speed check stays live.
  function chevron(s:number,lane:number,color:string){
    for(const side of [-1,1])mark(paint,s,lane+side*.044,color,44,10,-side*.82);
  }
  if(start>0)stripe(paint,start+50,'#7affc8',10);
  if(run.sector.id==='ice'){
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
  stripe(paint,end-18,'#78ffba',7);
  stripe(paint,end,'#ffffff',20,false,true);
  stripe(paint,end+18,'#78ffba',7);
  add(paint);
  const stop=run.stopLine(r);
  if(stop!==undefined)stripe(signal,stop,'#ffffff',18);
  const bar=signal.children.length?add(signal):undefined;
  function update(){
    const hold=id==='ice'?!run.split:run.wait(r)>0;
    bar?.color.set(hold?'#ffb827':'#56ff95');
  }
  update();
  return {root,update};
}
