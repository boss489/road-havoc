import * as THREE from 'three';
import { track as defaultTrack, type Track } from './track.ts';
import {districts,crossingMarks} from './districts.ts';
import {buildOpenWorld,hasOpenWorld} from './open-world.ts';
import { crosswalkAt } from './patrol.ts';
import {junctions,hasDistrict} from './traffic.ts';
import {lavaField,volcanicOutcrop,cinders} from './magma.ts';
import { CIRCUITS, MAGMA_RIFT } from './circuits.ts';
import { slopeAt,surfaces,type Surface } from './terrain.ts';
import { rng } from './data.ts';
import { UNIT, box, cylinder, rock, part, bake, illustrationTexture } from './models.ts';

export function canvasTexture(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){const c=document.createElement('canvas');c.width=width;c.height=height;draw(c.getContext('2d')!);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.userData.generated=true;return t;}
export function labelTexture(text:string,background='#153a43',color='#fff4df'){
  return canvasTexture(512,128,c=>{c.fillStyle=background;c.fillRect(0,0,512,128);c.fillStyle=color;c.font='900 58px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,67,480);});
}
function ribbon(points:Track['samples'],offset:number,width:number,height:number,material:THREE.Material,road=defaultTrack,fit=false){
  const positions:number[]=[],uv:number[]=[],index:number[]=[],columns=(fit?!offset:width>100)?12:1;
  for(const p of points)for(let j=0;j<=columns;j++){
    const edge=fit&&offset?offset*(p.width/2-7):offset;
    const span=fit&&!offset?p.width+width:width;
    const d=edge+(j/columns-.5)*span,x=p.x-Math.sin(p.heading)*d,z=p.y+Math.cos(p.heading)*d;
    positions.push(x*UNIT,height+road.heightAt(x,z)*UNIT,z*UNIT);if(fit)uv.push(j/columns,p.s/340);else uv.push(x*UNIT*.16,z*UNIT*.16);
  }
  for(let i=0;i<points.length-1;i++)for(let j=0;j<columns;j++){const a=i*(columns+1)+j,b=a+columns+1;index.push(a,a+1,b,a+1,b+1,b);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;return mesh;
}
// A bounding circle includes every corner, even after a stand or building is rotated.
export function roadClearance(x:number,z:number,radius=0,track=defaultTrack){
  let clearance=Infinity;
  for(const route of [track.samples,track.shortcut])for(let i=0;i<route.length-(route===track.shortcut?1:0);i++){
    const a=route[i],b=route[(i+1)%route.length],dx=(b.x-a.x)*UNIT,dz=(b.y-a.y)*UNIT;
    const t=Math.max(0,Math.min(1,((x-a.x*UNIT)*dx+(z-a.y*UNIT)*dz)/(dx*dx+dz*dz)));
    clearance=Math.min(clearance,Math.hypot(x-a.x*UNIT-t*dx,z-a.y*UNIT-t*dz)-Math.max(a.width,b.width)*UNIT/2-radius);
  }
  return clearance;
}
const track=defaultTrack;
export const grandstandSites=[[.035,1],[.31,-1],[.69,1]].map(([fraction,side])=>{
  const p=track.at(fraction*track.length),d=(p.width*UNIT/2+6.2)*side;
  return {x:p.x*UNIT-Math.sin(p.heading)*d,z:p.y*UNIT+Math.cos(p.heading)*d,rotation:-p.heading-side*Math.PI/2,radius:3.8};
});
export function buildWorld(scene:THREE.Object3D,track=defaultTrack){
  delete scene.userData.openWorld;
  if(track.region!==0){buildRegionalWorld(scene,track);return;}
  const random=rng(7128),sections=new Map<string,THREE.Group>();
  const scenery:{kind:string;x:number;z:number;radius:number;clearance:number}[]=[];scene.userData.scenery=scenery;
  function clearSite(kind:string,x:number,z:number,radius:number,margin=.6){const clearance=roadClearance(x,z,radius);if(clearance<margin)return false;scenery.push({kind,x,z,radius,clearance});return true;}
  const vacant=(x:number,z:number,radius:number)=>scenery.every(s=>Math.hypot(s.x-x,s.z-z)>s.radius+radius+.2);
  function group(x:number,z:number){const key=Math.floor(x/20)+','+Math.floor(z/20);let g=sections.get(key);if(!g){g=new THREE.Group();sections.set(key,g);}return g;}
  const groundTexture=canvasTexture(2048,2048,c=>{
    c.fillStyle='#87946b';c.fillRect(0,0,2048,2048);c.save();c.scale(2048/230,2048/230);c.translate(25,30);
    function district(color:string,points:number[][]){c.fillStyle=color;c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.closePath();c.fill();}
    district('#799269',[[52,18],[91,16],[103,40],[98,67],[72,72],[48,48]]);
    district('#92968b',[[95,34],[145,31],[151,81],[136,111],[112,111],[98,85]]);
    district('#a5a28d',[[52,106],[91,96],[125,110],[134,143],[65,147],[40,133]]);
    c.fillStyle='#c7b78c';c.fillRect(28,-30,7,230);c.fillStyle='#b8af96';c.fillRect(42,87,14,43);
    // Large district colors sit beneath the road; paving lines stay on the verges.
    c.strokeStyle='#e0d4b54d';c.lineWidth=.06;
    for(const [x,z,w,h] of [[42,87,14,43],[98,46,45,61],[54,109,72,30]]){
      for(let px=x;px<x+w;px+=2){c.beginPath();c.moveTo(px,z);c.lineTo(px,z+h);c.stroke();}
      for(let pz=z;pz<z+h;pz+=2){c.beginPath();c.moveTo(x,pz);c.lineTo(x+w,pz);c.stroke();}
    }
    c.restore();
  });groundTexture.anisotropy=16;groundTexture.name='painted-district-ground';
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,230),new THREE.MeshBasicMaterial({map:groundTexture,toneMapped:false}));ground.rotation.x=-Math.PI/2;ground.position.set(90,-.08,85);ground.receiveShadow=true;scene.add(ground);
  const grain=canvasTexture(512,512,c=>{for(let i=0;i<45000;i++){c.fillStyle=i%2?'#e6dbb62b':'#244c3a20';c.fillRect(random()*512,random()*512,1+random()*2,1+random()*2);}});grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(32,32);grain.anisotropy=16;
  const groundGrain=new THREE.Mesh(new THREE.PlaneGeometry(230,230),new THREE.MeshBasicMaterial({map:grain,transparent:true,depthWrite:false,toneMapped:false}));groundGrain.rotation.x=-Math.PI/2;groundGrain.position.set(90,-.075,85);scene.add(groundGrain);
  const coast=Array.from({length:131},(_,i)=>{const z=i*1.8-25;return {...track.samples[0],x:(29+Math.sin(z*.07)*.9)/UNIT,y:z/UNIT,heading:Math.PI/2};});
  const waterShape=new THREE.Shape();waterShape.moveTo(-130,25);for(const p of coast)waterShape.lineTo(p.x*UNIT,-p.y*UNIT);waterShape.lineTo(-130,-210);waterShape.closePath();
  const water=canvasTexture(512,512,c=>{c.fillStyle='#276d73';c.fillRect(0,0,512,512);c.strokeStyle='#8ac1ae24';c.lineWidth=1;for(let y=0;y<512;y+=32){c.beginPath();c.moveTo(0,y);c.bezierCurveTo(160,y-10,350,y+10,512,y);c.stroke();}});water.wrapS=water.wrapT=THREE.RepeatWrapping;water.repeat.set(.05,.05);
  const ocean=new THREE.Mesh(new THREE.ShapeGeometry(waterShape),new THREE.MeshBasicMaterial({map:water,toneMapped:false}));ocean.rotation.x=-Math.PI/2;ocean.position.y=-.04;scene.add(ocean);
  scene.add(ribbon(coast,0,55,-.02,new THREE.MeshBasicMaterial({color:'#c6b995',side:THREE.DoubleSide,toneMapped:false})),ribbon(coast,22,10,-.01,new THREE.MeshBasicMaterial({color:'#6ca8a1',side:THREE.DoubleSide,toneMapped:false})));
  const paving=canvasTexture(256,256,c=>{c.fillStyle='#c3b79a';c.fillRect(0,0,256,256);c.strokeStyle='#8b89737a';c.lineWidth=2;for(let y=0;y<=256;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke();for(let x=(y%64?16:0);x<256;x+=64){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+32);c.stroke();}}});paving.wrapS=paving.wrapT=THREE.RepeatWrapping;paving.anisotropy=16;
  const pavingMat=new THREE.MeshBasicMaterial({map:paving,side:THREE.DoubleSide,toneMapped:false});
  for(let i=0;i<track.samples.length;i+=12){const slice=track.samples.slice(i,Math.min(track.samples.length,i+13)),p=slice[0];if(slice.length<2)continue;for(const side of [-1,1])scene.add(ribbon(slice,side*(p.width/2+66),64,-.015,pavingMat));}
  const boardwalk=canvasTexture(256,256,c=>{c.fillStyle='#ac966e';c.fillRect(0,0,256,256);for(let y=0;y<256;y+=16){c.fillStyle=y%32?'#cfb68b':'#bca078';c.fillRect(0,y,256,14);c.fillStyle='#635f4c';c.fillRect(14,y+4,2,2);c.fillRect(240,y+4,2,2);}});boardwalk.wrapS=boardwalk.wrapT=THREE.RepeatWrapping;boardwalk.anisotropy=16;
  const boardwalkMat=new THREE.MeshBasicMaterial({map:boardwalk,toneMapped:false});
  function pavingRect(x:number,z:number,w:number,h:number,material:THREE.Material){const geometry=new THREE.PlaneGeometry(w,h),uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w*.5,uv.getY(i)*h*.5);const mesh=new THREE.Mesh(geometry,material);mesh.rotation.x=-Math.PI/2;mesh.position.set(x,-.008,z);scene.add(mesh);}
  pavingRect(33.5,76,1.4,116,boardwalkMat);
  for(const z of [35,68,102])pavingRect(25.4,z,7.2,1.15,boardwalkMat);
  const asphalt=canvasTexture(1024,1024,c=>{
    c.fillStyle='#3a4242';c.fillRect(0,0,1024,1024);
    for(let i=0;i<90000;i++){const size=1+random()*4;c.fillStyle=['#c7c6b91b','#151d2835','#7c858a35'][i%3];c.fillRect(random()*1024,random()*1024,size,size*.65);}
    // Broad, faint resurfacing seams survive mipmaps without covering the racing line.
    c.strokeStyle='#202b3438';c.lineWidth=3;c.beginPath();c.moveTo(0,570);c.lineTo(320,563);c.lineTo(640,577);c.lineTo(1024,570);c.stroke();
  });asphalt.name='asphalt-aggregate';asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;asphalt.anisotropy=16;
  const roadMat=new THREE.MeshStandardMaterial({map:asphalt,roughness:.92,side:THREE.DoubleSide});
  const gravelTexture=canvasTexture(512,512,c=>{c.fillStyle='#b7aa8b';c.fillRect(0,0,512,512);for(let i=0;i<14000;i++){c.fillStyle=i%2?'#ede0bd80':'#615e4c60';const size=1+random()*5;c.fillRect(random()*512,random()*512,size,size*.7);}});gravelTexture.wrapS=gravelTexture.wrapT=THREE.RepeatWrapping;gravelTexture.anisotropy=16;
  const gravel=new THREE.MeshBasicMaterial({map:gravelTexture,side:THREE.DoubleSide,toneMapped:false});const lineMat=new THREE.MeshStandardMaterial({color:'#fff5da',roughness:.85,side:THREE.DoubleSide});
  addRoadMarks(scene,track);
  const points=[...track.samples,track.samples[0]];
  // Curbs follow the varying road width; barriers share their geometry with physics.
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],mid=(a.width+b.width)/2;
    if(i===0||i%12===0){const slice=points.slice(i,Math.min(points.length,i+13));if(slice.length<2)continue;const width=slice.reduce((s,p)=>s+p.width,0)/slice.length;scene.add(ribbon(slice,0,width+54,.0,gravel));scene.add(ribbon(slice,0,width,.025,roadMat));for(const side of [-1,1])scene.add(ribbon(slice,side*(width/2-5),2,.032,lineMat));}
    if(i%3!==0)continue;
    for(const side of [-1,1]){
      const d=mid/2+7,x=(a.x-Math.sin(a.heading)*d*side)*UNIT,z=(a.y+Math.cos(a.heading)*d*side)*UNIT;
      const curb=ribbon(points.slice(i,Math.min(points.length,i+4)),side*d,14,.07,new THREE.MeshBasicMaterial({color:Math.floor(i/3)%2?'#f0e6c9':'#df6751'}));group(x,z).add(curb);
    }
  }
  for(const rail of track.barriers){
    const x=rail.x*UNIT,z=rail.y*UNIT,len=rail.length*UNIT,bx=x-Math.cos(rail.heading)*len/2,bz=z-Math.sin(rail.heading)*len/2;
    box(group(x,z),'#315d63',x,.36,z,len,.38,.12,-rail.heading);box(group(x,z),'#bdcdc0',x,.58,z,len,.055,rail.width*UNIT,-rail.heading);cylinder(group(bx,bz),'#718882',bx,.29,bz,.055,.6);
  }
  scene.add(ribbon(track.shortcut,0,150,.04,gravel));scene.add(ribbon(track.shortcut,0,125,.06,roadMat));
  // Real inclined deck: the car leaves the yellow lip at the physics takeoff point.
  const ramp=track.shortcut[14],rampGroup=new THREE.Group();rampGroup.position.set(ramp.x*UNIT,0,ramp.y*UNIT);rampGroup.rotation.y=-ramp.heading;
  const deck=new THREE.Mesh(new THREE.BoxGeometry(2.6,.15,2.9),new THREE.MeshStandardMaterial({color:'#d8a848',roughness:.7}));deck.position.set(-1.22,.34,0);deck.rotation.z=.19;deck.receiveShadow=true;rampGroup.add(deck);scene.add(rampGroup);
  const rampParts=new THREE.Group();for(const side of [-1,1]){box(rampParts,'#3b5356',-1.15,.15,side*1.5,2.7,.3,.12);box(rampParts,'#f5d47b',-.1,.55,side*1.5,.12,.3,.12);}rampGroup.add(bake(rampParts));
  const start=track.at(0),startGroup=new THREE.Group();
  for(let row=0;row<3;row++)for(let col=0;col<14;col++){const d=(col-6.5)*.5;box(startGroup,(row+col)%2?'#f7edd9':'#263b42',start.x*UNIT-Math.sin(start.heading)*d+Math.cos(start.heading)*row*.23,.045,start.y*UNIT+Math.cos(start.heading)*d+Math.sin(start.heading)*row*.23,.23,.015,.5,-start.heading);}
  for(let i=0;i<12;i++){const p=track.at(-95-Math.floor(i/2)*115),lane=(i%2?-53:53)*UNIT,x=p.x*UNIT-Math.sin(p.heading)*lane,z=p.y*UNIT+Math.cos(p.heading)*lane;for(const side of [-1,1])box(startGroup,'#e5ddbd',x-Math.sin(p.heading)*side*.66,.045,z+Math.cos(p.heading)*side*.66,1.6,.015,.045,-p.heading);box(startGroup,'#e5ddbd',x-Math.cos(p.heading)*.8,.045,z-Math.sin(p.heading)*.8,.04,.015,1.36,-p.heading);}
  scene.add(bake(startGroup));
  const painted=new Map<THREE.Texture,THREE.Matrix4[]>(),transform=new THREE.Object3D();
  function stamp(texture:THREE.Texture,x:number,z:number,w:number,h:number,rotation=0){
    transform.position.set(x,.09,z);transform.rotation.set(-Math.PI/2,0,rotation);transform.scale.set(w,h,1);transform.updateMatrix();
    if(!painted.has(texture))painted.set(texture,[]);painted.get(texture)!.push(transform.matrix.clone());
  }
  function prop(frame:number,x:number,z:number,w:number,h:number,rotation=0){stamp(illustrationTexture(frame<8?'environment.png':'environment-details.webp',frame%8,8),x,z,w,h,rotation);}
  function landmark(frame:number,kind:string,x:number,z:number,w:number,h:number,rotation=0){
    const radius=Math.hypot(w,h)/2;
    if(x-radius<29.9||!vacant(x,z,radius)||!clearSite(kind,x,z,radius))return false;
    prop(frame,x,z,w,h,rotation);return true;
  }
  // Small painted marks use one canvas atlas: tires, lamp, flowers, people and flags.
  const detailAtlas=canvasTexture(1280,256,c=>{
    c.save();c.translate(128,128);
    for(const [x,y] of [[-40,-36],[42,-14],[0,48]]){c.fillStyle='#273c3b';c.beginPath();c.ellipse(x+7,y+7,44,38,0,0,Math.PI*2);c.fill();c.fillStyle='#485758';c.beginPath();c.arc(x,y,40,0,Math.PI*2);c.fill();c.strokeStyle='#9caa9c';c.lineWidth=4;c.stroke();c.fillStyle='#1a2e30';c.beginPath();c.arc(x,y,20,0,Math.PI*2);c.fill();}c.restore();
    c.save();c.translate(256,0);c.fillStyle='#40584e55';c.fillRect(126,45,16,172);c.fillStyle='#e6dbb6';c.fillRect(120,36,9,175);c.fillStyle='#4a655d';c.fillRect(116,203,17,17);c.fillStyle='#35545b';c.fillRect(104,29,42,65);c.fillStyle='#f3e5ac';c.fillRect(110,35,30,45);c.restore();
    c.save();c.translate(512,0);c.fillStyle='#536d42';c.beginPath();c.roundRect(22,73,212,110,45);c.fill();for(let i=0;i<85;i++){const x=40+random()*176,y=88+random()*80;c.fillStyle=['#e9b847','#d77661','#d7cfa2','#7c9e4e'][i%4];c.beginPath();c.arc(x,y,3+random()*4,0,Math.PI*2);c.fill();}c.restore();
    c.save();c.translate(768,0);for(let i=0;i<16;i++){const x=28+(i%8)*28,y=80+Math.floor(i/8)*65;c.fillStyle='#284c484d';c.beginPath();c.ellipse(x+4,y+6,10,16,0,0,Math.PI*2);c.fill();c.fillStyle=['#d78655','#e6d5b4','#3b7d8d','#e7b147','#bd5f58'][i%5];c.beginPath();c.ellipse(x,y,10,13,0,0,Math.PI*2);c.fill();c.fillStyle='#5a4034';c.beginPath();c.arc(x,y-6,6,0,Math.PI*2);c.fill();}c.restore();
    c.save();c.translate(1024,0);c.strokeStyle='#645b42';c.lineWidth=4;c.beginPath();c.moveTo(12,72);c.quadraticCurveTo(128,118,244,72);c.stroke();for(let i=0;i<9;i++){const x=18+i*26,y=78+Math.sin(i/8*Math.PI)*22;c.fillStyle=i%2?'#e7874e':'#51a89e';c.beginPath();c.moveTo(x,y);c.lineTo(x+21,y+3);c.lineTo(x+8,y+38);c.fill();}c.restore();
  });
  const details=Array.from({length:5},(_,i)=>{const texture=detailAtlas.clone();texture.repeat.x=1/5;texture.offset.x=i/5;texture.anisotropy=16;return texture;});
  function small(frame:number,kind:string,x:number,z:number,w:number,h:number,rotation=0){const radius=Math.hypot(w,h)/2;if(!vacant(x,z,radius)||!clearSite(kind,x,z,radius))return;stamp(details[frame],x,z,w,h,rotation);}
  // Place large landmarks first, then fill their gaps with foliage and small details.
  for(const {x,z,rotation,radius} of grandstandSites){
    if(!clearSite('grandstand',x,z,radius,1.5))throw new Error('Grandstand footprint intersects a driving lane');
    prop(7,x,z,6.8,2.9,rotation+Math.PI/2);
  }
  for(let i=0;i<8;i++){
    const x=46+(i%3)*2.4,z=119+Math.floor(i/3)*2.6,radius=1.05;
    if(!vacant(x,z,radius)||!clearSite('parked car',x,z,radius))continue;
    stamp(illustrationTexture(`cars/${['viper','phantom','drift','volt'][i%4]}.png`),x,z,.85,1.9);
  }
  for(const [f,side,text,color] of [[.016,1,'ROAD HAVOC','#183e48'],[.105,1,'SUNSET BAY','#cf6546'],[.22,-1,'FULL THROTTLE','#183e48'],[.46,-1,'HARBOR JUMP','#b17d35'],[.67,1,'KEEP IT SIDEWAYS','#183e48'],[.85,-1,'APEX MOTOR CO.','#183e48']] as const){
    const p=track.at(f*track.length),d=(p.width/2+105)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    if(vacant(x,z,1.7)&&clearSite('billboard',x,z,1.7))stamp(labelTexture(text,color),x,z,3.2,.8,-p.heading-Math.PI/2);
  }
  for(const s of grandstandSites){
    for(const side of [-1,1])small(4,'bunting',s.x+Math.cos(s.rotation)*side*5.6,s.z-Math.sin(s.rotation)*side*5.6,2.5,1.1,s.rotation);
  }
  for(const [x,z,w,h,frame] of [[47.8,107,6.4,3.4,1],[48,114,4.7,3,6],[65,27,5,5,1],[89,60,5,4,2],[112,112,5,4,6]])landmark(frame,'building',x,z,w,h);
  for(let row=0;row<3;row++)for(let col=0;col<5;col++){
    const x=128+row*2.1,z=87+col*3.7;if(clearSite('container',x,z,1.85))prop(3,x,z,1.7,3.2);
  }
  if(clearSite('crane',139,81,4.51))prop(4,139,81,6.3,6.3);
  // Water-side silhouettes, boardwalks and moorings make the coast recognizable.
  for(let i=0;i<9;i++){const x=22+i%2*2,z=24+i*12;if(clearSite('yacht',x,z,2.96))prop(5,x,z,2.4,5.4,-.2);}
  if(clearSite('lighthouse',27,68,3.19))prop(15,27,68,4.5,4.5);
  for(let i=0;i<12;i++)landmark(11,'beach',31.8,22+i*9,2.35,2.35);
  const themes=[
    {end:.13,frames:[10,13,6],kinds:['paddock','market','cafe']},
    {end:.27,frames:[8,1,6],kinds:['homes','hotel','cafe']},
    {end:.40,frames:[9,14,6],kinds:['fountain','garden','cafe']},
    {end:.55,frames:[12,2,3],kinds:['tanks','warehouse','container yard']},
    {end:.70,frames:[3,12,2],kinds:['container yard','tanks','warehouse']},
    {end:.82,frames:[13,10,14],kinds:['market','paddock','garden']},
    {end:1,frames:[8,6,8],kinds:['homes','cafe','homes']},
  ];
  for(let i=0;i<84;i++){
    const f=(i+.35)/84,p=track.at(f*track.length),theme=themes.find(t=>f<t.end)!;
    for(const side of [-1,1]){
      const choice=(i+(side>0?1:0))%3,frame=theme.frames[choice],size=frame===14?3.8:4.6,radius=size/Math.SQRT2;
      const d=(p.width*UNIT/2+radius+1.05+(i%3===0?1.3:0))*side,x=p.x*UNIT-Math.sin(p.heading)*d,z=p.y*UNIT+Math.cos(p.heading)*d;
      landmark(frame,theme.kinds[choice],x,z,size,size,-p.heading-Math.PI/2);
    }
  }
  // Fill the second row of town and harbor blocks without repeating every roadside prop.
  for(let i=0;i<42;i++){
    const f=(i+.6)/42,p=track.at(f*track.length),industrial=f>=.4&&f<.7,park=f>=.27&&f<.4;
    const d=(p.width*UNIT/2+13)*(i%2?1:-1),x=p.x*UNIT-Math.sin(p.heading)*d,z=p.y*UNIT+Math.cos(p.heading)*d;
    landmark(industrial?2:park?14:8,industrial?'warehouse':park?'garden':'homes',x,z,5.2,5.2,-p.heading-Math.PI/2);
  }
  for(let i=0;i<180;i++){
    const p=track.at(i/180*track.length),side=i%2?1:-1,d=(p.width/2+62)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    small(i%4===0?3:2,i%4===0?'spectators':'flower bed',x,z,1.5,.8,-p.heading);
    if(i%3===0){const next=track.at((i+.65)/180*track.length),d2=(next.width/2+57)*side;small(1,'lamp',(next.x-Math.sin(next.heading)*d2)*UNIT,(next.y+Math.cos(next.heading)*d2)*UNIT,.55,1.3,-next.heading);}
  }
  for(const f of [.16,.28,.39,.56,.68,.79,.92]){const p=track.at(f*track.length);for(let j=0;j<6;j++){const d=p.width/2+45,x=(p.x-Math.sin(p.heading)*d+Math.cos(p.heading)*j*28)*UNIT,z=(p.y+Math.cos(p.heading)*d+Math.sin(p.heading)*j*28)*UNIT;small(0,'tire stack',x,z,.7,.7);}}
  for(let i=0;i<1000;i++){
    const p=track.at(random()*track.length),side=random()>.5?1:-1,d=(p.width/2+80+random()*570)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    const radius=1.3;if(x<33||!vacant(x,z,radius)||!clearSite('tree',x,z,radius))continue;
    prop(i%3===0?14:0,x,z,1.8,1.8,random()*Math.PI*2);
  }
  for(const [texture,matrices] of painted){
    const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.08,side:THREE.DoubleSide,toneMapped:false});
    const sprites=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,matrices.length);
    matrices.forEach((matrix,i)=>sprites.setMatrixAt(i,matrix));sprites.name='painted-scenery';sprites.computeBoundingSphere();scene.add(sprites);
  }
  for(const g of sections.values())if(g.children.length)scene.add(bake(g));
  return {ramp:rampGroup};
}

function addRoadMarks(scene:THREE.Object3D,track:Track){
  const textures=new Map<string,THREE.Texture>();
  for(const kind of ['repair','ripple','pothole','crest']){
    const texture=canvasTexture(512,512,c=>{
      const random=rng(891),edge=c.createRadialGradient(256,256,85,256,256,255);
      edge.addColorStop(0,kind==='pothole'?'#15212bd0':'#75808070');edge.addColorStop(.65,kind==='pothole'?'#28343b90':'#75808040');edge.addColorStop(1,'#75808000');
      c.fillStyle=edge;c.fillRect(0,0,512,512);
      c.save();c.globalCompositeOperation='source-atop';
      for(let i=0;i<7000;i++){c.fillStyle=i%2?'#d7d0b332':'#111a2245';c.fillRect(random()*512,random()*512,1,1);}
      c.strokeStyle='#19242b66';c.lineWidth=kind==='pothole'?5:2;
      if(kind==='ripple'){for(let x=40;x<512;x+=58){c.beginPath();c.moveTo(x,0);c.lineTo(x+8,512);c.stroke();}}
      else {for(let i=0;i<5;i++){c.beginPath();let x=80+random()*350,y=40+random()*100;c.moveTo(x,y);for(let j=0;j<8;j++){x+=random()*36-18;y+=25+random()*20;c.lineTo(x,y);}c.stroke();}}
      if(kind==='pothole'){c.strokeStyle='#c5bba255';c.lineWidth=12;c.beginPath();c.ellipse(256,256,170,125,.15,0,Math.PI*1.4);c.stroke();}
      c.restore();
    });texture.anisotropy=16;textures.set(kind,texture);
  }
  for(const patch of track.patches){
    const positions:number[]=[],uv:number[]=[],indices:number[]=[],n=24;
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
      const along=(i/n-.5)*patch.length*1.8,side=(j/n-.5)*patch.width*1.8;
      const x=patch.x+Math.cos(patch.heading)*along-Math.sin(patch.heading)*side,y=patch.y+Math.sin(patch.heading)*along+Math.cos(patch.heading)*side;
      positions.push(x*UNIT,.038+track.heightAt(x,y)*UNIT,y*UNIT);uv.push(i/n,j/n);
      if(i<n&&j<n){const a=i*(n+1)+j;indices.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
    const material=new THREE.MeshStandardMaterial({map:textures.get(patch.kind),color:'#ffffff',roughness:.95,transparent:true,opacity:1,depthWrite:false,side:THREE.DoubleSide});
    const mark=new THREE.Mesh(geo,material);mark.name=`road-${patch.kind}`;scene.add(mark);
  }
}

function surfaceTexture(kind:Surface,base:string,region:number){
  const random=rng(590+region+kind.charCodeAt(0));
  const wet=kind==='wet',water=kind==='water',ice=kind==='ice';
  const paved=kind==='asphalt'||wet;
  const tex=canvasTexture(512,512,c=>{
    const open=hasOpenWorld(region);
    c.fillStyle=wet?(region===1?'#253654':region===6?'#48585f':'#3c5867'):water?'#377f98':paved?base:region===5&&kind==='snow'?'#b7ccd5':surfaces[kind].color;
    c.fillRect(0,0,512,512);
    for(let i=0;i<10500;i++){
      c.fillStyle=i%2?'#f8eadb35':'#100e1b40';
      const size=1+random()*(kind==='gravel'?9:paved?2:5);
      c.fillRect(random()*512,random()*512,size,size*.6);
    }
    if(wet||water||ice){
      for(let i=0;i<(ice?80:220);i++){
        const x=random()*512,y=random()*512;
        c.fillStyle=water?'#bff8ff88':ice?'#efffff68':i%3?'#8edfff24':'#f98ab927';
        c.beginPath();c.ellipse(x,y,water?8+random()*42:2+random()*6,water?1+random()*2:6+random()*60,ice?.6:water?.09:0,0,Math.PI*2);c.fill();
      }
      if(water)for(let i=0;i<23;i++){
        c.strokeStyle='#daffffb0';c.lineWidth=2;
        c.beginPath();c.ellipse(random()*512,random()*512,12+random()*37,7,0,.1,Math.PI*1.25);c.stroke();
      }
    }
    if(ice){
      for(let i=0;i<22;i++){
        let x=random()*512,y=random()*512;
        c.beginPath();c.moveTo(x,y);
        for(let j=0;j<4;j++){x+=random()*52-17;y+=random()*43;c.lineTo(x,y);}
        c.lineWidth=2;c.strokeStyle='#defbff9a';c.stroke();
      }
    }
    if(!water){
      for(const x of [104,190,322,408]){
        const g=c.createLinearGradient(x-36,0,x+36,0);
        g.addColorStop(0,'#25191900');g.addColorStop(.5,paved?'#14152330':'#49362649');g.addColorStop(1,'#25191900');
        c.fillStyle=g;c.fillRect(x-36,0,72,512);
      }
      if(region===MAGMA_RIFT){
        const glow=c.createLinearGradient(0,0,512,0);
        for(const edge of [0,1]){
          glow.addColorStop(edge,'#ff3c0ac2');glow.addColorStop(edge?.84:.16,'#ff390000');
        }
        c.fillStyle=glow;c.fillRect(0,0,512,512);
      }
      if(paved&&open){
        // Quiet centre lane line, no repetitive racing curb paint on public roads.
        c.fillStyle=region===6?'#d6c78b9e':region===5?'#eaf1f29a':'#d7c9a995';
        for(let i=0;i<2;i++)c.fillRect(253,30+i*256,6,74);
        c.fillStyle='#1e262630';for(const x of [13,491])c.fillRect(x,0,8,512);
      }else if(paved){
        c.fillStyle=region===1?'#92ecffc0':'#fff6d4a0';
        for(let i=0;i<2;i++)c.fillRect(253,24+i*256,6,88);
        for(const x of [21,476]){
          c.fillStyle='#00000055';c.fillRect(x,0,15,512);
          c.fillStyle=region===1?(x===21?'#58efff':'#ff66c9'):'#fff4df';
          for(let j=0;j<4;j++)c.fillRect(x,8+j*128,15,55);
        }
      }
    }
  });
  tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;return tex;
}

function embankments(scene:THREE.Object3D,track:Track){
  const {ground,verge}=CIRCUITS[track.region],positions:number[]=[],colors:number[]=[],faces:number[]=[];
  const top=new THREE.Color(verge),base=new THREE.Color(ground);
  for(const side of [-1,1]){
    for(let i=0;i<=track.samples.length;i+=3){
      const k=i%track.samples.length,p=track.samples[k],s=Math.sin(p.heading),c=Math.cos(p.heading);
      const width=p.width/2+27;
      const height=track.heightAt(p.x-s*side*width,p.y+c*side*width);
      const start=positions.length/3;
      for(let j=0;j<=3;j++){
        const d=side*(width+j*(15+Math.min(height*.22,40))*(1+.12*Math.cos(k*.23+j)));
        const x=p.x-s*d,z=p.y+c*d;
        // Drop the bank where two adjacent switchbacks approach one another.
        const edge=track.nearest(x,z);
        const drop=j&&edge.distance<edge.width*.5+25;
        const h=drop?-.12:height*UNIT*(1-j/3)-.02-j*.02;
        positions.push(x*UNIT,h,z*UNIT);
        const tint=top.clone().lerp(base,j/3).multiplyScalar((.58+Math.sin(k*.37+j)*.09)*(j===1?.72:1));
        colors.push(tint.r,tint.g,tint.b);
        const a=start+j;
        if(i&&j<3)faces.push(a-4,a-3,a,a,a-3,a+1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(faces);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide}));
  mesh.name='embankments';mesh.receiveShadow=true;scene.add(mesh);
}

function buildRegionalWorld(scene:THREE.Object3D,track:Track){
  const theme=CIRCUITS[track.region],region=track.region,random=rng(9000+region),scenery:{kind:string;x:number;z:number;radius:number;clearance:number}[]=[];
  scene.userData.scenery=scenery;
  const magma=region===MAGMA_RIFT;
  const open=hasOpenWorld(region),district=hasDistrict(region)||open,crossings=junctions(track);
  const groundTexture=magma||district?null:canvasTexture(512,512,c=>{
    c.fillStyle=theme.ground;c.fillRect(0,0,512,512);
    for(let i=0;i<12000;i++){c.fillStyle=i%2?'#ffffff08':'#00000008';c.fillRect(random()*512,random()*512,1,1);}
    // Repeating topographic bands, fractured lava and dock markings below the road.
    if([2,4,5,7].includes(region)){
      for(let row=-2;row<34;row++){
        c.beginPath();
        for(let x=0;x<=512;x+=8){
          const y=row*16+Math.cos(x*Math.PI/128+row*.13)*9+Math.sin(x*Math.PI/64)*5;
          c.lineTo(x,y);
        }
        c.lineWidth=row%5===0?7:2;c.strokeStyle=row%5===0?'#15232217':'#fffae827';c.stroke();
      }
      if(region===7)for(let i=0;i<5;i++){
        let x=random()*512,y=random()*440;c.beginPath();c.moveTo(x,y);
        for(let k=0;k<11;k++){x+=random()*48-20;y+=random()*19;c.lineTo(x,y);}
        c.strokeStyle='#fd4e2255';c.lineWidth=11;c.stroke();
        c.strokeStyle='#ff8b39';c.lineWidth=3;c.stroke();
      }
    }else{
      for(let i=0;i<14;i++){
        const x=(i%4)*128+15,y=Math.floor(i/4)*128+15;
        c.fillStyle=region===1?'#42648723':'#16283324';c.fillRect(x,y,98,98);
        c.fillStyle=region===3?'#ffd48085':'#a4ceec2b';
        for(let k=0;k<7;k++)c.fillRect(x+10+k*12,y+6,4,13);
        if(region===1||region===6){
          const glow=c.createRadialGradient(x+50,y+60,0,x+50,y+60,68);
          glow.addColorStop(0,i%2?'#38badd45':'#bd579751');glow.addColorStop(1,'#21243200');c.fillStyle=glow;c.fillRect(x-15,y-10,131,136);
        }
      }
    }
    if([1,3,6,8,9].includes(region)){c.strokeStyle='#a9bdc51a';c.lineWidth=1;for(let i=0;i<512;i+=128){c.beginPath();c.moveTo(i,0);c.lineTo(i,512);c.moveTo(0,i);c.lineTo(512,i);c.stroke();}}
  });
  if(groundTexture){groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;groundTexture.repeat.set(12,12);groundTexture.anisotropy=16;}
  const lava=magma?lavaField():null;
  if(lava){scene.userData.lavaTime=lava.uniforms.seconds;scene.add(cinders(lava.uniforms.seconds));}
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,230),lava??new THREE.MeshBasicMaterial({map:groundTexture,color:open?theme.ground:'#ffffff'}));ground.rotation.x=-Math.PI/2;ground.position.set(90,district?-4:-.08,85);scene.add(ground);
  const mats=new Map<Surface,THREE.Material>();
  function pavement(kind:Surface){
    const previous=mats.get(kind);if(previous)return previous;
    const map=surfaceTexture(kind,theme.asphalt,region);
    const mat=new THREE.MeshStandardMaterial({map,roughness:kind==='wet'||kind==='water'?.42:kind==='ice'?.52:.95,side:THREE.DoubleSide});
    mat.name=kind;mats.set(kind,mat);return mat;
  }
  const verge=new THREE.MeshBasicMaterial({color:open?(region===5?'#dae7e9':region===6?'#a6aea5':'#927d65'):theme.verge,side:THREE.DoubleSide}),line=new THREE.MeshBasicMaterial({color:open?(region===5?'#e4edf0':region===6?'#c3c5b0':'#d5c6a6'):region===5?'#355a72':'#eee7cd',side:THREE.DoubleSide});
  function pave(route:Track['samples'],branch=false){
    // Split on material changes and retain short, individually cullable sections.
    for(let i=0,j;i<route.length-1;i=j){
      const kind=track.material(route[i].s);
      j=i+1;
      while(j<route.length-1&&j<i+48&&track.material(route[j].s)===kind)j++;
      const slice=route.slice(i,j+1);
      scene.add(ribbon(slice,0,branch?25:open?region===5?46:28:54,branch?.043:0,verge,track,true),
        ribbon(slice,0,0,branch?.06:.025,pavement(kind),track,true));
      if(!branch&&kind!=='water'&&(!open||kind==='asphalt'||kind==='wet'))for(const side of [-1,1])scene.add(ribbon(slice,side,open?1.8:3,.036,line,track,true));
    }
  }
  pave([...track.samples,{...track.samples[0],s:track.length}]);pave(track.shortcut,true);
  addRoadMarks(scene,track);
  const props=new Map<string,THREE.Group>();
  function group(x:number,z:number){const key=Math.floor(x/20)+','+Math.floor(z/20);let g=props.get(key);if(!g){g=new THREE.Group();props.set(key,g);}return g;}
  const viaduct=region===1||region===8||magma;
  if(district){
    if(open)buildOpenWorld(scene,track,group,scenery,(x,z,r)=>roadClearance(x,z,r,track));
    else districts(scene,track,group,scenery,(x,z,r)=>roadClearance(x,z,r,track));
    for(const j of crossings)crossingMarks(track,j,group);
  }else if([5,7].includes(region))embankments(scene,track);
  // Directional reflectors line the outside of bends and long grades.
  for(let i=0;i<track.samples.length;i+=12){
    const p=track.samples[i],grade=slopeAt(region,p.x,p.y,p.heading);
    if(Math.abs(grade)<.09&&Math.abs(p.curvature)<.002)continue;
    for(const side of [-1,1]){
      const d=side*(p.width/2+19),x=p.x-Math.sin(p.heading)*d,y=p.y+Math.cos(p.heading)*d;
      if(track.nearest(x,y).branch)continue;
      for(const arm of [-1,1]){
        const xx=x-Math.sin(p.heading)*arm*4,yy=y+Math.cos(p.heading)*arm*4;
        box(group(x*UNIT,y*UNIT),grade<-.09?'#ff7c3e':region===5?'#33465a':'#ffe998',xx*UNIT,track.heightAt(xx,yy)*UNIT+.07,yy*UNIT,.32,.035,.09,-p.heading-arm*.7);
      }
    }
  }
  const walk=crosswalkAt(track);
  for(const [i,rail] of track.barriers.entries()){
    const x=rail.x*UNIT,z=rail.y*UNIT,g=group(x,z),dx=Math.cos(rail.heading)*rail.length/2,dy=Math.sin(rail.heading)*rail.length/2;
    const a=track.heightAt(rail.x-dx,rail.y-dy)*UNIT,b=track.heightAt(rail.x+dx,rail.y+dy)*UNIT;
    const y=(a+b)/2,len=rail.length*UNIT;
    // Shear the ends vertically to keep the projected collision segment exact.
    const slope=(b-a)/len;
    const beam=(color:string,level:number,h:number,d:number)=>{
      const part=box(g,color,x,level,z,len+.025,h,d,-rail.heading);
      part.updateMatrix();part.matrix.elements[1]=slope*len;part.matrixAutoUpdate=false;
    };
    const crossing=crossings.find(j=>Math.abs(rail.x-j.x)<330&&Math.abs(rail.y-j.y)<Math.abs(dy)+74);
    const along=walk?(rail.x-walk.x)*Math.cos(walk.heading)+(rail.y-walk.y)*Math.sin(walk.heading):Infinity;
    const curb=walk&&Math.abs(along)<rail.length/2+56&&Math.hypot(rail.x-walk.x,rail.y-walk.y)<260;
    if(crossing||curb){
      // Flush rumble strip at the race boundary. Keep the same collision line.
      const count=Math.ceil(rail.length/18);
      for(let k=0;k<count;k++){
        const t=(k+.5)/count,py=rail.y+dy*(2*t-1),open=crossing?Math.abs(py-crossing.y)<78:
          Math.abs(along+(dx*Math.cos(walk!.heading)+dy*Math.sin(walk!.heading))*(2*t-1))<56;
        const height=open?.06:.49;
        box(g,k%2?'#ffe699':'#47423e',x+dx*UNIT*(2*t-1),a+(b-a)*t+height/2,z+dy*UNIT*(2*t-1),len/count+.014,height,.16,-rail.heading);
      }
      continue;
    }
    if(open){
      // Render the unchanged collision boundary as a natural public-road curb or guardrail.
      if(region===6){beam('#727c79',y+.11,.22,.22);beam('#c1c5b4',y+.235,.045,.24);}
      else if(region===5){beam('#72868d',y+.33,.16,.13);beam('#d1dce0',y+.45,.07,.16);if(i%2===0)box(g,'#536c78',x,y+.23,z,.12,.46,.12,-rail.heading);}
      else {beam('#6e685f',y+.19,.38,.2);beam('#b0a18a',y+.40,.045,.24);}
      if(i%5===0)box(g,region===6?'#e6d5a3':region===5?'#d9e5e6':'#d4b373',x,y+(region===6?.28:.5),z,.13,.12,.15,-rail.heading);
    }else{beam(theme.verge,y+.25,.5,.14);beam(theme.accent,y+.51,.05,.17);}
    if(y>.08&&(!district||region===4&&Math.abs(rail.x-3040)<540)){
      beam(viaduct?'#182032':'#504b46',y*.5-.08,y+.22,.18);
      if(viaduct&&i%3===0)box(g,'#425776',x,y*.49,z,.35,y,.34,-rail.heading);
    }
    if(!open&&(viaduct||i%3===0)){
      const color=i%6<3?theme.accent:'#fff2d6';
      box(g,color,x,y+.6,z,.19,.16,.2,-rail.heading);
    }
  }
  const painted=new Map<THREE.Texture,THREE.Matrix4[]>(),transform=new THREE.Object3D();
  function stamp(texture:THREE.Texture,x:number,z:number,w:number,h:number,rotation=0){transform.position.set(x,.09,z);transform.rotation.set(-Math.PI/2,0,rotation);transform.scale.set(w,h,1);transform.updateMatrix();if(!painted.has(texture))painted.set(texture,[]);painted.get(texture)!.push(transform.matrix.clone());}
  const natural=magma||[2,4,5,7].includes(region),night=region===1,treeGeometry=new THREE.ConeGeometry(1,1,7);
  if(!district)for(let i=0;i<165;i++)for(const side of [-1,1]){
    const p=track.at((i+.25)/165*track.length),size=1.4+random()*2.2,d=(p.width*UNIT/2+size+1.8+random()*8)*side;
    const x=p.x*UNIT-Math.sin(p.heading)*d,z=p.y*UNIT+Math.cos(p.heading)*d,radius=size*1.2,clearance=roadClearance(x,z,radius,track);
    if(clearance<1||scenery.some(s=>Math.hypot(s.x-x,s.z-z)<s.radius+radius+.4))continue;
    scenery.push({kind:natural?'landscape':'building',x,z,radius,clearance});const g=group(x,z);
    if(magma){
      volcanicOutcrop(g,x,z,size,random,i%4===0);
    }else if(natural){
      if(region===4||region===5&&i%3!==0){
        cylinder(g,'#6b6354',x,.5,z,.12,1);for(let j=0;j<3;j++){part(g,treeGeometry,region===5?'#d4e6df':'#435f46',x,1+j*.65,z,size*(.55-j*.12),1.8-j*.25,size*(.55-j*.12));}
      }else {rock(g,region===2?'#a97950':region===5?'#d4e7ec':'#66504c',x,size*.35,z,size,size*.65,size*.8);rock(g,region===2?'#d5ab70':region===5?'#f2f9f3':'#927365',x-.25,size*.65,z-.25,size*.65,size*.25,size*.6);}
      if(region===7&&i%3===0){box(g,'#ff642d',x,.03,z+size*1.1,size*1.2,.02,.24);box(g,'#ffc86b',x,.05,z+size*1.1,size*.7,.02,.09);}
      if(region===2&&i%5===0){cylinder(g,'#6d8758',x+size,.65,z,.16,1.3);box(g,'#759260',x+size+.2,.8,z,.55,.15,.16);}
    }else if(region===3){
      const frame=i%3===0?4:i%3===1?3:12;stamp(illustrationTexture(frame<8?'environment.png':'environment-details.webp',frame%8,8),x,z,size*1.5,size*1.5,-p.heading-Math.PI/2);
      if(i%3===1){
        for(const offset of [-1,1]){
          const px=x+Math.cos(p.heading)*size*.37,pz=z+Math.sin(p.heading)*size*.37;
          const dx=-Math.sin(p.heading)*offset*size*.27,dz=Math.cos(p.heading)*offset*size*.27;
          box(g,offset>0?'#cb5236':'#1b687e',px+dx,.33,pz+dz,size*.99,.64,size*.43,-p.heading);
          for(let k=-3;k<=3;k++)box(g,'#f0d9a0',px+dx+Math.cos(p.heading)*k*size*.13,.665,pz+dz+Math.sin(p.heading)*k*size*.13,.035,.035,size*.39,-p.heading);
        }
      }
    }else if(region===9&&i%2===0){stamp(illustrationTexture('environment.png',7,8),x,z,size*1.8,size*.9,-p.heading-Math.PI/2);}
    else {
      const h=night?1.3+random()*3.3:region===8?.8+random()*1.6:.5+random();
      box(g,night?'#27354b':region===8?'#d1e1da':'#6b858b',x,h*.5,z,size*1.2,h,size*1.1,-p.heading);
      box(g,night?'#425572':region===8?'#7196a7':'#aec3bb',x,h+.03,z,size*1.25,.07,size*1.15,-p.heading);
      for(let j=0;j<3;j++)box(g,theme.accent,x+(j-1)*size*.3,h+.08,z,size*.1,.025,size*.75,-p.heading);
      box(g,'#577282',x+size*.3,h+.15,z+size*.3,size*.28,.18,size*.24);cylinder(g,'#adc5c4',x-size*.3,h+.13,z-size*.3,size*.12,.15);
      if(night||region===8)for(const side of [-1,1])box(g,theme.accent,x+side*size*.6,h*.55,z,.025,.06,size*.9);
    }
  }
  // Floating ground labels would sit on molten lava. The HUD still names each section.
  if(!magma&&!district)for(let i=0;i<7;i++){
    const p=track.at((i+.03)/7*track.length),d=p.width/2+(natural?275:125),x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    if(roadClearance(x,z,2.5,track)>.5)stamp(labelTexture(theme.sections[i],theme.asphalt,theme.accent),x,z,4.8,1,-p.heading-Math.PI/2);
  }
  const start=track.at(0),g=group(start.x*UNIT,start.y*UNIT);
  for(let row=0;row<3;row++)for(let col=0;col<14;col++){const d=(col-6.5)*.5;box(g,(row+col)%2?'#f3f1d7':'#283c45',start.x*UNIT-Math.sin(start.heading)*d+Math.cos(start.heading)*row*.25,(open?track.heightAt(start.x,start.y)*UNIT:0)+.045,start.y*UNIT+Math.cos(start.heading)*d+Math.sin(start.heading)*row*.25,.25,.02,.5,-start.heading);}
  for(let i=0;i<12;i++){const p=track.at(-95-Math.floor(i/2)*115),lane=(i%2?-53:53)*UNIT;box(g,'#d6d4be',p.x*UNIT-Math.sin(p.heading)*lane,(open?track.heightAt(p.x,p.y)*UNIT:0)+.04,p.y*UNIT+Math.cos(p.heading)*lane,1.4,.02,.05,-p.heading);}
  const ramp=track.shortcut[14],deck=new THREE.Mesh(new THREE.BoxGeometry(2.6,.15,2.9),new THREE.MeshStandardMaterial({color:theme.accent,roughness:.7})),rampGroup=new THREE.Group();rampGroup.position.set(ramp.x*UNIT,track.heightAt(ramp.x,ramp.y)*UNIT,ramp.y*UNIT);rampGroup.rotation.set(0,-ramp.heading,Math.atan(slopeAt(region,ramp.x,ramp.y,ramp.heading)),'YXZ');deck.position.set(-1.22,.34,0);deck.rotation.z=.19;
  const stripes=new THREE.Group();
  for(const side of [-1,1]){
    box(stripes,'#233340',0,.09,side*1.28,2.6,.03,.21);
    for(const x of [-.82,0,.82])box(stripes,'#263646',x,.095,side*.5,.2,.04,1.21,-side*.56);
  }
  deck.add(bake(stripes));rampGroup.add(deck);scene.add(rampGroup);
  for(const g of props.values())if(g.children.length)scene.add(bake(g));
  treeGeometry.dispose();
  for(const [map,matrices] of painted){const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:.08,side:THREE.DoubleSide,toneMapped:false}),matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.name='regional-landmarks';scene.add(mesh);}
}
