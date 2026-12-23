import * as THREE from 'three';
import type { Item } from './data.ts';
import { ITEM_ART } from './item-art.ts';
import { box, cylinder, rock, part, bake, paint } from './models.ts';

const cone=new THREE.ConeGeometry(1,1,12),cube=new THREE.BoxGeometry(1,1,1),sphere=new THREE.IcosahedronGeometry(1,2);
const ringGeometry=new THREE.TorusGeometry(1,.025,6,64),arcGeometry=new THREE.TorusGeometry(1,.035,6,32,Math.PI*1.35);
const boltGeometry=new THREE.CylinderGeometry(1,1,1,5),plane=new THREE.PlaneGeometry(1,1);
export const glowTexture=(()=>{
  // Lazily uploaded; importing the geometry helpers is also safe in Node tests.
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,d=Math.hypot(x-31.5,y-31.5)/31.5;data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(Math.max(0,1-d)**2*255);}
  const t=new THREE.DataTexture(data,size,size);t.needsUpdate=true;return t;
})();

export function createItemModel(item:Item){
  const g=new THREE.Group(),color=ITEM_ART[item].color,ivory='#f5efd9',dark='#203843';
  function rocket(x=0,z=0,scale=1){
    const r=new THREE.Group();cylinder(r,ivory,0,0,0,.17,.85);part(r,cone,color,0,.6,0,.17,.4,.17);
    cylinder(r,dark,0,-.43,0,.19,.12);cylinder(r,color,0,.2,0,.176,.12);
    for(let i=0;i<4;i++){const fin=box(r,color,0,-.3,.2,.055,.3,.24);fin.rotation.y=i*Math.PI/2;fin.position.set(Math.sin(i*Math.PI/2)*.2,-.3,Math.cos(i*Math.PI/2)*.2);}
    r.position.set(x,0,z);r.scale.setScalar(scale);g.add(r);
  }
  if(item==='missile')rocket();
  if(item==='multi')for(const x of [-.35,0,.35])rocket(x,x===0?-.12:.1,.72);
  if(item==='gun'){
    box(g,dark,0,0,0,.7,.34,.44);box(g,color,0,.2,0,.55,.12,.32);
    for(const x of [-.2,.2]){const barrel=cylinder(g,'#a8b6b9',x,0,-.43,.09,.6);barrel.rotation.x=Math.PI/2;box(g,dark,x,0,-.76,.13,.13,.03);}
    box(g,ivory,0,-.28,.1,.2,.3,.2);
  }
  if(item==='mine'){
    cylinder(g,dark,0,-.1,0,.47,.2);cylinder(g,color,0,.03,0,.38,.1);cylinder(g,ivory,0,.12,0,.16,.08);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;box(g,dark,Math.cos(a)*.4,.1,Math.sin(a)*.4,.13,.16,.13);}
  }
  if(item==='oil'||item==='nitro'){
    cylinder(g,dark,0,-.36,0,.27,.08);cylinder(g,color,0,0,0,.25,.7);cylinder(g,ivory,0,.38,0,.17,.12);cylinder(g,dark,0,.5,0,.1,.12);
    box(g,ivory,0,0,-.252,.28,.3,.025);box(g,color,0,0,-.27,.08,.22,.025);
    if(item==='oil'){box(g,dark,.25,.47,0,.35,.1,.1);box(g,dark,-.28,.15,0,.08,.4,.12);}
    else{box(g,dark,0,.6,0,.38,.06,.06);box(g,ivory,0,.22,.25,.32,.06,.035);}
  }
  if(item==='repair'){
    box(g,color,0,0,0,.8,.58,.4);box(g,dark,0,.37,0,.36,.15,.18);box(g,ivory,0,.37,-.01,.2,.07,.2);
    for(const z of [-.21,.21]){box(g,ivory,0,0,z,.4,.12,.03);box(g,ivory,0,0,z,.12,.4,.03);}
  }
  if(item==='shield'||item==='armor'){
    const shield=new THREE.Shape();shield.moveTo(-.45,.4);shield.lineTo(0,.55);shield.lineTo(.45,.4);shield.lineTo(.38,-.2);shield.lineTo(0,-.55);shield.lineTo(-.38,-.2);shield.closePath();
    const geometry=new THREE.ExtrudeGeometry(shield,{depth:.12,bevelEnabled:true,bevelThickness:.035,bevelSize:.035,bevelSegments:1,steps:1});
    part(g,geometry,color,0,0,-.06,1,1,1);box(g,ivory,0,.1,-.11,.08,.55,.03);
    if(item==='armor')for(const x of [-.38,.38])box(g,dark,x,-.05,-.12,.18,.48,.08);
    const result=new THREE.Group();result.add(bake(g,paint));geometry.dispose();return result;
  }
  if(item==='emp'||item==='jammer'){
    box(g,dark,0,-.17,0,.64,.45,.4);box(g,color,0,-.12,-.22,.46,.22,.04);
    for(const x of [-.23,.23]){cylinder(g,ivory,x,.37,0,.035,.75);rock(g,color,x,.76,0,.09,.09,.09);}
    if(item==='emp')for(let i=0;i<3;i++)cylinder(g,color,0,.1+i*.16,0,.19,.06);
    else{box(g,ivory,0,-.13,-.25,.32,.035,.02);box(g,ivory,-.12,-.05,-.25,.035,.12,.02);}
  }
  if(item==='shock'){
    rock(g,dark,0,0,0,.34,.34,.34);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;part(g,cone,color,Math.cos(a)*.43,0,Math.sin(a)*.43,.14,.45,.14).quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(Math.cos(a),0,Math.sin(a)));}
    cylinder(g,ivory,0,.24,0,.18,.15);
  }
  if(item==='airstrike'){
    box(g,ivory,0,0,0,.18,.15,1.15);part(g,cone,color,0,0,-.69,.1,.3,.1).rotation.x=-Math.PI/2;
    box(g,color,0,0,.05,1.08,.075,.3);box(g,dark,0,.13,.4,.07,.3,.28);box(g,ivory,0,0,.45,.55,.07,.18);
  }
  if(item==='ram'){
    box(g,dark,0,0,0,1.05,.36,.28);for(const x of [-.36,0,.36]){box(g,color,x,.02,-.2,.16,.46,.22);part(g,cone,ivory,x,.02,-.4,.11,.32,.11).rotation.x=-Math.PI/2;}
  }
  const result=new THREE.Group();result.add(bake(g,paint));return result;
}

export function effectMesh(geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,opacity=1,additive=false){
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending});material.userData.owned=true;material.userData.opacity=opacity;
  return new THREE.Mesh(geometry,material);
}

export function createItemEffect(item:Item,type:string,heading:number,icon:THREE.Texture){
  const object=new THREE.Group(),color=ITEM_ART[item].color,ticks:((age:number)=>void)[]=[];
  const blast=type==='explosion',pickup=type==='pickup';
  function ring(radius:number,y:number,expansion:number,tint:THREE.ColorRepresentation=color){const r=effectMesh(ringGeometry,tint,.75);r.rotation.x=-Math.PI/2;r.position.y=y;object.add(r);ticks.push(t=>r.scale.setScalar(radius+t*expansion));return r;}
  function glow(size:number,opacity=.65){const m=effectMesh(plane,color,opacity,true);m.material.map=glowTexture;m.rotation.x=-Math.PI/2;m.position.y=.025;m.scale.setScalar(size);object.add(m);ticks.push(t=>m.scale.setScalar(size*(1+t)));return m;}
  function beam(a:THREE.Vector3,b:THREE.Vector3,width:number,tint:THREE.ColorRepresentation=color){const m=effectMesh(boltGeometry,tint,.9);m.position.copy(a).add(b).multiplyScalar(.5);m.scale.set(width,a.distanceTo(b),width);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());object.add(m);return m;}
  function burst(count:number,range:number){for(let i=0;i<count;i++){const a=i/count*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a),m=effectMesh(cube,i%3?color:'#fff5c5',.85);m.scale.set(.045,.045,.3);m.rotation.y=-a+Math.PI/2;object.add(m);ticks.push(t=>{m.position.set(dx*(.4+t*range),.15+Math.sin(Math.min(1,t)*Math.PI)*.4,dz*(.4+t*range));m.scale.z=.3+t*.6;});}}
  if(pickup){
    ring(.5,.05,1.5);burst(8,1.8);const material=new THREE.SpriteMaterial({map:icon,transparent:true,depthWrite:false});material.userData.owned=true;material.userData.opacity=1;const glyph=new THREE.Sprite(material);glyph.scale.set(.8,.8,1);object.add(glyph);ticks.push(t=>glyph.position.y=1+t*1.5);
  }else if(blast){
    glow(6);ring(.2,.05,5,'#ffe2a1');ring(.3,.12,3.4,'#ff7238');burst(16,5);
    for(let i=0;i<7;i++){const a=i*2.4,material=new THREE.SpriteMaterial({map:glowTexture,color:i%2?'#ff7f28':'#ffe8a3',transparent:true,opacity:.9,depthWrite:false,toneMapped:false});material.userData.owned=true;material.userData.opacity=.9;const fire=new THREE.Sprite(material);object.add(fire);ticks.push(t=>{fire.position.set(Math.cos(a)*t*1.7,.3+t*(i%3+1),Math.sin(a)*t*1.7);fire.scale.setScalar((1.2+Math.sin(Math.min(1,t*1.8)*Math.PI)*2)*(i===0?1.6:1));});}
  }else if(item==='emp'){
    glow(5);ring(.5,.12,6);ring(.4,.6,5,'#d9faff');
    for(let i=0;i<10;i++){const a=i*Math.PI/5;for(let j=0;j<4;j++){const r=.65+j*.5,angle=a+(j%2?.08:-.08);const m=beam(new THREE.Vector3(Math.cos(a-(j%2?.08:-.08))*r,.3+(j%2)*.15,Math.sin(a-(j%2?.08:-.08))*r),new THREE.Vector3(Math.cos(angle)*(r+.5),.3+((j+1)%2)*.15,Math.sin(angle)*(r+.5)),.018,'#65caff');const initial=m.position.clone(),length=m.scale.y;ticks.push(t=>{m.position.copy(initial).multiplyScalar(1+t*1.9);m.scale.y=length*(1+t*1.9);m.visible=Math.sin(t*47+i)>-.55;});}}
  }else if(item==='shock'){
    glow(4);ring(.6,.06,5);ring(.5,.18,3,'#fff3bf');burst(20,5);
    for(let i=0;i<8;i++){const a=i*Math.PI/4,m=effectMesh(cube,'#5d5344',1);m.scale.set(.16,.2,.18);object.add(m);ticks.push(t=>{m.position.set(Math.cos(a)*t*3,.1+Math.sin(Math.min(1,t)*Math.PI)*1.4,Math.sin(a)*t*3);m.rotation.set(t*6,i+t*4,t*3);});}
  }else if(item==='jammer'){
    glow(4);for(let i=0;i<5;i++){const arc=effectMesh(arcGeometry,i%2?'#e894ff':color,.8);arc.rotation.x=-Math.PI/2;object.add(arc);ticks.push(t=>{arc.position.y=.25+i*.35;arc.scale.setScalar(.4+i*.25+t*3);arc.rotation.z=i*1.7+t*4;});}
  }else if(item==='repair'){
    glow(3);ring(.9,.05,.3);for(let i=0;i<6;i++){const cross=new THREE.Group();for(let j=0;j<2;j++){const bar=effectMesh(cube,'#7aff9c',.95);bar.scale.set(j?.09:.36,j?.36:.09,.07);cross.add(bar);}object.add(cross);ticks.push(t=>{const a=i*Math.PI/3+t*1.5;cross.position.set(Math.cos(a)*.85,.35+(t+i*.13)%1.1,Math.sin(a)*.85);cross.quaternion.copy(object.userData.cameraQuaternion??cross.quaternion);});}
  }else if(item==='shield'){
    glow(3);for(let i=0;i<3;i++){const arc=effectMesh(arcGeometry,'#5aeeff',.7);arc.position.y=.65;arc.scale.set(1.2,1.5,1.2);object.add(arc);ticks.push(t=>arc.rotation.set(i*Math.PI/3,t*2+i,Math.PI/3));}
  }else if(item==='armor'){
    ring(1.3,.05,-.3);for(const side of [-1,1])for(let j=0;j<3;j++){const plate=effectMesh(cube,'#d6e993',.8);plate.scale.set(.07,.4,.32);object.add(plate);ticks.push(t=>plate.position.set(side*(.7+Math.max(0,.4-t)*2),.45,(j-1)*.5));}
  }else if(item==='nitro'||item==='ram'){
    object.rotation.y=-heading-Math.PI/2;glow(3);for(const side of [-1,1])for(let j=0;j<3;j++){const streak=effectMesh(cone,j%2?color:'#ecffeb',.8);streak.rotation.x=item==='nitro'?Math.PI/2:-Math.PI/2;object.add(streak);ticks.push(t=>{streak.position.set(side*(item==='nitro'?.28:.8),.3,item==='nitro'?1.1+j*.48+t:-1.2-j*.48-t);streak.scale.set(.12,.6+t*1.5,.12);});}
  }else if(item==='gun'||item==='missile'||item==='multi'){
    object.rotation.y=-heading-Math.PI/2;for(let i=0;i<(item==='multi'?3:2);i++){const flash=effectMesh(cone,i%2?color:'#fff5cb',.9,true);flash.rotation.x=-Math.PI/2;flash.position.set((i-(item==='multi'?1:.5))*.4,.45,-1.4);object.add(flash);ticks.push(t=>{flash.scale.set(.18*(1-t*.7),.5+Math.sin(t*32)**2*.4,.18);flash.visible=t<.55;});}burst(item==='multi'?9:5,2);
  }else if(item==='mine'){
    ring(.45,.06,1);for(let i=0;i<4;i++){const a=i*Math.PI/2;const tick=effectMesh(cube,color,.9,true);tick.scale.set(.25,.025,.09);tick.position.set(Math.cos(a)*.7,.05,Math.sin(a)*.7);tick.rotation.y=-a;object.add(tick);}
  }else if(item==='oil'){
    for(let i=0;i<8;i++){const a=i*Math.PI/4,drop=effectMesh(sphere,i%2?'#ad9ae5':'#486b86',.7);object.add(drop);ticks.push(t=>{drop.position.set(Math.cos(a)*t*1.6,.2+Math.sin(Math.min(1,t)*Math.PI)*.5,Math.sin(a)*t*1.2);drop.scale.set(.12,.2*(1-t)+.03,.12);});}
  }else if(item==='airstrike'){
    ring(.65,.07,.3);for(let i=0;i<4;i++){const a=i*Math.PI/2;beam(new THREE.Vector3(Math.cos(a)*.9,.05,Math.sin(a)*.9),new THREE.Vector3(Math.cos(a)*1.4,.05,Math.sin(a)*1.4),.035);}
    const column=effectMesh(plane,color,.35,true);column.material.map=glowTexture;column.position.y=2;column.scale.set(1,5,1);object.add(column);ticks.push(t=>column.rotation.y=t*2);
  }
  return {object,animate(age:number){
    for(const tick of ticks)tick(age);
    object.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Sprite)o.material.opacity=(o.material.userData.opacity??1)*Math.max(0,1-age/1.1);});
  }};
}
