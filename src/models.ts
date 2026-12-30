import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarSpec } from './data.ts';

export const UNIT=.025;
const boxGeometry=new THREE.BoxGeometry(1,1,1);
const cylinderGeometry=new THREE.CylinderGeometry(1,1,1,16);
const sphereGeometry=new THREE.IcosahedronGeometry(1,1);
export const matte=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88});
export const paint=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.3,metalness:.25,clearcoat:.8,clearcoatRoughness:.2});
const illustrations=new Map<string,THREE.Texture>();
const pending=new Map<string,Promise<void>>();
const carFile=(id:string)=>`cars/${id==='bison'?'bulldog':id}.png`;

function setImage(texture:THREE.Texture,image:HTMLImageElement|HTMLCanvasElement){
  texture.image=image;
  for(const frame of illustrations.values())if(frame.source===texture.source)frame.needsUpdate=true;
}

function loadImage(file:string,texture:THREE.Texture){
  const request=new Promise<void>(resolve=>{
    new THREE.ImageLoader().load(`${import.meta.env.BASE_URL}assets/${file}`,image=>{
      setImage(texture,image);
      resolve();
    },undefined,()=>resolve());
  });
  pending.set(file,request.finally(()=>pending.delete(file)));
}

export function illustrationTexture(file:string,frame=0,columns=1){
  const key=`${file}:${frame}`;let texture=illustrations.get(key);
  if(!texture){
    let source=illustrations.get(file);
    if(!source){
      source=new THREE.Texture();
      source.colorSpace=THREE.SRGBColorSpace;source.anisotropy=16;illustrations.set(file,source);
      loadImage(file,source);
    }
    // Atlas frames share one pixel source and GPU upload on mobile.
    // Texture.clone() requests an upload immediately, even before its image exists.
    texture=new THREE.Texture();texture.source=source.source;texture.colorSpace=source.colorSpace;texture.anisotropy=source.anisotropy;
    if(source.image)texture.needsUpdate=true;
    texture.repeat.set((1-1/256)/columns,1);texture.offset.x=(frame+.5/256)/columns;
    illustrations.set(key,texture);
  }
  return texture;
}
function fallbackCar(color:string){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=512;
  const pen=canvas.getContext('2d')!;
  pen.scale(2,2);
  pen.fillStyle=color;pen.strokeStyle='#dce7ed';pen.lineWidth=4;
  pen.beginPath();pen.roundRect(9,6,110,244,24);pen.fill();pen.stroke();
  pen.fillStyle='#16232f';pen.fillRect(17,75,94,106);
  pen.fillStyle=color;pen.fillRect(25,110,78,49);
  for(const left of [18,84]){
    pen.fillStyle='#fff5bc';pen.fillRect(left,16,26,10);
    pen.fillStyle='#ff372a';pen.fillRect(left,230,26,10);
  }
  return canvas;
}

export async function prepareCars(cars:CarSpec[]){
  const files=new Map(cars.map(car=>[carFile(car.id),car.id==='bison'?'#eeeef0':car.color]));
  for(const file of files.keys()){
    const texture=illustrationTexture(file);
    if(!(texture.image instanceof HTMLImageElement)&&!pending.has(file))loadImage(file,texture);
  }
  const requests=Array.from(files.keys(),file=>pending.get(file)).filter(Boolean);
  if(!requests.length)return;
  let timer=0;
  await Promise.race([Promise.all(requests),new Promise<void>(resolve=>{timer=window.setTimeout(resolve,3000);})]);
  clearTimeout(timer);
  for(const [file,color] of files){
    const texture=illustrationTexture(file);
    if(!texture.image)setImage(texture,fallbackCar(color));
  }
}
export function part(group:THREE.Group,geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,x:number,y:number,z:number,sx:number,sy:number,sz:number,rotation=0){
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.rotation.y=rotation;group.add(mesh);return mesh;
}
export const box=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>part(g,boxGeometry,c,x,y,z,w,h,d,r);
export const cylinder=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,r:number,h:number)=>part(g,cylinderGeometry,c,x,y,z,r,h,r);
export const rock=(g:THREE.Group,c:THREE.ColorRepresentation,x:number,y:number,z:number,w:number,h:number,d:number)=>part(g,sphereGeometry,c,x,y,z,w,h,d);
export function bake(group:THREE.Group,material:THREE.Material=matte){
  const geometries:THREE.BufferGeometry[]=[];group.updateMatrixWorld(true);
  group.traverse(object=>{if(!(object instanceof THREE.Mesh))return;const geometry=(object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone());geometry.applyMatrix4(object.matrixWorld);const color=(object.material as THREE.MeshBasicMaterial).color,colors=new Float32Array(geometry.attributes.position.count*3);for(let i=0;i<colors.length;i+=3){colors[i]=color.r;colors[i+1]=color.g;colors[i+2]=color.b;}geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.deleteAttribute('uv');geometries.push(geometry);(object.material as THREE.Material).dispose();});
  const merged=mergeGeometries(geometries);for(const geo of geometries)geo.dispose();const mesh=new THREE.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
// Keep the painted cars in the same world plane, so camera rotation and jumps still work.
export function createCar(spec:CarSpec,color=spec.color,cosmetics:string[]=[]){
  const root=new THREE.Group(),w=spec.width*UNIT*1.25,l=spec.length*UNIT*1.1;
  root.rotation.order='YXZ';
  const material=new THREE.MeshBasicMaterial({map:illustrationTexture(carFile(spec.id)),color:color===spec.color?(spec.id==='bison'?'#858591':'#ffffff'):color,transparent:true,alphaTest:.04,side:THREE.DoubleSide,toneMapped:false});
  material.userData.owned=true;
  const car=new THREE.Mesh(new THREE.PlaneGeometry(w,l),material);car.rotation.x=-Math.PI/2;car.position.y=.22;car.name='painted-car';root.add(car);
  const trim=new THREE.Group();
  if(cosmetics.includes('stripe'))for(const side of [-1,1])box(trim,'#fff1ce',side*w*.15,.235,-l*.26,.055,.01,l*.28);
  if(cosmetics.includes('wing'))box(trim,'#172c35',0,.25,l*.37,w*1.12,.04,.16);
  if(cosmetics.includes('armor')||spec.id==='bison')for(const side of [-1,1])box(trim,'#8eaaa9',side*w*.49,.24,0,.07,.02,l*.6);
  if(cosmetics.includes('bumper')||spec.id==='bison')box(trim,'#c3d1c4',0,.24,-l*.48,w*1.08,.03,.1);
  if(cosmetics.includes('decal'))box(trim,'#fff5d9',0,.24,-l*.27,w*.25,.01,l*.1);
  if(cosmetics.includes('exhaust'))for(const side of [-1,1])box(trim,'#bacdcc',side*w*.28,.24,l*.5,.13,.03,.17);
  if(cosmetics.includes('wheels'))for(const side of [-1,1])for(const z of [-l*.3,l*.3])box(trim,'#e4c47e',side*w*.46,.24,z,.06,.02,.21);
  trim.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry=o.geometry.clone();o.material.userData.owned=true;o.material.toneMapped=false;}});root.add(trim);
  root.userData.wheels=[];return root;
}
