import * as THREE from 'three';
import { track } from './track.ts';
import { rng } from './data.ts';
import { UNIT, box, cylinder, bake, illustrationTexture } from './models.ts';

export function canvasTexture(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){const c=document.createElement('canvas');c.width=width;c.height=height;draw(c.getContext('2d')!);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
export function labelTexture(text:string,background='#153a43',color='#fff4df'){
  return canvasTexture(512,128,c=>{c.fillStyle=background;c.fillRect(0,0,512,128);c.fillStyle=color;c.font='900 58px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,67,480);});
}
function ribbon(points:typeof track.samples,offset:number,width:number,height:number,material:THREE.Material){
  const positions:number[]=[],uv:number[]=[],index:number[]=[];
  for(const p of points)for(const side of [-1,1]){const d=offset+side*width/2;const x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;positions.push(x,height,z);uv.push(x*.16,z*.16);}
  for(let i=0;i<points.length-1;i++){const a=i*2;index.push(a,a+1,a+2,a+1,a+3,a+2);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;return mesh;
}
// A bounding circle includes every corner, even after a stand or building is rotated.
export function roadClearance(x:number,z:number,radius=0){
  let clearance=Infinity;
  for(const route of [track.samples,track.shortcut])for(let i=0;i<route.length-(route===track.shortcut?1:0);i++){
    const a=route[i],b=route[(i+1)%route.length],dx=(b.x-a.x)*UNIT,dz=(b.y-a.y)*UNIT;
    const t=Math.max(0,Math.min(1,((x-a.x*UNIT)*dx+(z-a.y*UNIT)*dz)/(dx*dx+dz*dz)));
    clearance=Math.min(clearance,Math.hypot(x-a.x*UNIT-t*dx,z-a.y*UNIT-t*dz)-Math.max(a.width,b.width)*UNIT/2-radius);
  }
  return clearance;
}
export const grandstandSites=[[.035,1],[.31,-1],[.69,1]].map(([fraction,side])=>{
  const p=track.at(fraction*track.length),d=(p.width*UNIT/2+6.2)*side;
  return {x:p.x*UNIT-Math.sin(p.heading)*d,z:p.y*UNIT+Math.cos(p.heading)*d,rotation:-p.heading-side*Math.PI/2,radius:3.8};
});
export function buildWorld(scene:THREE.Scene){
  const random=rng(7128),sections=new Map<string,THREE.Group>();
  const scenery:{kind:string;x:number;z:number;radius:number;clearance:number}[]=[];scene.userData.scenery=scenery;
  function clearSite(kind:string,x:number,z:number,radius:number,margin=.6){const clearance=roadClearance(x,z,radius);if(clearance<margin)return false;scenery.push({kind,x,z,radius,clearance});return true;}
  function group(x:number,z:number){const key=Math.floor(x/20)+','+Math.floor(z/20);let g=sections.get(key);if(!g){g=new THREE.Group();sections.set(key,g);}return g;}
  const groundTexture=canvasTexture(512,512,c=>{c.fillStyle='#929482';c.fillRect(0,0,512,512);for(let i=0;i<45000;i++){c.fillStyle=random()>.5?'#bdb49a28':'#405f5424';c.fillRect(random()*512,random()*512,1+random()*3,1+random()*2);}});groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;groundTexture.repeat.set(32,32);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,230),new THREE.MeshBasicMaterial({map:groundTexture,toneMapped:false}));ground.rotation.x=-Math.PI/2;ground.position.set(90,-.08,85);ground.receiveShadow=true;scene.add(ground);
  const coast=Array.from({length:131},(_,i)=>{const z=i*1.8-25;return {...track.samples[0],x:(29+Math.sin(z*.07)*.9)/UNIT,y:z/UNIT,heading:Math.PI/2};});
  const waterShape=new THREE.Shape();waterShape.moveTo(-130,25);for(const p of coast)waterShape.lineTo(p.x*UNIT,-p.y*UNIT);waterShape.lineTo(-130,-210);waterShape.closePath();
  const water=canvasTexture(512,512,c=>{c.fillStyle='#276d73';c.fillRect(0,0,512,512);c.strokeStyle='#8ac1ae24';c.lineWidth=1;for(let y=0;y<512;y+=32){c.beginPath();c.moveTo(0,y);c.bezierCurveTo(160,y-10,350,y+10,512,y);c.stroke();}});water.wrapS=water.wrapT=THREE.RepeatWrapping;water.repeat.set(.05,.05);
  const ocean=new THREE.Mesh(new THREE.ShapeGeometry(waterShape),new THREE.MeshBasicMaterial({map:water,toneMapped:false}));ocean.rotation.x=-Math.PI/2;ocean.position.y=-.04;scene.add(ocean);
  scene.add(ribbon(coast,0,55,-.02,new THREE.MeshBasicMaterial({color:'#c6b995',side:THREE.DoubleSide,toneMapped:false})),ribbon(coast,22,10,-.01,new THREE.MeshBasicMaterial({color:'#6ca8a1',side:THREE.DoubleSide,toneMapped:false})));
  const asphalt=canvasTexture(1024,1024,c=>{
    c.fillStyle='#3a4242';c.fillRect(0,0,1024,1024);
    for(let i=0;i<90000;i++){const size=1+random()*4;c.fillStyle=['#c7c6b91b','#151d2835','#7c858a35'][i%3];c.fillRect(random()*1024,random()*1024,size,size*.65);}
    // Broad, faint resurfacing seams survive mipmaps without covering the racing line.
    c.strokeStyle='#202b3438';c.lineWidth=3;c.beginPath();c.moveTo(0,570);c.lineTo(320,563);c.lineTo(640,577);c.lineTo(1024,570);c.stroke();
  });asphalt.name='asphalt-aggregate';asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;asphalt.anisotropy=16;
  const roadMat=new THREE.MeshBasicMaterial({map:asphalt,side:THREE.DoubleSide,toneMapped:false});
  const gravelTexture=canvasTexture(512,512,c=>{c.fillStyle='#b7aa8b';c.fillRect(0,0,512,512);for(let i=0;i<14000;i++){c.fillStyle=i%2?'#ede0bd80':'#615e4c60';const size=1+random()*5;c.fillRect(random()*512,random()*512,size,size*.7);}});gravelTexture.wrapS=gravelTexture.wrapT=THREE.RepeatWrapping;gravelTexture.anisotropy=16;
  const gravel=new THREE.MeshBasicMaterial({map:gravelTexture,side:THREE.DoubleSide,toneMapped:false});const lineMat=new THREE.MeshStandardMaterial({color:'#fff5da',roughness:.85,side:THREE.DoubleSide});
  const points=[...track.samples,track.samples[0]];
  // Width varies with the physics track; visual barriers sit beyond its collision edge.
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],mid=(a.width+b.width)/2;
    if(i===0||i%12===0){const slice=points.slice(i,Math.min(points.length,i+13));if(slice.length<2)continue;const width=slice.reduce((s,p)=>s+p.width,0)/slice.length;scene.add(ribbon(slice,0,width+54,.0,gravel));scene.add(ribbon(slice,0,width,.025,roadMat));for(const side of [-1,1])scene.add(ribbon(slice,side*(width/2-5),2,.032,lineMat));}
    if(i%3!==0)continue;
    for(const side of [-1,1]){
      const d=mid/2+7,x=(a.x-Math.sin(a.heading)*d*side)*UNIT,z=(a.y+Math.cos(a.heading)*d*side)*UNIT;
      const curb=ribbon(points.slice(i,Math.min(points.length,i+4)),side*d,14,.07,new THREE.MeshBasicMaterial({color:Math.floor(i/3)%2?'#f0e6c9':'#df6751'}));group(x,z).add(curb);
      if(i%9===0){const edge=(mid/2+29)*side,bx=(a.x-Math.sin(a.heading)*edge)*UNIT,bz=(a.y+Math.cos(a.heading)*edge)*UNIT,next=points[Math.min(i+9,points.length-1)],ex=(next.x-Math.sin(next.heading)*edge)*UNIT,ez=(next.y+Math.cos(next.heading)*edge)*UNIT;
        if(track.shortcut.some(p=>Math.hypot(p.x*UNIT-bx,p.y*UNIT-bz)<1.8))continue;const cx=(bx+ex)/2,cz=(bz+ez)/2,len=Math.hypot(ex-bx,ez-bz),yaw=-Math.atan2(ez-bz,ex-bx);box(group(cx,cz),'#315d63',cx,.36,cz,len,.38,.12,yaw);box(group(cx,cz),'#bdcdc0',cx,.58,cz,len,.055,.14,yaw);cylinder(group(bx,bz),'#718882',bx,.29,bz,.055,.6);}

    }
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
  function sign(s:number,side:number,text:string,color='#183e48'){
    const p=track.at(s*track.length),d=(p.width/2+135)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    if(!clearSite('billboard',x,z,2.25))return;
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=-p.heading;
    const local=new THREE.Group();for(const k of [-1,1])box(local,'#466568',k*1.7,1.1,0,.09,2.2,.09);box(local,'#f3e9d5',0,1.85,0,4.4,1.05,.12);g.add(bake(local));
    const board=new THREE.Mesh(new THREE.PlaneGeometry(4.2,.95),new THREE.MeshBasicMaterial({map:labelTexture(text,color)}));board.position.set(0,1.85,-.07*side);board.rotation.y=side>0?Math.PI:0;g.add(board);scene.add(g);
  }
  sign(.016,1,'ROAD HAVOC');sign(.105,1,'SUNSET BAY','#cf6546');sign(.22,-1,'FULL THROTTLE');sign(.46,-1,'HARBOR JUMP','#b17d35');sign(.67,1,'KEEP IT SIDEWAYS');sign(.85,-1,'APEX MOTOR CO.');
  const painted=new Map<number,THREE.Matrix4[]>(),transform=new THREE.Object3D();
  function prop(frame:number,x:number,z:number,w:number,h:number,rotation=0){
    transform.position.set(x,.09,z);transform.rotation.set(-Math.PI/2,0,rotation);transform.scale.set(w,h,1);transform.updateMatrix();
    if(!painted.has(frame))painted.set(frame,[]);painted.get(frame)!.push(transform.matrix.clone());
  }
  // The original atlas supplies every tree, building, stand and harbor prop.
  for(let i=0;i<360;i++){
    const p=track.at(random()*track.length),side=random()>.5?1:-1,d=(p.width/2+65+random()*330)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    const inPit=x>42&&x<53&&z>88&&z<126,inYard=x>125.5&&x<134.7&&z>83.8&&z<105,inCrane=x>134&&x<144&&z>76&&z<86;
    if(inPit||inYard||inCrane||x<31||grandstandSites.some(s=>Math.hypot(s.x-x,s.z-z)<s.radius+1.8)||!clearSite('tree',x,z,1.6))continue;
    prop(0,x,z,2.25,2.25,random()*Math.PI*2);
  }
  for(const [x,z,w,h,frame] of [[47.8,107,6.4,3.4,1],[48,114,4.7,3,6],[65,27,5,5,1],[89,60,5,4,2],[112,112,5,4,6]]){
    if(clearSite('building',x,z,Math.hypot(w,h)/2))prop(frame,x,z,w,h);
  }
  for(const {x,z,rotation,radius} of grandstandSites){
    if(!clearSite('grandstand',x,z,radius,1.5))throw new Error('Grandstand footprint intersects a driving lane');
    prop(7,x,z,6.8,2.9,rotation+Math.PI/2);
  }
  for(let row=0;row<3;row++)for(let col=0;col<5;col++){
    const x=128+row*2.1,z=87+col*3.7;if(clearSite('container',x,z,1.85))prop(3,x,z,1.7,3.2);
  }
  if(clearSite('crane',139,81,4.51))prop(4,139,81,6.3,6.3);
  for(let i=0;i<5;i++)prop(5,18+i%2*4,24+i*24,2.4,5.4,-.2);
  for(const [frame,matrices] of painted){
    const material=new THREE.MeshBasicMaterial({map:illustrationTexture('environment.png',frame,8),transparent:true,alphaTest:.08,side:THREE.DoubleSide,toneMapped:false});
    const sprites=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,matrices.length);
    matrices.forEach((matrix,i)=>sprites.setMatrixAt(i,matrix));sprites.name='painted-scenery';sprites.computeBoundingSphere();scene.add(sprites);
  }
  for(let i=0;i<50;i++){const p=track.at(i/50*track.length),d=p.width/2+38,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;if(!clearSite('lamp',x,z,.21))continue;const g=group(x,z);cylinder(g,'#586d69',x,1.1,z,.045,2.2);box(g,'#d8d1b5',x,2.22,z,.38,.12,.16);}
  // Parking lanes and umbrella seating add human scale without tall occluders.
  for(let i=0;i<12;i++){const x=47+(i%4)*1.3,z=118+Math.floor(i/4)*2.3;if(!clearSite('parked car',x,z,1.15))continue;const g=group(x,z);box(g,'#c4c6a1',x,.01,z,1.1,.015,2);box(g,['#e5cfaa','#618d8b','#da7750'][i%3],x,.36,z,.85,.48,1.65);box(g,'#385660',x,.66,z,.7,.22,.75);}
  for(const f of [.16,.28,.39,.56,.68,.79,.92]){const p=track.at(f*track.length);for(let j=0;j<6;j++){const d=p.width/2+38,x=(p.x-Math.sin(p.heading)*d+Math.cos(p.heading)*j*24)*UNIT,z=(p.y+Math.cos(p.heading)*d+Math.sin(p.heading)*j*24)*UNIT;if(!clearSite('tire stack',x,z,.29))continue;const g=group(x,z);for(let k=0;k<3;k++)cylinder(g,j%3===0?'#e6d9b8':'#314950',x,.13+k*.19,z,.29,.18);}}
  for(const g of sections.values())if(g.children.length)scene.add(bake(g));
  return {ramp:rampGroup};
}
