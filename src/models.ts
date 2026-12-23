import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CarSpec } from './data.ts';

export const UNIT=.025;
const boxGeometry=new THREE.BoxGeometry(1,1,1);
const cylinderGeometry=new THREE.CylinderGeometry(1,1,1,16);
const roundedGeometry=new RoundedBoxGeometry(1,1,1,2,.12);
const sphereGeometry=new THREE.IcosahedronGeometry(1,1);
export const matte=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88});
export const paint=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.3,metalness:.25,clearcoat:.8,clearcoatRoughness:.2});
const glazing=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.16,metalness:.55});
const rubber=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.08});
export function carReflections(renderer:THREE.WebGLRenderer){
  const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),texture=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
  paint.envMap=glazing.envMap=texture;paint.envMapIntensity=.25;glazing.envMapIntensity=.7;return texture;
}
export function part(group:THREE.Group,geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,x:number,y:number,z:number,sx:number,sy:number,sz:number,rotation=0){
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.rotation.y=rotation;group.add(mesh);return mesh;
}
export const box=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>part(g,boxGeometry,c,x,y,z,w,h,d,r);
export const cylinder=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,r:number,h:number)=>part(g,cylinderGeometry,c,x,y,z,r,h,r);
export const rock=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,w:number,h:number,d:number)=>part(g,sphereGeometry,c,x,y,z,w,h,d);
export function bake(group:THREE.Group,material=matte){
  const geometries:THREE.BufferGeometry[]=[];group.updateMatrixWorld(true);
  group.traverse(object=>{if(!(object instanceof THREE.Mesh))return;const geometry=(object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone());geometry.applyMatrix4(object.matrixWorld);const color=(object.material as THREE.MeshBasicMaterial).color,colors=new Float32Array(geometry.attributes.position.count*3);for(let i=0;i<colors.length;i+=3){colors[i]=color.r;colors[i+1]=color.g;colors[i+2]=color.b;}geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.deleteAttribute('uv');geometries.push(geometry);(object.material as THREE.Material).dispose();});
  const merged=mergeGeometries(geometries);for(const geo of geometries)geo.dispose();const mesh=new THREE.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
// The same original meshes are rendered in the garage and on the circuit.
export function createCar(spec:CarSpec,color=spec.color,cosmetics:string[]=[]){
  const root=new THREE.Group(),parts=new THREE.Group(),windows=new THREE.Group(),id=spec.id;
  const truck=['rhino','raptor'].includes(id),muscle=['bulldog','bison'].includes(id),hyper=['phantom','nightfall'].includes(id),electric=id==='volt';
  const w=spec.width*UNIT*1.15,l=spec.length*UNIT,base=truck?.42:.25,h=truck?.42:muscle?.3:.24;
  const dark='#14232c',glass='#163847',black='#11191f',ivory='#fff4dd';
  box(parts,dark,0,base-.12,0,w*.91,.17,l*.9);
  part(parts,roundedGeometry,color,0,base+h*.45,0,w,h,l*.89);
  part(parts,roundedGeometry,color,0,base+h*.25,-l*.42,w*.9,h*.7,l*.19);
  part(parts,roundedGeometry,color,0,base+h*.25,l*.42,w*.96,h*.75,l*.17);
  // +Z is the tail; a low hood, glazed cabin, and raised roof make every direction legible.
  const cabinZ=truck?-.2:hyper?.09:.11,cabinH=truck?.4:hyper?.19:.25;
  const cabinGeometry=new THREE.BoxGeometry(1,1,1),positions=cabinGeometry.attributes.position;
  for(let i=0;i<positions.count;i++)if(positions.getY(i)>0){positions.setX(i,positions.getX(i)*.83);positions.setZ(i,positions.getZ(i)*.62+.04);}cabinGeometry.computeVertexNormals();
  part(windows,cabinGeometry,glass,0,base+h+cabinH*.4,cabinZ,w*.82,cabinH,l*(truck?.42:.44));
  box(parts,color,0,base+h+cabinH*.88,cabinZ+.05,w*.69,.055,l*(truck?.26:hyper?.23:.27));
  // The windscreen reflection and bright header remain readable at racing distance.
  const screenZ=cabinZ-l*(truck?.15:.16),screenY=base+h+cabinH*.73;
  const highlight=box(windows,'#739da9',-.08,screenY,screenZ,w*.48,.012,.045);highlight.rotation.x=-.55;
  box(parts,ivory,0,base+h+cabinH*.91,cabinZ-l*(truck?.12:.125),w*.68,.022,.045);
  for(const side of [-1,1]){
    box(parts,color,side*w*.39,base+h+cabinH*.47,cabinZ+.09,.055,cabinH,.06);
    box(parts,color,side*w*.53,base+h+.05,-l*.12,.13,.09,.16);
    box(windows,'#82b4be',side*w*.535,base+h+.052,-l*.1,.11,.06,.018);
    box(parts,'#28383e',side*w*.505,base+h*.8,.13,.014,.018,l*.3);
    box(parts,'#e1e5d6',side*w*.51,base+h*.73,.22,.018,.025,.09);
    box(parts,black,side*w*.32,base+h*.55,-l*.51,w*.24,.105,.04);
    box(parts,ivory,side*w*.32,base+h*.58,-l*.535,w*.2,.045,.025);
    box(parts,black,side*w*.32,base+h*.55,l*.51,w*.28,.1,.045);
    box(parts,'#ff3b29',side*w*.32,base+h*.58,l*.536,w*.23,.04,.025);
    box(parts,dark,side*w*.51,base-.015,0,.08,.11,l*.65);
    const exhaust=cylinder(parts,'#b6c2ba',side*w*.26,base-.06,l*.51,.05,.13);exhaust.rotation.x=Math.PI/2;
  }
  box(parts,black,0,base+.01,-l*.515,w*.57,.12,.035);
  for(let i=-2;i<=2;i++)box(parts,'#55656c',i*w*.1,base+.01,-l*.539,.018,.08,.012);
  if(!truck){
    for(const side of [-1,1]){part(parts,roundedGeometry,color,side*w*.42,base+h*.62,-l*.29,w*.18,h*.5,l*.32);box(parts,black,side*w*.25,base+h*.97,-l*.32,w*.12,.018,l*.13);}
    box(parts,black,0,base-.13,-l*.47,w*.92,.045,l*.12);
  }
  if(muscle){box(parts,black,0,base+h*.99,-l*.29,w*.34,.06,l*.23);box(parts,ivory,-w*.18,base+h*.96,-l*.29,.08,.015,l*.26);box(parts,ivory,w*.18,base+h*.96,-l*.29,.08,.015,l*.26);}
  if(truck){box(parts,dark,0,base+h*.97,l*.32,w*.75,.06,l*.28);box(parts,'#c2c7bc',0,base-.03,-l*.56,w*1.1,.14,.12);for(const side of [-1,1])cylinder(parts,'#fff2cb',side*w*.3,base+h+cabinH+ .09,-l*.06,.09,.08).rotation.x=Math.PI/2;}
  if(id==='rhino'){box(parts,'#566249',0,base+h+cabinH+.1,.08,w*.88,.12,l*.5);box(parts,'#28362b',0,base+h*.9,l*.4,w*.65,.22,.22);}
  if(electric){box(parts,'#b7f6ee',0,base+h*.55,-l*.516,w*.75,.045,.04);box(parts,black,0,base+h+cabinH*.95,cabinZ,w*.67,.04,l*.19);}
  if(hyper||id==='drift'||cosmetics.includes('wing')){for(const side of [-1,1])box(parts,black,side*w*.34,base+h+.13,l*.4,.045,.3,.08);box(parts,black,0,base+h+.3,l*.4,w*1.14,.065,.22);}
  if(hyper){for(const side of [-1,1]){box(parts,black,side*w*.32,base+h*.98,l*.3,w*.15,.035,l*.17);box(parts,black,side*w*.31,base+.01,-l*.48,w*.38,.05,l*.14);}}
  if(!truck){for(let i=0;i<4;i++){box(parts,'#91a3a4',0,base+h+.015,l*(.26+i*.035),w*.44,.015,.018);box(parts,black,(i-1.5)*w*.19,base-.09,l*.51,.025,.12,.13);}}
  if(id==='viper'){for(const x of [-.16,.16]){box(parts,'#263b43',x,base+h*.98,-l*.32,.12,.016,l*.31);box(parts,ivory,x,base+h+cabinH*.99,cabinZ+.05,.095,.016,l*.26);}}
  if(id==='nightfall'){for(const side of [-1,1])box(parts,'#e7b4fb',side*w*.32,base+h*.99,-l*.31,w*.055,.018,l*.33);}
  if(id==='drift'||cosmetics.includes('stripe'))for(const x of [-.13,.13]){box(parts,ivory,x,base+h*.97,-l*.33,.075,.016,l*.3);box(parts,ivory,x,base+h+cabinH*.96,cabinZ,.075,.018,l*.24);}
  for(const side of [-1,1]){box(parts,ivory,side*(w*.502),base+h*.5,.12,.012,h*.65,.3);box(parts,dark,side*(w*.51),base+h*.5,.12,.014,h*.42,.06);}
  if(cosmetics.includes('armor'))for(const side of [-1,1])box(parts,'#7f9297',side*w*.54,base+.05,0,.09,.22,l*.57);
  if(cosmetics.includes('bumper')||id==='bison')box(parts,'#94a5a6',0,base,-l*.57,w*1.14,.16,.14);
  if(cosmetics.includes('decal'))box(parts,ivory,0,base+h*.98,-l*.32,w*.32,.02,l*.14);
  if(cosmetics.includes('exhaust'))for(const side of [-1,1])box(parts,'#bbc5ba',side*w*.3,base-.05,l*.58,.15,.1,.2);
  root.add(bake(parts,paint),bake(windows,glazing));cabinGeometry.dispose();
  const wheels:THREE.Group[]=[];
  for(const z of [-l*.31,l*.3])for(const side of [-1,1]){
    const group=new THREE.Group(),wheelParts=new THREE.Group();const radius=truck?.26:.20;
    cylinder(wheelParts,black,0,0,0,radius,.19).rotation.z=Math.PI/2;
    cylinder(wheelParts,cosmetics.includes('wheels')?'#e4c47e':'#bcc7c5',side*.101,0,0,radius*.63,.014).rotation.z=Math.PI/2;
    cylinder(wheelParts,'#37464e',side*.111,0,0,radius*.28,.018).rotation.z=Math.PI/2;
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5,spoke=box(wheelParts,cosmetics.includes('wheels')?'#ffe3a0':'#e4e9df',side*.12,Math.cos(a)*radius*.33,Math.sin(a)*radius*.33,.018,radius*.64,.026);spoke.rotation.x=a;}
    group.add(bake(wheelParts,rubber));group.position.set(side*w*.49,radius,z);root.add(group);wheels.push(group);
  }
  root.userData.wheels=wheels;return root;
}
