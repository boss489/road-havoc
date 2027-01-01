import * as THREE from 'three';
import { bake, box, UNIT } from './models.ts';
import type { Race } from './race.ts';

// One mesh for the painted gates and one for the signal. Follow the actual
// crown and grade in short strips, so the signs stay on the wet road.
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
  if(start>0)stripe(paint,start+50,'#7affc8',10);
  stripe(paint,split,'#36cdff',22,id==='rail');
  stripe(paint,split+24,'#bef6ff',6,id==='rail');
  stripe(paint,end-18,'#78ffba',7);
  stripe(paint,end,'#ffffff',20,false,true);
  stripe(paint,end+18,'#78ffba',7);
  add(paint);
  const stop=run.stopLine(r);
  if(stop!==undefined)stripe(signal,stop,'#ffffff',18);
  const bar=stop===undefined?undefined:add(signal);
  return {root,update(){bar?.color.set(run.wait(r)>0?'#ffb827':'#56ff95');}};
}
