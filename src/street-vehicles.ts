import * as THREE from 'three';
import {bake,box,UNIT} from './models.ts';
import type {Track} from './track.ts';
import {crossingNow,type Civilian} from './traffic.ts';

// Cab points along +X. Both bodies have the footprint used by barrierContact.
function model(bus:boolean){
  const g=new THREE.Group(),paint=bus?'#ffc332':'#41d5cf',glass='#183244';
  const l=bus?126:74,w=bus?47:37;
  function panel(color:string,x:number,y:number,z:number,a:number,b:number,d:number){
    box(g,color,x*UNIT,y*UNIT,z*UNIT,a*UNIT,b*UNIT,d*UNIT);
  }
  panel('#182433',0,3,0,l,5,w);
  panel(paint,0,10,0,l,13,w);
  for(const side of [-1,1]){
    for(const x of [-l*.32,l*.32])panel('#10161f',x,5,side*w*.47,14,10,5);
    panel('#fffbc7',l*.5,12,side*w*.32,3,5,9);
    panel('#ff3a21',-l*.5,11,side*w*.3,3,6,10);
    panel('#f9eadd',0,15,side*w*.5,l-4,4,2);
  }
  if(bus){
    panel(glass,0,26,0,l-1,17,w-1);
    for(let x=-55;x<=59;x+=16)panel('#353537',x,26,0,3,19,w);
    panel(paint,-4,37,0,l-9,6,w);
    panel('#ffedb0',-7,40,0,106,2,w-8);
    panel(glass,-25,42,0,33,3,23);
    for(let x=-39;x<-9;x+=5)panel('#788e93',x,44,0,2,2,20);
    panel('#f3af25',21,42,0,19,3,22);
    panel('#183244',21,44,0,14,1,16);
    panel('#ff8d18',61,36,0,5,4,45);
  }else{
    panel(glass,-3,20,0,48,9,32);
    panel('#bae6ed',14,24,0,7,2,26);
    panel('#21535f',-26,25,0,4,3,30);
    for(const z of [-17,17])panel('#b6e9ed',-6,21,z,3,10,2);
    panel('#17252e',-33,19,0,4,5,36);
    panel('#88d8db',-5,26,0,26,4,31);
    for(const z of [-12,12])panel('#effffc',31,17,z,9,2,6);
  }
  const body=bake(g);body.userData.ownedGeometry=true;return body;
}

export function roadUser(track:Track,c:Civilian){
  const root=new THREE.Group(),moving=new THREE.Group(),bus=model(true),car=model(false);
  moving.rotation.order='YXZ';moving.add(bus,car);root.add(moving);
  const lamps=new THREE.Group(),j=c.point;
  for(const u of [-1,1])for(const v of [-1,1]){
    const x=j.x+u*(j.width*.5+54),y=j.y+v*100;
    box(lamps,'#ffffff',x*UNIT,track.heightAt(x,y)*UNIT+1.1,y*UNIT,.42,.31,.42);
  }
  const material=new THREE.MeshBasicMaterial({toneMapped:false});
  const signal=bake(lamps,material);signal.userData.ownedGeometry=true;material.userData.owned=true;
  root.add(signal);
  function update(carrier:Civilian){
    const {x,y,visible,heading}=carrier;
    moving.visible=visible;bus.visible=carrier.bus;car.visible=!carrier.bus;
    const arrival=carrier.seconds;
    material.color.set(crossingNow(carrier)?'#ff3343':arrival>0&&arrival<=2.65?'#ffd52d':'#56ffaf');
    if(!visible)return;
    const h=track.heightAt(x,y),height=h+4-10*THREE.MathUtils.smoothstep(Math.abs(x-j.x),j.width*.5+30,j.width*.5+110);
    moving.position.set(x*UNIT,height*UNIT,y*UNIT);
    const slope=Math.atan((track.heightAt(x,y+25)-track.heightAt(x,y-25))/50);
    const pitch=Math.atan((track.heightAt(x+36,y)-track.heightAt(x-36,y))/72);
    const sign=Math.cos(heading);
    moving.rotation.set(-sign*slope,-heading,sign*pitch);
  }
  return {root,update};
}
