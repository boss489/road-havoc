import * as THREE from 'three';
import { CARS, STEP, ITEMS, angleDelta, clamp, type Item } from './data.ts';
import type { Controls } from './input.ts';
import { Race, type Racer, type RaceEvent, type Hazard } from './race.ts';
import type { Profile, Ghost } from './storage.ts';
import { track } from './track.ts';
import { buildWorld, canvasTexture, labelTexture } from './world.ts';
import { createCar, UNIT } from './models.ts';
import { sound } from './audio.ts';
import { ITEM_ART, itemColor } from './item-art.ts';

interface CarView {body:THREE.Group;shadow:THREE.Mesh;label:THREE.Sprite;shield:THREE.Mesh;armor:THREE.Group;ram:THREE.Mesh;flames:THREE.Mesh[]}
interface Effect {event:RaceEvent;started:number;object:THREE.Group;duration:number}
interface Particle {x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;max:number;size:number;color:THREE.Color;smoke:boolean}
const ringGeo=new THREE.TorusGeometry(1,.025,5,48),ballGeo=new THREE.IcosahedronGeometry(1,1),cubeGeo=new THREE.BoxGeometry(1,1,1);
const flatMaterial=(color:THREE.ColorRepresentation,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide});
const mesh=(geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,opacity=1)=>new THREE.Mesh(geometry,flatMaterial(color,opacity));
function release(object:THREE.Object3D){object.removeFromParent();object.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Sprite){const materials=Array.isArray(o.material)?o.material:[o.material];for(const m of materials)if(m.userData.owned){if(m.userData.ownedMap)m.map?.dispose();m.dispose();}if(o.userData.ownedGeometry)o.geometry.dispose();}});}
export class RoadScene {
  race?:Race;profile!:Profile;controls!:Controls;onFrame:(race:Race,fps:number)=>void=()=>{};onFinish:(race:Race)=>void=()=>{};onEvent:(event:RaceEvent)=>void=()=>{};
  renderer!:THREE.WebGLRenderer;world=new THREE.Scene();camera=new THREE.PerspectiveCamera(38,1,.1,350);sun=new THREE.DirectionalLight('#fff0d3',3.1);
  views:CarView[]=[];pickupViews:THREE.Group[]=[];hazardViews=new Map<number,THREE.Group>();projectileViews=new Map<number,THREE.Group>();itemEffects:Effect[]=[];
  ghost?:Ghost;ghostImage?:THREE.Group;ghostIndex=0;
  accumulator=0;cameraAngle=.45;cameraX=0;cameraY=0;resultDelay=0;finished=false;lastCountdown=-1;frameCount=0;fps=60;lastTime=0;shake=0;
  particles:Particle[]=[];particleMesh=new THREE.InstancedMesh(ballGeo,new THREE.MeshBasicMaterial({transparent:true,opacity:.72,depthWrite:false}),400);
  skidMesh=new THREE.InstancedMesh(cubeGeo,new THREE.MeshBasicMaterial({color:'#242e30',transparent:true,opacity:.34,depthWrite:false}),1200);skidCount=0;targetRing=mesh(ringGeo,'#ff8167',.8);
  matrix=new THREE.Object3D();iconTextures=new Map<Item,THREE.Texture>();shadowTexture!:THREE.Texture;
  mount(){
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor('#94b5ad');this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.02;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    document.querySelector('#game')!.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Sunset Bay 3D 레이스');
    this.world.add(new THREE.HemisphereLight('#dbf0ff','#6b7851',1.55));this.world.add(this.sun);this.world.add(this.sun.target);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-27;this.sun.shadow.camera.right=27;this.sun.shadow.camera.top=27;this.sun.shadow.camera.bottom=-27;this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=110;this.sun.shadow.normalBias=.025;this.sun.shadow.bias=-.0001;
    buildWorld(this.world);this.targetRing.rotation.x=-Math.PI/2;this.targetRing.scale.setScalar(1.2);this.targetRing.visible=false;this.world.add(this.targetRing);this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.particleMesh.frustumCulled=false;this.particleMesh.count=0;this.world.add(this.particleMesh);this.skidMesh.count=0;this.skidMesh.frustumCulled=false;this.world.add(this.skidMesh);
    this.shadowTexture=canvasTexture(64,64,c=>{const g=c.createRadialGradient(32,32,4,32,32,31);g.addColorStop(0,'#152d30aa');g.addColorStop(1,'#152d3000');c.fillStyle=g;c.fillRect(0,0,64,64);});
    for(const item of ITEMS)this.iconTextures.set(item,canvasTexture(128,128,c=>{c.fillStyle='#163640';c.beginPath();c.roundRect(8,8,112,112,24);c.fill();c.strokeStyle=itemColor(item);c.lineWidth=7;c.stroke();c.save();c.translate(23,22);c.scale(3.4,3.4);c.strokeStyle='#fff9df';c.lineWidth=1.7;c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(ITEM_ART[item].path));c.restore();}));
    this.resize();window.addEventListener('resize',()=>this.resize());this.renderer.setAnimationLoop(time=>this.update(time));
    this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();if(this.race&&!this.race.paused)this.controls.onPause?.();});
  }
  resize(){if(!this.renderer)return;const q=this.profile.settings.quality;this.renderer.setPixelRatio(q==='low'?.8:q==='medium'?1:Math.min(devicePixelRatio,q==='high'?1.75:matchMedia('(pointer:coarse)').matches?1:1.3));this.renderer.setSize(innerWidth,innerHeight);this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.shadowMap.enabled=q!=='low';const shadowSize=q==='high'?2048:1024;if(this.sun.shadow.mapSize.x!==shadowSize){this.sun.shadow.mapSize.set(shadowSize,shadowSize);this.sun.shadow.map?.dispose();this.sun.shadow.map=null;}if(this.race){this.updateCamera(0,1,true);this.renderer.render(this.world,this.camera);}}
  startRace(race:Race,profile:Profile){
    this.race=race;this.profile=profile;this.resize();this.accumulator=0;this.finished=false;this.resultDelay=0;this.lastCountdown=-1;this.ghostIndex=0;this.particles=[];this.skidCount=0;this.skidMesh.count=0;
    for(const v of this.views){release(v.body);release(v.shadow);release(v.label);}for(const p of this.pickupViews)release(p);for(const v of [...this.hazardViews.values(),...this.projectileViews.values()])release(v);for(const fx of this.itemEffects)release(fx.object);this.hazardViews.clear();this.projectileViews.clear();this.itemEffects=[];
    this.views=race.racers.map(r=>{
      const body=createCar(r.body.spec,r.id===0?profile.paints[profile.selected]||r.body.spec.color:r.body.spec.color,r.id===0?profile.cosmetics[profile.selected]:[]);
      body.traverse(o=>{if(o instanceof THREE.Mesh)o.userData.ownedGeometry=true;});
      const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.8,2.8),new THREE.MeshBasicMaterial({map:this.shadowTexture,transparent:true,depthWrite:false,opacity:.6}));shadow.rotation.x=-Math.PI/2;shadow.userData.ownedGeometry=true;shadow.material.userData.owned=true;
      const material=new THREE.SpriteMaterial({map:labelTexture(r.id===0?'YOU':r.name,r.id===0?'#e77a45':'#183b45'),depthTest:false,transparent:true});material.userData.owned=true;material.userData.ownedMap=true;const label=new THREE.Sprite(material);label.scale.set(r.id===0?1.1:1.4,.32,1);label.renderOrder=5;
      const shield=mesh(new THREE.SphereGeometry(1,16,10),'#81e7ed',.15);shield.scale.set(1.05,.85,1.35);shield.position.y=.55;shield.userData.ownedGeometry=true;shield.material.userData.owned=true;body.add(shield);
      const armor=new THREE.Group();for(const side of [-1,1])for(let i=0;i<3;i++){const plate=mesh(cubeGeo,'#c1d6b1');plate.scale.set(.12,.3,.35);plate.position.set(side*.68,.4,(i-1)*.45);plate.material.userData.owned=true;armor.add(plate);}body.add(armor);
      const ram=mesh(cubeGeo,'#ffb14f');ram.scale.set(1.45,.26,.18);ram.position.set(0,.36,-1.14);ram.material.userData.owned=true;body.add(ram);
      const flames=[-1,1].map(side=>{const f=mesh(new THREE.ConeGeometry(.12,1,8),'#75efff',.9);f.rotation.x=Math.PI/2;f.position.set(side*.25,.23,1.35);f.userData.ownedGeometry=true;f.material.userData.owned=true;body.add(f);return f;});
      if(r.id===0&&profile.cosmetics[profile.selected]?.includes('glow')){const glow=mesh(ringGeo,'#70ffe0',.65);glow.rotation.x=-Math.PI/2;glow.scale.set(.7,1.1,1);glow.position.y=.03;glow.material.userData.owned=true;body.add(glow);}this.world.add(body,shadow,label);return {body,shadow,label,shield,armor,ram,flames};
    });
    this.pickupViews=race.pickups.map(p=>{
      const group=new THREE.Group();group.position.set(p.x*UNIT,.1,p.y*UNIT);
      if(p.kind==='item'){
        const shell=mesh(new THREE.OctahedronGeometry(.55),'#e3dcb5',.6);shell.userData.ownedGeometry=true;shell.material.userData.owned=true;group.add(shell);
        const material=new THREE.SpriteMaterial({map:this.iconTextures.get('gun'),transparent:true});material.userData.owned=true;const icon=new THREE.Sprite(material);icon.scale.set(.9,.9,.9);group.add(icon);
        const ring=mesh(ringGeo,'#8af3d4',.6);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(.65);ring.position.y=-.75;ring.material.userData.owned=true;group.add(ring);
      }else if(p.kind==='boost'){
        for(let i=0;i<4;i++)for(const side of [-1,1]){const arrow=mesh(cubeGeo,'#b6f5cd');arrow.scale.set(.12,.035,1.1);arrow.position.set(i*.48-.7,0,side*.45);arrow.rotation.y=side*.8;arrow.material.userData.owned=true;group.add(arrow);}group.rotation.y=-track.at(p.s).heading;
      }
      this.world.add(group);return group;
    });
    release(this.ghostImage??new THREE.Group());this.ghostImage=undefined;
    if(this.ghost&&race.mode==='time'){
      this.ghostImage=createCar(CARS.find(c=>c.id===this.ghost!.car)??CARS[0],'#a6f7ea');this.ghostImage.traverse(o=>{if(o instanceof THREE.Mesh){o.userData.ownedGeometry=true;o.material=new THREE.MeshBasicMaterial({color:'#84d9db',transparent:true,opacity:.3,depthWrite:false});o.material.userData.owned=true;o.castShadow=false;}});this.world.add(this.ghostImage);
    }
    const b=race.player.body;this.cameraX=b.x;this.cameraY=b.y;this.cameraAngle=this.profile.settings.rotation>0?-b.heading-Math.PI/2+.38:.4;this.updateCamera(.1,1,true);this.drawTrackObjects();for(const r of race.racers)this.drawCar(r,0,1);this.renderer.render(this.world,this.camera);
  }
  update(time:number){
    const ms=this.lastTime?time-this.lastTime:16.67;this.lastTime=time;const race=this.race;if(!race||race.paused)return;const dt=Math.min(.1,ms/1000);this.fps+=((1000/Math.max(1,ms))-this.fps)*.025;this.frameCount++;
    if(!race.playerAutopilot&&!race.player.finished)race.player.input=this.controls.read(this.profile.settings);
    this.accumulator+=dt*(race.result?.3:1);let steps=0;while(this.accumulator>=STEP&&steps<12){race.update(STEP);this.accumulator-=STEP;steps++;}if(steps===12)this.accumulator=Math.min(this.accumulator,STEP);
    const t=clamp(this.accumulator/STEP,0,1);this.updateCamera(dt,t);
    for(const r of race.racers)this.drawCar(r,dt,t);this.drawTrackObjects();this.drawGhost();
    for(const event of race.events)this.effect(event);race.events.length=0;this.animateEffects(dt);
    const count=Math.ceil(race.countdown);if(count!==this.lastCountdown&&count>=0){this.lastCountdown=count;sound.tone(count>0?520:1040,count>0?.15:.45,'sine',.16);}sound.update(race.player.body,false);
    this.renderer.render(this.world,this.camera);if(this.frameCount%3===0)this.onFrame(race,this.fps);
    if(race.result&&!this.finished){this.resultDelay+=dt;if(this.resultDelay>1.7){this.finished=true;race.paused=true;this.onFinish(race);}}
  }
  updateCamera(dt:number,t:number,immediate=false){
    const r=this.race!,b=r.player.body,heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t,rotation=this.profile.settings.rotation,landscape=innerWidth>innerHeight&&innerHeight<550;
    if(rotation>0)this.cameraAngle+=angleDelta(-heading-Math.PI/2+.38,this.cameraAngle)*Math.min(1,dt*(1+rotation*2));else this.cameraAngle=.4;
    const speed=Math.hypot(b.vx,b.vy),look=landscape?0:innerHeight>innerWidth?95:120;
    const tx=b.px+(b.x-b.px)*t+Math.cos(heading)*look,ty=b.py+(b.y-b.py)*t+Math.sin(heading)*look;
    const smooth=immediate?1:1-Math.exp(-dt*8);this.cameraX+=(tx-this.cameraX)*smooth;this.cameraY+=(ty-this.cameraY)*smooth;
    // Portrait framing keeps both verges visible; at speed the lens pulls back gently.
    const distance=(landscape?26:innerHeight>innerWidth?30:34)+speed*.007+(b.boosting?1.5:0),angle=this.cameraAngle;
    this.shake=Math.max(0,this.shake-dt*3);const jitter=this.profile.settings.shake?Math.sin(r.time*90)*this.shake*.12:0;
    const target=new THREE.Vector3(this.cameraX*UNIT,0,this.cameraY*UNIT);this.camera.position.set(target.x+Math.sin(angle)*distance*.57+jitter,distance*.82,target.z+Math.cos(angle)*distance*.57);this.camera.lookAt(target);
    this.sun.position.set(target.x-18,35,target.z+12);this.sun.target.position.copy(target);this.sun.target.updateMatrixWorld();
  }
  drawCar(r:Racer,dt:number,t=clamp(this.accumulator/STEP,0,1)){
    const b=r.body,v=this.views[r.id],x=(b.px+(b.x-b.px)*t)*UNIT,z=(b.py+(b.y-b.py)*t)*UNIT,heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t;
    const lift=clamp(b.z/30,0,1),height=b.z*UNIT*1.8+(b.z>0?.5*(b.vz>0?1:clamp(b.z/8,0,1)):0);
    let rampHeight=0;const ramp=track.shortcut[14],dx=b.x-ramp.x,dy=b.y-ramp.y,along=dx*Math.cos(ramp.heading)+dy*Math.sin(ramp.heading),side=-dx*Math.sin(ramp.heading)+dy*Math.cos(ramp.heading);
    if(b.z===0&&along>-110&&along<0&&Math.abs(side)<60)rampHeight=(1+along/110)*.56;
    v.body.position.set(x,height+rampHeight+.07,z);v.body.rotation.y=-heading-Math.PI/2;v.body.rotation.x=b.z>0?clamp(b.vz*.0015,-.15,.18):rampHeight>0?-.19:clamp(-b.acceleration*.00012,-.025,.025);v.body.rotation.z=b.z>0?0:clamp(b.lateralSpeed*.0007,-.075,.075);
    v.body.scale.setScalar(1+lift*.4);v.body.visible=r.destroyed<=0||Math.sin(this.race!.time*20)>0;
    v.shadow.position.set(x+height*.28,.04,z+height*.22);v.shadow.rotation.z=heading+Math.PI/2;v.shadow.scale.setScalar(1-lift*.16);(v.shadow.material as THREE.Material).opacity=.6-lift*.25;
    v.label.position.set(x,height+1.8,z);v.label.visible=r.destroyed<=0&&(r.id===0||Math.hypot(b.x-this.cameraX,b.y-this.cameraY)<450);
    v.shield.visible=b.shieldTime>0||(b.invincible>0&&r.respawns>0);v.shield.rotation.y=this.race!.time;v.armor.visible=b.armorTime>0;v.ram.visible=b.ramTime>0;
    for(const f of v.flames){f.visible=b.boosting;f.scale.y=.8+Math.sin(this.race!.time*44)*.2;}
    for(const [i,wheel] of (v.body.userData.wheels as THREE.Group[]).entries())if(i<2)wheel.rotation.y=-b.steeringAngle;
    if(dt===0)return;const nearby=Math.hypot(b.x-this.cameraX,b.y-this.cameraY)<900;
    if(nearby&&b.drifting&&Math.abs(b.lateralSpeed)>35&&b.z===0&&this.frameCount%3===0){
      for(const side of [-1,1]){const px=x-Math.cos(heading)*.6-Math.sin(heading)*side*.4,pz=z-Math.sin(heading)*.6+Math.cos(heading)*side*.4;this.emitParticles(px,.15,pz,'#d2d3bb',1,true,.18);if(b.driftCharge>.25)this.emitParticles(px,.12,pz,b.driftCharge>2.4?'#cd87ff':b.driftCharge>1.25?'#ffbd67':'#80e9ff',1,false,.08);this.matrix.position.set(px,.04,pz);this.matrix.scale.set(.11,.012,.42);this.matrix.rotation.set(0,-heading-Math.PI/2,0);this.matrix.updateMatrix();this.skidMesh.setMatrixAt(this.skidCount%1200,this.matrix.matrix);this.skidCount++;this.skidMesh.count=Math.min(1200,this.skidCount);this.skidMesh.instanceMatrix.needsUpdate=true;}
    }
    if(nearby&&(b.empTime>0||b.disrupted>0)&&this.frameCount%5===0)this.emitParticles(x,.6+height,z,b.empTime>0?'#80d9ff':'#e0a0ff',2,false,.08);
    if(nearby&&b.hp<b.maxHp*.5&&this.frameCount%5===0)this.emitParticles(x,.7+height,z,b.hp<b.maxHp*.25?'#5a6261':'#c6c7b8',1,true,.15);
    if(nearby&&b.boosting&&this.frameCount%3===0)this.emitParticles(x-Math.cos(heading),.25+height,z-Math.sin(heading),'#9ef6ff',1,false,.12);
  }
  drawGhost(){if(!this.ghost||!this.ghostImage)return;const frames=this.ghost.frames,race=this.race!;while(this.ghostIndex<frames.length-2&&frames[this.ghostIndex+1][0]<race.time)this.ghostIndex++;const a=frames[this.ghostIndex],b=frames[this.ghostIndex+1]??a;if(!a)return;const t=clamp((race.time-a[0])/Math.max(.001,b[0]-a[0]),0,1);this.ghostImage.position.set((a[1]+(b[1]-a[1])*t)*UNIT,.1,(a[2]+(b[2]-a[2])*t)*UNIT);this.ghostImage.rotation.y=-a[3]-angleDelta(b[3],a[3])*t-Math.PI/2;this.ghostImage.visible=race.time<this.ghost.time&&race.countdown<=0;}
  drawTrackObjects(){
    const race=this.race!;
    race.pickups.forEach((p,i)=>{const v=this.pickupViews[i];v.visible=p.cooldown<=0&&(p.kind!=='item'||race.mode!=='time');if(p.kind==='item'){
      const item=ITEMS[(Math.floor(race.time*1.4)+i*3)%ITEMS.length];v.position.y=.95+Math.sin(race.time*3+i)*.12;v.children[0].rotation.set(race.time*.4,race.time*.9,.35);((v.children[1] as THREE.Sprite).material as THREE.SpriteMaterial).map=this.iconTextures.get(item)!;((v.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(ITEM_ART[item].color);
    }});
    const ids=new Set(race.hazards.map(h=>h.id));for(const [id,v] of this.hazardViews)if(!ids.has(id)){release(v);this.hazardViews.delete(id);}
    for(const h of race.hazards){let v=this.hazardViews.get(h.id);if(!v){v=this.createHazard(h);this.hazardViews.set(h.id,v);this.world.add(v);}v.position.set(h.x*UNIT,.08,h.y*UNIT);if(h.type==='mine')(v.children[1] as THREE.Mesh).scale.setScalar(.8+Math.sin(race.time*12)*.2);if(h.type==='airstrike'){v.children[1].rotation.z=race.time*2;const missile=v.children[2];missile.position.y=Math.max(0,h.arm)*12;missile.visible=h.arm<.65;}}
    const target=race.projectiles.find(p=>p.type==='missile'&&p.owner===0),targetBody=target?race.racers[target.target]?.body:undefined;this.targetRing.visible=!!targetBody;if(targetBody)this.targetRing.position.set(targetBody.x*UNIT,.1,targetBody.y*UNIT);
    const projectileIds=new Set(race.projectiles.map(p=>p.id));for(const [id,v] of this.projectileViews)if(!projectileIds.has(id)){release(v);this.projectileViews.delete(id);}
    for(const p of race.projectiles){let v=this.projectileViews.get(p.id);if(!v){v=new THREE.Group();const body=mesh(cubeGeo,p.type==='missile'?'#f9ead0':'#fff4b0');body.scale.set(p.type==='missile'?.2:.065,.11,p.type==='missile'?.6:.65);v.add(body);const tail=mesh(cubeGeo,'#ffa14e',.8);tail.scale.set(.12,.12,.65);tail.position.z=.45;v.add(tail);v.traverse(o=>{if(o instanceof THREE.Mesh)o.material.userData.owned=true;});this.world.add(v);this.projectileViews.set(p.id,v);}v.position.set(p.x*UNIT,.5,p.y*UNIT);v.rotation.y=-p.heading-Math.PI/2;if(p.type==='missile'&&this.frameCount%3===0)this.emitParticles(p.x*UNIT,.45,p.y*UNIT,'#d0cdb6',1,true,.12);}
  }
  createHazard(h:Hazard){
    const v=new THREE.Group();if(h.type==='crate'){const crate=mesh(cubeGeo,'#be9361');crate.scale.set(1,.9,1);crate.position.y=.4;v.add(crate);for(const side of [-1,1]){const band=mesh(cubeGeo,'#efd7a1');band.scale.set(.08,.92,1.03);band.position.set(side*.3,.4,0);v.add(band);}}
    if(h.type==='oil'){for(let i=0;i<3;i++){const slick=mesh(new THREE.CircleGeometry(1,32),['#292c43','#70607d','#719b99'][i],i===0?.85:.4);slick.userData.ownedGeometry=true;slick.rotation.x=-Math.PI/2;slick.scale.set(1.6-i*.25,1.05-i*.18,1);slick.position.y=i*.006;v.add(slick);}}
    if(h.type==='mine'){const base=mesh(new THREE.CylinderGeometry(.42,.5,.18,10),'#42585d');base.userData.ownedGeometry=true;base.position.y=.08;v.add(base);const light=mesh(ballGeo,'#ff685c');light.scale.setScalar(.16);light.position.y=.2;v.add(light);}
    if(h.type==='airstrike'){const radius=h.radius*UNIT;for(let i=0;i<2;i++){const ring=mesh(ringGeo,i?'#ffe0a1':'#ff7455',.9);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(radius*(i?.5:1));v.add(ring);}const rocket=mesh(new THREE.ConeGeometry(.22,1.6,8),'#ffca7c');rocket.userData.ownedGeometry=true;rocket.rotation.z=Math.PI;v.add(rocket);}
    v.traverse(o=>{if(o instanceof THREE.Mesh)o.material.userData.owned=true;});return v;
  }
  emitParticles(x:number,y:number,z:number,color:THREE.ColorRepresentation,count:number,smoke=false,size=.15){
    const max=this.profile.settings.quality==='low'?100:400;
    for(let i=0;i<count&&this.particles.length<max;i++){const life=smoke?.7+Math.random()*.5:.3+Math.random()*.45;this.particles.push({x,y,z,vx:(Math.random()-.5)*(smoke?.8:4),vy:smoke?.7+Math.random():1+Math.random()*3,vz:(Math.random()-.5)*(smoke?.8:4),life,max:life,size,color:new THREE.Color(color),smoke});}
  }
  effect(e:RaceEvent){
    const b=this.race!.player.body,near=Math.hypot(e.x-b.x,e.y-b.y)<1000;if(near)sound.effect(e.type);
    if(near&&(e.type==='collision'||e.type==='explosion')){this.emitParticles(e.x*UNIT,.3,e.y*UNIT,e.type==='explosion'?'#ffb755':'#ffe0a3',e.type==='explosion'?32:10,false,.13);if(e.type==='explosion')this.emitParticles(e.x*UNIT,.5,e.y*UNIT,'#657573',14,true,.3);if(e.racer===0)this.shake=Math.min(1,e.value);}
    if(near&&e.item&&['item','pickup','explosion'].includes(e.type)){
      if(e.type==='item')sound.item(e.item);const object=new THREE.Group();object.position.set(e.x*UNIT,.15,e.y*UNIT);const color=ITEM_ART[e.item].color;
      const ring=mesh(ringGeo,color,.9);ring.rotation.x=-Math.PI/2;object.add(ring);
      if(['emp','jammer','shock'].includes(e.item)){for(let i=0;i<3;i++){const r=mesh(ringGeo,color,.8);r.rotation.set(i*Math.PI/3,0,Math.PI/3);object.add(r);}}
      else if(e.item==='repair'){for(let i=0;i<4;i++){const cross=new THREE.Group();for(let j=0;j<2;j++){const bar=mesh(cubeGeo,'#b2f5b4');bar.scale.set(j?.08:.35,j?.35:.08,.08);cross.add(bar);}cross.position.set(Math.cos(i*Math.PI/2)*.8,.5,Math.sin(i*Math.PI/2)*.8);object.add(cross);}}
      else if(['shield','armor','ram'].includes(e.item)){const shell=mesh(new THREE.IcosahedronGeometry(1,1),color,.12);shell.userData.ownedGeometry=true;object.add(shell);}
      else {for(let i=0;i<6;i++){const spark=mesh(cubeGeo,color);spark.scale.set(.08,.5,.08);spark.position.set(Math.cos(i*Math.PI/3),.3,Math.sin(i*Math.PI/3));spark.rotation.z=i;object.add(spark);}}
      object.traverse(o=>{if(o instanceof THREE.Mesh)o.material.userData.owned=true;});this.world.add(object);
      const limit=this.profile.settings.quality==='low'?20:48;if(this.itemEffects.length>=limit)release(this.itemEffects.shift()!.object);this.itemEffects.push({event:e,started:this.race!.time,object,duration:1.1});this.emitParticles(e.x*UNIT,.4,e.y*UNIT,color,10,false,.1);
    }
    this.onEvent(e);
  }
  animateEffects(dt:number){
    const time=this.race!.time;this.itemEffects=this.itemEffects.filter(fx=>{const age=time-fx.started;if(age>=fx.duration){release(fx.object);return false;}const e=fx.event,follow=e.type==='item'&&e.item&&['repair','shield','armor','nitro','ram'].includes(e.item);if(follow)fx.object.position.copy(this.views[e.racer].body.position);const radius=e.item==='emp'?7:e.item==='shock'?4:e.item==='jammer'?5:1.5;fx.object.scale.setScalar(.35+age*radius);fx.object.traverse(o=>{if(o instanceof THREE.Mesh){o.material.transparent=true;o.material.opacity=Math.max(0,(1-age/fx.duration)*(o.geometry.type==='IcosahedronGeometry'?.15:.8));}});return true;});
    this.particles=this.particles.filter(p=>p.life>dt);this.particleMesh.count=this.particles.length;
    this.particles.forEach((p,i)=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(!p.smoke)p.vy-=7*dt;const age=1-p.life/p.max,s=p.size*(p.smoke?1+age*2:1)*Math.min(1,p.life*5);this.matrix.position.set(p.x,Math.max(.05,p.y),p.z);this.matrix.rotation.set(age*3,age*2,0);this.matrix.scale.setScalar(s);this.matrix.updateMatrix();this.particleMesh.setMatrixAt(i,this.matrix.matrix);this.particleMesh.setColorAt(i,p.color);});this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
  }
}
