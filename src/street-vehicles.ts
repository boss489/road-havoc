import * as THREE from 'three';
import {bake,box,matte,UNIT} from './models.ts';
import type {Body} from './physics.ts';
import type {Track} from './track.ts';
import {crossingNow,type Civilian,type LaneCar} from './traffic.ts';

// Cab points along +X. Both bodies have the footprint used by barrierContact.
function model(bus:boolean,flow=0,kind?:LaneCar['route']['kind']){
  const g=new THREE.Group(),paint=kind==='utility'?'#ff7826':kind==='shuttle'?'#2686cd':kind==='pace'?'#fc406e':bus?'#ffc332':'#41d5cf',glass='#183244';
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
    panel(kind==='shuttle'?'#e1f7ff':'#ffedb0',-7,40,0,106,2,w-8);
    panel(glass,-25,42,0,33,3,23);
    for(let x=-39;x<-9;x+=5)panel('#788e93',x,44,0,2,2,20);
    panel('#f3af25',21,42,0,19,3,22);
    panel('#183244',21,44,0,14,1,16);
    panel('#ff8d18',61,36,0,5,4,45);
  }else if(kind==='utility'){
    panel(glass,6,21,0,33,12,35);
    panel('#fff2c4',6,27,0,26,3,34);
    panel('#303939',-23,17,0,25,4,30);
    for(const z of [-15,15])panel(paint,-23,20,z,26,7,4);
    for(const z of [-8,0,8])panel('#81949a',-22,19,z,22,2,2);
    panel('#ffb716',17,30,0,6,4,31);
  }else{
    if(kind==='pace'){
      panel('#171b34',-32,24,0,8,5,41);
      panel('#fff7ea',28,17,0,16,2,9);
    }
    panel(glass,-3,20,0,48,9,32);
    panel('#bae6ed',14,24,0,7,2,26);
    panel('#21535f',-26,25,0,4,3,30);
    for(const z of [-17,17])panel('#b6e9ed',-6,21,z,3,10,2);
    panel('#17252e',-33,19,0,4,5,36);
    panel(kind==='pace'?paint:'#88d8db',-5,26,0,26,4,31);
    for(const z of [-12,12])panel('#effffc',31,17,z,9,2,6);
  }
  if(flow){
    // Two bright chevrons on a dark roof patch point towards the cab.
    const top=bus?46:29;
    panel('#132739',0,top,0,35,2,30);
    for(const side of [-1,1])for(const x of [-8,6])
      box(g,flow<0?'#ffb044':'#8bffec',x*UNIT,(top+2)*UNIT,side*6*UNIT,16*UNIT,2*UNIT,5*UNIT,side*.85);
  }
  const material=flow?matte.clone():matte;
  if(flow){material.transparent=true;material.userData.owned=true;}
  const body=bake(g,material);body.userData.ownedGeometry=true;return body;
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

// One merged vehicle per stretch. The two headlight fans share one draw.
export function laneUser(track:Track,c:LaneCar){
  const root=model(c.bus,c.speed,c.route.kind),body=root.material as THREE.MeshStandardMaterial;
  root.rotation.order='YXZ';
  let light:THREE.MeshBasicMaterial|undefined;
  if(c.speed<0){
    const geometry=new THREE.BufferGeometry(),positions:number[]=[],colors:number[]=[];
    for(const side of [-1,1]){
      const x=c.length/2,z=c.width*.31*side;
      for(const [dx,dz,alpha] of [[0,-5,.98],[0,5,.98],[66,18,0],[0,-5,.98],[66,18,0],[66,-18,0]]){
        positions.push((x+dx)*UNIT,(dx?4:13)*UNIT,(z+dz)*UNIT);
        colors.push(1,.94,.62,alpha);
      }
    }
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
    light=new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending});
    const beams=new THREE.Mesh(geometry,light);
    beams.userData.ownedGeometry=light.userData.owned=true;root.add(beams);
  }
  function update(player:Body){
    root.visible=c.visible;
    if(!c.visible)return;
    const {x,y,heading}=c,dx=Math.cos(heading),dy=Math.sin(heading);
    const height=(u:number,v:number)=>track.heightAt(x+dx*u-dy*v,y+dy*u+dx*v);
    const half=c.length*.5;
    root.position.set(x*UNIT,(height(0,0)+3)*UNIT,y*UNIT);
    root.rotation.set(-Math.atan((height(0,20)-height(0,-20))/40),-heading,
      Math.atan((height(half,0)-height(-half,0))/c.length));
    // Keep the local car visible through a close pass, jump or shield contact.
    const rx=player.x-x,ry=player.y-y;
    const overlap=Math.abs(rx*dx+ry*dy)<(c.length+player.spec.length)*.5&&
      Math.abs(ry*dx-rx*dy)<(c.width+player.spec.width)*.5;
    root.renderOrder=overlap?-1:0;
    body.depthWrite=!overlap;
    body.opacity=c.opacity*(overlap ? .38 : 1);
    root.castShadow=c.active&&!overlap;
    if(light)light.opacity=body.opacity;
  }
  return {root,update};
}
