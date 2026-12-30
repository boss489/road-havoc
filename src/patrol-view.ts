import * as THREE from 'three';
import { bake, box, cylinder, matte, UNIT } from './models.ts';
import type { Patrol } from './patrol.ts';
import type { Race } from './race.ts';

// Model coordinates use the same longitudinal X / lateral Z as the physics.
function merged(parts:THREE.Group,material:THREE.Material=matte){
  const mesh=bake(parts,material);
  mesh.userData.ownedGeometry=true;
  if(material!==matte)material.userData.owned=true;
  mesh.scale.setScalar(UNIT);
  return mesh;
}
function lamp(){
  return new THREE.MeshBasicMaterial({toneMapped:false,transparent:true});
}
function interceptor(){
  const parts=new THREE.Group(),navy='#13213c',ivory='#f7ffff';
  box(parts,navy,0,8,0,82,13,40);
  box(parts,ivory,-1,12,0,53,9,41);
  box(parts,'#285773',-3,19,0,49,10,35);
  box(parts,ivory,-4,25,0,30,4,34);
  box(parts,navy,-6,27,0,8,3,32);
  for(const side of [-1,1]){
    for(const x of [-26,26])box(parts,'#12151e',x,6,side*19,14,12,5);
    box(parts,'#bafaff',40,13,side*12,4,6,12);
    box(parts,'#f02d39',-40,12,side*12,4,6,12);
    box(parts,'#1978ff',0,11,side*21,52,4,2);
    box(parts,ivory,31,16,side*6,5,3,15,-.65*side);
  }
  const car=merged(parts,matte.clone());
  car.material.transparent=true;
  const lights=[-1,1].map(side=>{
    const bars=new THREE.Group();
    box(bars,ivory,-6,31,side*10,14,7,19);
    box(bars,ivory,-6,34,side*10,10,2,14);
    box(bars,ivory,35,18,side*12,9,4,7);
    const light=merged(bars,lamp());light.scale.setScalar(1);
    light.castShadow=false;car.add(light);return light;
  });
  return {car,lights};
}
export function patrolView(race:Race,state:Patrol){
  const root=new THREE.Group(),p=state.site,road=race.track;
  const crossing=new THREE.Group(),paving=new THREE.Group(),beacons=new THREE.Group();
  const ground=(x:number,y:number)=>road.heightAt(x,y);
  const h=ground(p.x,p.y);
  const dz=(u:number,v:number)=>ground(p.x+u*Math.cos(p.heading)-v*Math.sin(p.heading),
    p.y+u*Math.sin(p.heading)+v*Math.cos(p.heading))-h;
  for(const side of [-1,1]){
    const curb=side*(p.width*.5+28);
    for(let i=-4;i<=4;i++){
      const x=i*44;
      box(paving,'#98a5ac',x,dz(x,curb)+2,curb,43,6,53);
      box(paving,i%2?'#fff2c7':'#e6962d',x,dz(x,curb)+5,curb-side*25,43,5,5);
    }
    for(const x of [-62,62]){
      const y=dz(x,curb);
      box(paving,'#142435',x,y+27,curb,6,50,6);
      box(paving,'#182337',x,y+53,curb,18,18,18);
      box(beacons,'white',x,y+55,curb,19,12,19);
    }
    for(let j=0;j<6;j++){
      const v=(j+.5)*side*(p.width/12);
      box(paving,'#fff9da',0,dz(0,v)+3,v,86,2,13);
      box(paving,'#ffd344',side*60,dz(side*60,v)+3,v,5,2,18);
    }
  }
  crossing.position.set(p.x*UNIT,h*UNIT,p.y*UNIT);crossing.rotation.y=-p.heading;
  const light=merged(beacons,lamp());light.castShadow=false;
  const path=merged(paving);path.castShadow=false;crossing.add(path,light);root.add(crossing);

  const walker=new THREE.Group(),coat=new THREE.Group();
  cylinder(coat,'#ff9525',0,20,0,10,17);
  cylinder(coat,'#fffcad',0,19,0,10.5,4);
  cylinder(coat,'#583323',0,31,0,7,8);
  cylinder(coat,'#ffdd27',0,36,2,10,5);
  for(const side of [-1,1])box(coat,'#f06928',10*side,20,0,5,13,7);
  const torso=merged(coat);walker.add(torso);
  const shoes=[-1,1].map(side=>{
    const shoe=new THREE.Group();
    box(shoe,'#152f55',side*5,7,0,8,14,10);
    const mesh=merged(shoe);walker.add(mesh);return mesh;
  });
  const {car,lights}=interceptor();root.add(walker,car);
  let previous='idle';
  function update(){
    const {unit:u,person,phase}=state;
    const siren=phase==='dispatch'&&previous!=='dispatch';previous=phase;
    crossing.visible=walker.visible=Math.abs(race.player.s-p.s)<2300;
    if(crossing.visible){
      (light.material as THREE.MeshBasicMaterial).color.set(state.signal?'#ffaf15':'#42fcac');
      const stride=state.walking?Math.sin(race.time*10):0;
      walker.position.set(person.x*UNIT,(ground(person.x,person.y)+6)*UNIT,person.y*UNIT);
      walker.rotation.y=-p.heading;
      torso.position.y=Math.abs(stride)*.045;
      shoes[0].position.z=stride*.16;shoes[1].position.z=-stride*.16;
    }
    car.visible=u.opacity>0;
    if(car.visible){
      const a=road.at(u.s-36),b=road.at(u.s+36);
      car.position.set(u.x*UNIT,(ground(u.x,u.y)+4)*UNIT,u.y*UNIT);
      car.rotation.set(0,-u.heading,Math.atan((ground(b.x,b.y)-ground(a.x,a.y))/72),'YXZ');
      const overlap=race.racers.some(r=>Math.hypot(r.body.x-u.x,r.body.y-u.y)<63);
      car.material.depthWrite=!overlap;car.material.opacity=u.opacity*(overlap ? .42 : 1);
      car.castShadow=!overlap;
      lights.forEach((l,i)=>{
        const bright=Math.sin(race.time*14)*(i?1:-1)>0;
        (l.material as THREE.MeshBasicMaterial).color.set(i?'#00acff':'#ff283d');
        l.material.opacity=u.opacity*(bright?1:.42);
      });
    }
    return siren;
  }
  return {root,update};
}
