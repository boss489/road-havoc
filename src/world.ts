import * as THREE from 'three';
import { track } from './track.ts';
import { rng } from './data.ts';
import { UNIT, box, cylinder, rock, bake } from './models.ts';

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
  const groundTexture=canvasTexture(512,512,c=>{c.fillStyle='#76956b';c.fillRect(0,0,512,512);for(let i=0;i<45000;i++){c.fillStyle=random()>.5?'#d5d8a210':'#244f3812';c.fillRect(random()*512,random()*512,1+random()*3,1+random()*2);}});groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;groundTexture.repeat.set(32,32);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,230),new THREE.MeshStandardMaterial({map:groundTexture,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.set(90,-.08,85);ground.receiveShadow=true;scene.add(ground);
  const ocean=new THREE.Mesh(new THREE.PlaneGeometry(160,250),new THREE.MeshStandardMaterial({color:'#4cacae',roughness:.4,metalness:.1}));ocean.rotation.x=-Math.PI/2;ocean.position.set(-50,-.04,85);scene.add(ocean);
  for(let i=0;i<130;i++){const z=i*1.6-20,x=29+Math.sin(z*.07)*.9;rock(group(x,z),'#dac6a0',x,-.08,z,1.3,.25,1.6);if(i%3===0)rock(group(x,z),'#96a49a',x-.7,.15,z,.7,.48,.9);}
  const asphalt=canvasTexture(1024,1024,c=>{
    c.fillStyle='#454d53';c.fillRect(0,0,1024,1024);
    for(let i=0;i<1800;i++){c.fillStyle=random()>.5?'#bcc0b407':'#17212907';c.beginPath();c.ellipse(random()*1024,random()*1024,8+random()*65,5+random()*30,random()*6,0,Math.PI*2);c.fill();}
    for(let i=0;i<90000;i++){const size=1+random()*4;c.fillStyle=['#c7c6b91b','#151d2835','#7c858a35'][i%3];c.fillRect(random()*1024,random()*1024,size,size*.65);}
    // Broad, faint resurfacing seams survive mipmaps without covering the racing line.
    c.strokeStyle='#202b3438';c.lineWidth=3;c.beginPath();c.moveTo(0,570);c.lineTo(320,563);c.lineTo(640,577);c.lineTo(1024,570);c.stroke();
  });asphalt.name='asphalt-aggregate';asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;asphalt.anisotropy=16;
  const roadMat=new THREE.MeshStandardMaterial({map:asphalt,bumpMap:asphalt,bumpScale:.009,roughness:.94,side:THREE.DoubleSide});
  const gravelTexture=canvasTexture(512,512,c=>{c.fillStyle='#b7aa8b';c.fillRect(0,0,512,512);for(let i=0;i<14000;i++){c.fillStyle=i%2?'#ede0bd80':'#615e4c60';const size=1+random()*5;c.fillRect(random()*512,random()*512,size,size*.7);}});gravelTexture.wrapS=gravelTexture.wrapT=THREE.RepeatWrapping;gravelTexture.anisotropy=16;
  const gravel=new THREE.MeshStandardMaterial({map:gravelTexture,roughness:1,side:THREE.DoubleSide});const lineMat=new THREE.MeshStandardMaterial({color:'#fff5da',roughness:.85,side:THREE.DoubleSide});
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
  // Trees and small trackside details are batched into spatial chunks.
  for(let i=0;i<360;i++){
    const p=track.at(random()*track.length),side=random()>.5?1:-1,d=(p.width/2+65+random()*330)*side,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;
    const inPit=x>42&&x<53&&z>88&&z<126,inYard=x>125.5&&x<134.7&&z>83.8&&z<105,inCrane=x>137&&x<141&&z>74.8&&z<87.2;
    if(inPit||inYard||inCrane||x<31||grandstandSites.some(s=>Math.hypot(s.x-x,s.z-z)<s.radius+1.8)||!clearSite('tree',x,z,1.6))continue;
    const g=group(x,z),height=1.5+random()*1.4;cylinder(g,'#786b4e',x,height*.35,z,.11,height*.7);
    for(let k=0;k<3;k++)rock(g,['#527c4d','#608955','#769955'][k],x+Math.cos(k*2.1)*.32,height*(.7+k*.1),z+Math.sin(k*2.1)*.3,.85+random()*.3,.65+random()*.2,.8+random()*.3);
    if(i%3===0)rock(g,'#a5af92',x+.8,.25,z+.5,.5,.35,.4);
  }
  function building(x:number,z:number,w:number,d:number,h:number,color:string,rotation=0){
    if(!clearSite('building',x,z,Math.hypot(w+.24,d+.24)/2))return;
    const local=new THREE.Group();box(local,color,0,h/2,0,w,h,d);box(local,'#e1dbc5',0,h+.07,0,w+.24,.16,d+.24);box(local,'#54717a',0,h+.2,0,w*.8,.1,d*.8);
    for(let i=0;i<Math.floor(w/.8);i++)box(local,'#294a58',-w/2+.45+i*.8,h*.6,-d/2-.01,.48,h*.4,.02);
    for(let i=0;i<Math.floor(w/1.5);i++)box(local,'#d08356',-w/2+.75+i*1.5,.5,-d/2-.03,1.12,1,.03);
    local.position.set(x,0,z);local.rotation.y=rotation;group(x,z).add(local);
  }
  // Pit village along the start straight, low enough to keep the racing line visible.
  building(47.8,107,6.4,3.4,1.5,'#ddd0ac',Math.PI/2);building(48,114,4.7,3,2,'#a8bcb1',Math.PI/2);
  const pit=group(44,103);for(let i=0;i<5;i++){if(!clearSite('pit canopy',44.2,100+i*1.3,1.02))continue;box(pit,i%2?'#e28a5d':'#eddfb8',44.2,.9,100+i*1.3,1.7,.12,1.1);for(const k of [-1,1])cylinder(pit,'#536b69',44.2+k*.7,.45,100+i*1.3,.035,.9);}
  // Anchor stands to the track normal and reserve their entire footprint behind the verge.
  for(const {x,z,rotation,radius} of grandstandSites){
    if(!clearSite('grandstand',x,z,radius,1.5))throw new Error('Grandstand footprint intersects a driving lane');
    const g=new THREE.Group();box(g,'#b5b49b',0,.025,0,2.9,.05,7);
    for(let row=0;row<4;row++){box(g,'#b8c3bc',row*.5-.75,.17+row*.17,0,.6,.35+row*.34,6.5);box(g,'#e6dfc9',row*.5-.75,.37+row*.34,0,.62,.06,6.5);for(let j=0;j<18;j++){const x=row*.5-.75,y=.55+row*.34,z=(j-8.5)*.33;box(g,['#e58054','#f3dfae','#548b91','#3e5264'][Math.floor(random()*4)],x,y,z,.18,.28,.17);rock(g,'#d6ae80',x,y+.2,z,.09,.1,.09);}}
    for(const end of [-1,1]){box(g,'#36565d',0,.9,end*3.35,2.8,.06,.055);for(const k of [-1,1])box(g,'#36565d',k*1.3,.45,end*3.35,.06,.9,.06);}
    g.position.set(x,0,z);g.rotation.y=rotation;group(x,z).add(g);
  }
  // Harbor shipping yard and cranes sit behind the eastern barrier.
  for(let row=0;row<3;row++)for(let col=0;col<5;col++){const x=128+row*2.1,z=87+col*3.7;if(!clearSite('container',x,z,1.85))continue;const g=group(x,z),color=['#d77c51','#548a8a','#dbb367','#728d72'][(row+col)%4];box(g,color,x,.65,z,1.7,1.3,3.2);for(let k=0;k<9;k++)box(g,'#ffffff',x-.86,.65,z-1.35+k*.3,.02,.99,.035);}
  const crane=group(139,80);if(clearSite('crane',139,81,4.51)){for(const z of [78,84])box(crane,'#e1ae52',139,2.1,z,.35,4.2,.35);box(crane,'#e1ae52',139,4.3,81,.5,.4,9);box(crane,'#6e7970',139,3.4,77,.06,1.8,.06);}
  for(let i=0;i<50;i++){const p=track.at(i/50*track.length),d=p.width/2+38,x=(p.x-Math.sin(p.heading)*d)*UNIT,z=(p.y+Math.cos(p.heading)*d)*UNIT;if(!clearSite('lamp',x,z,.21))continue;const g=group(x,z);cylinder(g,'#586d69',x,1.1,z,.045,2.2);box(g,'#d8d1b5',x,2.22,z,.38,.12,.16);}
  // Parking lanes and umbrella seating add human scale without tall occluders.
  for(let i=0;i<12;i++){const x=47+(i%4)*1.3,z=118+Math.floor(i/4)*2.3;if(!clearSite('parked car',x,z,1.15))continue;const g=group(x,z);box(g,'#c4c6a1',x,.01,z,1.1,.015,2);box(g,['#e5cfaa','#618d8b','#da7750'][i%3],x,.36,z,.85,.48,1.65);box(g,'#385660',x,.66,z,.7,.22,.75);}
  for(const f of [.16,.28,.39,.56,.68,.79,.92]){const p=track.at(f*track.length);for(let j=0;j<6;j++){const d=p.width/2+38,x=(p.x-Math.sin(p.heading)*d+Math.cos(p.heading)*j*24)*UNIT,z=(p.y+Math.cos(p.heading)*d+Math.sin(p.heading)*j*24)*UNIT;if(!clearSite('tire stack',x,z,.29))continue;const g=group(x,z);for(let k=0;k<3;k++)cylinder(g,j%3===0?'#e6d9b8':'#314950',x,.13+k*.19,z,.29,.18);}}
  for(const g of sections.values())if(g.children.length)scene.add(bake(g));
  return {ramp:rampGroup};
}
