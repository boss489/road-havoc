import {appearance} from './club.ts';
import {AutoQuality,renderBudget,type QualityLevel} from './auto-quality.ts';
import { sectorMarkers } from './sector-markers.ts';
import { patrolView } from './patrol-view.ts';
import { hasDistrict } from './traffic.ts';
import * as THREE from 'three';
import { CARS, STEP, ITEMS, angleDelta, clamp, type Item } from './data.ts';
import type { Controls } from './input.ts';
import { Race, type Racer, type RaceEvent, type Hazard } from './race.ts';
import type { Profile, Ghost } from './storage.ts';
import { track, type Track } from './track.ts';
import { slopeAt,type Surface } from './terrain.ts';
import { laneUser, roadUser } from './street-vehicles.ts';
import { rockMarker } from './magma.ts';
import { CIRCUITS } from './circuits.ts';
import { buildWorld, canvasTexture, labelTexture } from './world.ts';
import { createCar, UNIT, matte, paint } from './models.ts';
import { sound } from './audio.ts';
import { trafficImpact } from './traffic-impact.ts';
import { ITEM_ART, itemColor } from './item-art.ts';
import { createItemModel, createItemEffect, effectMesh, glowTexture } from './item-visuals.ts';

interface CarView {body:THREE.Group;shadow:THREE.Mesh;label:THREE.Sprite;shield:THREE.Group;armor:THREE.Group;ram:THREE.Mesh;flames:THREE.Mesh[];emission:number;boosting:boolean;driftEmission:number;wheelEmission:number;skid?:{x:number;z:number;heading:number}}
interface Effect {event:RaceEvent;started:number;object:THREE.Group;duration:number;animate:(age:number)=>void}
interface Particle {x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;max:number;size:number;color:THREE.Color;smoke:boolean;surface?:Surface;chip?:boolean}
const ringGeo=new THREE.TorusGeometry(1,.025,6,64),ballGeo=new THREE.IcosahedronGeometry(1,2),cubeGeo=new THREE.BoxGeometry(1,1,1),coneGeo=new THREE.ConeGeometry(1,1,12),discGeo=new THREE.CylinderGeometry(1,1,1,32);
const flatMaterial=(color:THREE.ColorRepresentation,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide});
const mesh=(geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,opacity=1)=>new THREE.Mesh(geometry,flatMaterial(color,opacity));
function release(object:THREE.Object3D){object.removeFromParent();object.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Sprite){const materials=Array.isArray(o.material)?o.material:[o.material];for(const m of materials)if(m.userData.owned){if(m.userData.ownedMap)m.map?.dispose();m.dispose();}if(o.userData.ownedGeometry)o.geometry.dispose();}});}
function driverLabel(race:Race,r:Racer){
  const style=race.nitroStyle(r);
  if(!style)return r.id===race.localId?labelTexture('YOU','#e77a45'):labelTexture(r.name,'#183b45');
  return canvasTexture(512,96,c=>{
    c.fillStyle='#102c38';c.fillRect(0,0,512,96);
    c.fillStyle={RUSH:'#ffac72',LATE:'#81f3e0',GUARD:'#e1c1ff'}[style];
    c.fillRect(302,0,210,96);
    c.textAlign='center';c.textBaseline='middle';c.font='900 62px sans-serif';
    c.fillStyle='#fff4df';c.fillText(r.name,151,51,274);
    c.fillStyle='#102331';c.fillText(style,407,51,185);
  });
}
export class RoadScene {
  scenery=new THREE.Group();region=-1;
  private markers?:ReturnType<typeof sectorMarkers>;
  private patrol?:ReturnType<typeof patrolView>;
  private laneUsers:ReturnType<typeof laneUser>[]=[];
  private roadUsers:ReturnType<typeof roadUser>[]=[];
  private rockMarkers:ReturnType<typeof rockMarker>[]=[];
  chargePath=new THREE.Group();
  chargeMark=mesh(ringGeo,'#ffca55');
  autoQuality=new AutoQuality();private lastQuality?:QualityLevel;
  race?:Race;profile!:Profile;controls!:Controls;onFrame:(race:Race,fps:number,full:boolean)=>void=()=>{};onFinish:(race:Race)=>void=()=>{};onEvent:(event:RaceEvent)=>void=()=>{};
  renderer!:THREE.WebGLRenderer;world=new THREE.Scene();camera=new THREE.PerspectiveCamera(38,1,.1,350);sun=new THREE.DirectionalLight('#fff0d3',3.1);
  views:CarView[]=[];pickupViews:THREE.Group[]=[];hazardViews=new Map<number,THREE.Group>();projectileViews=new Map<number,THREE.Group>();itemEffects:Effect[]=[];
  ghost?:Ghost;ghostImage?:THREE.Group;ghostIndex=0;
  accumulator=0;cameraAngle=.45;cameraX=0;cameraY=0;resultDelay=0;finished=false;lastCountdown=-1;frameCount=0;fps=60;lastTime=0;shake=0;boostLens=0;impactX=0;impactY=0;
  particles:Particle[]=[];particleMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:glowTexture,transparent:true,opacity:.7,depthWrite:false}),400);
  chips=new THREE.InstancedMesh(cubeGeo,new THREE.MeshBasicMaterial({transparent:true,opacity:.84}),160);
  skidMesh=new THREE.InstancedMesh(cubeGeo,new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.48,depthWrite:false}),1200);skidCount=0;targetRing=mesh(ringGeo,'#ff8167',.8);
  matrix=new THREE.Object3D();iconTextures=new Map<Item,THREE.Texture>();itemModels=new Map<Item,THREE.Group>();shadowTexture!:THREE.Texture;flameTexture!:THREE.Texture;
  mount(){
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor('#94b5ad');this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.02;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;
    document.querySelector('#game')!.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Sunset Bay 2D 쿼터뷰 레이스');
    this.world.add(new THREE.HemisphereLight('#dbf0ff','#6b7851',1.55));this.world.add(this.sun);this.world.add(this.sun.target);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-27;this.sun.shadow.camera.right=27;this.sun.shadow.camera.top=27;this.sun.shadow.camera.bottom=-27;this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=110;this.sun.shadow.normalBias=.025;this.sun.shadow.bias=-.0001;
    THREE.DefaultLoadingManager.onLoad=()=>this.renderer.render(this.world,this.camera);
    const stripe=canvasTexture(128,128,context=>{
      context.fillStyle='#ff4312a6';context.fillRect(0,0,128,128);
      context.strokeStyle='#421712aa';context.lineWidth=14;
      for(let row=-128;row<256;row+=40){context.beginPath();context.moveTo(0,row);context.lineTo(128,row+64);context.stroke();}
      context.fillStyle='#fff6cd';context.fill(new Path2D('M64 8 L110 65 H78 V110 H50 V65 H18 Z'));
    });
    const arrow=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:stripe,transparent:true,depthWrite:false}));
    for(let index=0;index<11;index++)this.chargePath.add(arrow.clone());
    this.world.add(this.chargePath);
    this.chargeMark.rotation.x=-Math.PI/2;this.chargeMark.scale.setScalar(1.38);
    this.chargeMark.visible=false;this.world.add(this.chargeMark);
    this.world.add(this.scenery);this.setCircuit(track);this.targetRing.rotation.x=-Math.PI/2;this.targetRing.scale.setScalar(1.2);this.targetRing.visible=false;this.world.add(this.targetRing);this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.particleMesh.frustumCulled=false;this.particleMesh.count=0;this.world.add(this.particleMesh);this.skidMesh.count=0;this.skidMesh.frustumCulled=false;this.chips.count=0;this.chips.frustumCulled=false;this.world.add(this.skidMesh,this.chips);
    this.shadowTexture=canvasTexture(64,64,c=>{const g=c.createRadialGradient(32,32,4,32,32,31);g.addColorStop(0,'#152d30aa');g.addColorStop(1,'#152d3000');c.fillStyle=g;c.fillRect(0,0,64,64);});
    this.flameTexture=canvasTexture(96,256,c=>{
      const gradient=c.createLinearGradient(0,0,0,256);gradient.addColorStop(0,'#f2ffff');gradient.addColorStop(.16,'#93f5ff');gradient.addColorStop(.36,'#40b8ff');gradient.addColorStop(.55,'#ffdb8b');gradient.addColorStop(.78,'#ff732cd9');gradient.addColorStop(1,'#ff391000');
      c.fillStyle=gradient;c.beginPath();c.moveTo(25,0);c.lineTo(71,0);c.bezierCurveTo(94,45,75,85,64,138);c.lineTo(48,256);c.lineTo(30,144);c.bezierCurveTo(10,92,0,50,25,0);c.fill();
      c.fillStyle='#fffef2';c.beginPath();c.moveTo(37,0);c.lineTo(59,0);c.quadraticCurveTo(69,45,48,106);c.quadraticCurveTo(29,45,37,0);c.fill();
    });
    for(const item of ITEMS){
      this.itemModels.set(item,createItemModel(item));
      this.iconTextures.set(item,canvasTexture(256,256,c=>{c.fillStyle='#10252fe8';c.beginPath();c.roundRect(12,12,232,232,45);c.fill();c.strokeStyle=itemColor(item);c.lineWidth=9;c.stroke();c.strokeStyle='#ffffff70';c.lineWidth=2;c.beginPath();c.roundRect(23,23,210,210,34);c.stroke();c.save();c.translate(42,39);c.scale(7.1,7.1);c.strokeStyle='#fff9e8';c.lineWidth=1.8;c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(ITEM_ART[item].path));c.restore();}));
    }
    this.resize();window.addEventListener('resize',()=>this.resize());this.renderer.setAnimationLoop(time=>this.update(time));
    this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();if(this.race&&!this.race.paused)this.controls.onPause?.();});
  }
  resize(render=true){
    if(!this.renderer)return;
    const q=this.profile.settings.quality;
    if(this.lastQuality!==q){this.autoQuality.reset();this.lastQuality=q;}
    const compact=hasDistrict(this.region)&&Math.min(innerWidth,innerHeight)<600;
    const budget=renderBudget(q,this.autoQuality.tier,devicePixelRatio,compact);
    this.renderer.setPixelRatio(budget.ratio);this.renderer.setSize(innerWidth,innerHeight);
    this.renderer.domElement.dataset.renderQuality=budget.effective;
    this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.enabled=budget.shadows;
    if(this.sun.shadow.mapSize.x!==budget.shadowSize){this.sun.shadow.mapSize.set(budget.shadowSize,budget.shadowSize);this.sun.shadow.map?.dispose();this.sun.shadow.map=null;}
    if(render&&this.race){this.updateCamera(0,1,true);this.renderer.render(this.world,this.camera);}
  }
  setCircuit(track:Track){
    if(this.region===track.region)return;
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
    this.scenery.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m!==matte&&m!==paint)materials.add(m);if(m.map?.userData.generated)textures.add(m.map);}}});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());this.scenery.clear();
    this.rockMarkers=[];delete this.scenery.userData.lavaTime;
    buildWorld(this.scenery,track);this.world.userData.scenery=this.scenery.userData.scenery;this.region=track.region;
    this.renderer.setClearColor(CIRCUITS[this.region].sky);this.renderer.domElement.setAttribute('aria-label',CIRCUITS[this.region].name+' 2D 쿼터뷰 레이스');
  }
  startRace(race:Race,profile:Profile){
    this.setCircuit(race.track);
    for(const view of [...this.roadUsers,...this.laneUsers])release(view.root);
    if(this.markers)release(this.markers.root);
    this.markers=race.sprint?sectorMarkers(race):undefined;
    if(this.markers)this.world.add(this.markers.root);
    if(this.patrol)release(this.patrol.root);
    this.patrol=race.patrol?patrolView(race,race.patrol):undefined;
    if(this.patrol)this.world.add(this.patrol.root);
    this.laneUsers=race.traffic?.lanes.map(c=>{
      const view=laneUser(race.track,c);this.world.add(view.root);return view;
    })??[];
    this.roadUsers=race.traffic?.cars.map(c=>{
      const view=roadUser(race.track,c);this.world.add(view.root);return view;
    })??[];
    if(race.rockfall){
      if(!this.rockMarkers.length)this.rockMarkers=race.rockfall.sites.map(site=>{
        const marker=rockMarker(race.track,site);this.scenery.add(marker.root);return marker;
      });
      for(const marker of this.rockMarkers)marker.root.visible=false;
    }
    this.race=race;this.profile=profile;this.shake=0;this.impactX=0;this.impactY=0;this.autoQuality.resetWindow();this.resize();this.fps=60;this.lastTime=0;this.accumulator=0;this.finished=false;this.resultDelay=0;this.lastCountdown=-1;this.ghostIndex=0;this.boostLens=0;this.particles=[];this.chips.count=0;this.skidCount=0;this.skidMesh.count=0;
    for(const v of this.views){release(v.body);release(v.shadow);release(v.label);}for(const p of this.pickupViews)release(p);for(const v of [...this.hazardViews.values(),...this.projectileViews.values()])release(v);for(const fx of this.itemEffects)release(fx.object);this.hazardViews.clear();this.projectileViews.clear();this.itemEffects=[];
    this.views=race.racers.map(r=>{
      const style=!race.networked&&r.id===race.localId?appearance(profile,r.body.spec.id):undefined;
      const body=createCar(r.body.spec,style?.paint??r.body.spec.color,style?.cosmetics??(race.mode==='boss'&&r.id===1?['armor','bumper','wing']:[]));
      if(race.mode==='boss'&&r.id===1){const art=body.getObjectByName('painted-car') as THREE.Mesh; (art.material as THREE.MeshBasicMaterial).color.set(CIRCUITS[race.track.region].boss.color);}
      body.traverse(o=>{if(o instanceof THREE.Mesh)o.userData.ownedGeometry=true;});
      const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.8,2.8),new THREE.MeshBasicMaterial({map:this.shadowTexture,transparent:true,depthWrite:false,opacity:.6}));shadow.rotation.x=-Math.PI/2;shadow.userData.ownedGeometry=true;shadow.material.userData.owned=true;
      const material=new THREE.SpriteMaterial({map:driverLabel(race,r),depthTest:false,transparent:true});material.userData.owned=true;material.userData.ownedMap=true;const label=new THREE.Sprite(material);label.scale.set(r.id===this.race!.localId?1.1:1.4,.32,1);label.renderOrder=5;
      const shield=new THREE.Group(),shell=effectMesh(new THREE.IcosahedronGeometry(1,2),'#72dfff',.08,true);shell.userData.ownedGeometry=true;shield.add(shell);
      const lattice=effectMesh(new THREE.IcosahedronGeometry(1,1),'#a4f8ff',.28,true);lattice.material.wireframe=true;lattice.userData.ownedGeometry=true;shield.add(lattice);shield.scale.set(1.1,.9,1.45);shield.position.y=.55;body.add(shield);
      const armor=new THREE.Group();for(const side of [-1,1])for(let i=0;i<3;i++){const plate=mesh(cubeGeo,'#c1d6b1');plate.scale.set(.12,.3,.35);plate.position.set(side*.68,.4,(i-1)*.45);plate.material.userData.owned=true;armor.add(plate);}body.add(armor);
      const ram=mesh(cubeGeo,'#ffb14f');ram.scale.set(1.45,.26,.18);ram.position.set(0,.36,-1.14);ram.material.userData.owned=true;body.add(ram);
      const flames=[-1,1].map(side=>{
        const material=new THREE.MeshBasicMaterial({map:this.flameTexture,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,blending:THREE.AdditiveBlending});material.userData.owned=true;
        const f=new THREE.Mesh(new THREE.PlaneGeometry(.52,1),material);f.rotation.x=-Math.PI/2;f.position.set(side*r.body.spec.width*UNIT*.28,.26,0);f.userData.ownedGeometry=true;body.add(f);return f;
      });
      if(style?.cosmetics.includes('glow')){const glow=mesh(ringGeo,'#70ffe0',.65);glow.rotation.x=-Math.PI/2;glow.scale.set(.7,1.1,1);glow.position.y=.03;glow.material.userData.owned=true;body.add(glow);}this.world.add(body,shadow,label);return {body,shadow,label,shield,armor,ram,flames,emission:0,boosting:false,driftEmission:0,wheelEmission:0};
    });
    this.pickupViews=race.pickups.map(p=>{
      const group=new THREE.Group();group.position.set(p.x*UNIT,.1+race.track.heightAt(p.x,p.y)*UNIT,p.y*UNIT);
      if(p.kind==='item'){
        const model=new THREE.Group();model.scale.setScalar(.85);group.add(model);
        const material=new THREE.SpriteMaterial({map:this.iconTextures.get('gun'),transparent:true,depthWrite:false});material.userData.owned=true;const icon=new THREE.Sprite(material);icon.scale.set(.6,.6,1);icon.position.y=.95;group.add(icon);
        const ring=effectMesh(ringGeo,'#8af3d4',.8,true);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(.65);ring.position.y=-.7;group.add(ring);
        const pedestal=new THREE.Mesh(discGeo,new THREE.MeshStandardMaterial({color:'#273b48',metalness:.5,roughness:.3}));pedestal.scale.set(.63,.12,.63);pedestal.position.y=-.55;pedestal.material.userData.owned=true;group.add(pedestal);
        const halo=effectMesh(ringGeo,'#fff3cd',.8,true);halo.scale.setScalar(.73);halo.rotation.x=Math.PI/2;halo.position.y=-.49;group.add(halo);
      }else if(p.kind==='boost'){
        for(let i=0;i<4;i++)for(const side of [-1,1]){const arrow=mesh(cubeGeo,'#b6f5cd');arrow.scale.set(.12,.035,1.1);arrow.position.set(i*.48-.7,0,side*.45);arrow.rotation.y=side*.8;arrow.material.userData.owned=true;group.add(arrow);}const heading=race.track.at(p.s).heading;
        group.rotation.set(0,-heading,Math.atan(slopeAt(race.track.region,p.x,p.y,heading)),'YXZ');
      }
      this.world.add(group);return group;
    });
    release(this.ghostImage??new THREE.Group());this.ghostImage=undefined;
    if(this.ghost&&(this.ghost.region??0)===race.track.region&&race.mode==='time'){
      this.ghostImage=createCar(CARS.find(c=>c.id===this.ghost!.car)??CARS[0],'#a6f7ea');this.ghostImage.traverse(o=>{if(o instanceof THREE.Mesh){o.userData.ownedGeometry=true;const material=o.material as THREE.MeshBasicMaterial;material.color.set('#84d9db');material.opacity=.3;material.depthWrite=false;o.castShadow=false;}});this.world.add(this.ghostImage);
    }
    const b=race.player.body;this.cameraX=b.x;this.cameraY=b.y;this.cameraAngle=this.profile.settings.rotation>0?-b.heading-Math.PI/2+.38:.4;this.updateCamera(.1,1,true);this.drawTrackObjects();for(const r of race.racers)this.drawCar(r,0,1);this.renderer.render(this.world,this.camera);
  }
  update(time:number){
    const ms=this.lastTime?time-this.lastTime:16.67;this.lastTime=time;const race=this.race;if(!race||race.paused){this.autoQuality.resetWindow();return;}if(this.profile.settings.quality==='auto'&&race.countdown<=0&&!race.result&&this.autoQuality.sample(ms))this.resize(false);const dt=Math.min(.1,ms/1000);this.fps+=((1000/Math.max(1,ms))-this.fps)*.025;this.frameCount++;
    if(!race.playerAutopilot&&!race.player.finished&&this.accumulator+dt>=STEP)race.player.input=this.controls.read(this.profile.settings);
    this.accumulator+=dt*(race.practice&&race.countdown<=0?.48:race.result&&!race.networked?.3:1);let steps=0;while(this.accumulator>=STEP&&steps<12){race.advance?race.advance(STEP):race.update(STEP);this.accumulator-=STEP;steps++;}if(steps===12)this.accumulator=Math.min(this.accumulator,STEP);
    const t=race.remote?1:clamp(this.accumulator/STEP,0,1);this.updateCamera(dt,t);
    for(const r of race.racers)this.drawCar(r,dt,t);this.drawTrackObjects();this.drawGhost();
    const impact=race.events.some(e=>e.type==='rock'||(race.traffic&&e.type==='collision'&&e.racer===race.localId));
    for(const event of race.events)this.effect(event);race.events.length=0;this.animateEffects(dt);
    const count=Math.ceil(race.countdown);if(count!==this.lastCountdown&&count>=0){this.lastCountdown=count;sound.countdown(count);}if(!race.player.finished&&!race.result){const player=race.player;const road=race.track.material(player.s);const offroad=player.nearestDistance>race.track.at(player.s).width*.5;sound.drive(player.body,offroad&&road==='asphalt'?'gravel':road,player.input.throttle);}
    this.renderer.render(this.world,this.camera);this.onFrame(race,this.fps,this.frameCount%3===0||!!impact);
    if(race.sprint?.done&&!this.finished){this.finished=true;race.paused=true;this.onFinish(race);}
    if(race.result&&(!race.networked||race.matchOver)&&!this.finished){this.resultDelay+=dt;if(this.resultDelay>1.7){this.finished=true;race.paused=true;sound.result();this.onFinish(race);}}
  }
  updateCamera(dt:number,t:number,immediate=false){
    const r=this.race!,b=r.player.body,heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t,rotation=this.profile.settings.rotation,landscape=innerWidth>innerHeight&&innerHeight<550;
    if(rotation>0)this.cameraAngle+=angleDelta(-heading-Math.PI/2+.38,this.cameraAngle)*Math.min(1,dt*(1+rotation*2));else this.cameraAngle=.4;
    const speed=Math.hypot(b.vx,b.vy),ahead=(landscape?0:innerHeight>innerWidth?95:120)+(r.rockfall||r.traffic&&r.track.region?70:0);
    // Ease back with the light bar, then restore the normal corner view.
    const look=ahead-(ahead+94)*(r.patrol?.unit.opacity??0);
    let tx=b.px+(b.x-b.px)*t+Math.cos(heading)*look,ty=b.py+(b.y-b.py)*t+Math.sin(heading)*look;
    // Narrow displays need room for the opposite lane while the driver evades a strike.
    if(r.rockfall&&innerHeight>innerWidth){
      const site=r.rockfall.ahead(r.player.s);
      if(site){
        const focus=.4*clamp((800-Math.hypot(b.x-site.x,b.y-site.y))/380,0,1);
        tx+=focus*(site.x-tx);ty+=focus*(site.y-ty);
      }
    }
    const smooth=immediate?1:1-Math.exp(-dt*8);this.cameraX+=(tx-this.cameraX)*smooth;this.cameraY+=(ty-this.cameraY)*smooth;
    // A closer cruising lens gives road detail motion; nitro opens it smoothly on ignition.
    this.boostLens+=((b.boosting?1:0)-this.boostLens)*(1-Math.exp(-dt*(b.boosting?8:3)));
    const fov=38+this.boostLens*7;if(Math.abs(this.camera.fov-fov)>.01){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    const distance=(landscape?24:innerHeight>innerWidth?26:29)+speed*.0025+(r.rockfall||r.traffic&&r.track.region?(innerHeight>innerWidth?6:2):0),angle=this.cameraAngle;
    this.shake=Math.max(0,this.shake-dt*3);const response=Math.exp(-Math.max(0,dt)*12);this.impactX*=response;this.impactY*=response;const jitter=this.profile.settings.shake?Math.sin(r.time*90)*(this.shake*.12+this.boostLens*.025):0;const impactX=this.profile.settings.shake?this.impactX:0,impactY=this.profile.settings.shake?this.impactY:0;
    const target=new THREE.Vector3(this.cameraX*UNIT,r.track.heightAt(b.x,b.y)*UNIT,this.cameraY*UNIT);
    // Tilt into long climbs, open the view over a descent without following the short bumps.
    const grade=r.track.region?slopeAt(r.track.region,b.x,b.y,heading):0;
    const pitch=Math.atan2(.57,.82)+grade*.72;
    const reach=Math.sin(pitch)*distance*Math.hypot(.57,.82);
    this.camera.position.set(target.x+Math.sin(angle)*reach+jitter+impactX,Math.cos(pitch)*distance*Math.hypot(.57,.82)+target.y,target.z+Math.cos(angle)*reach+impactY);this.camera.lookAt(target);
    this.sun.position.set(target.x-18,35,target.z+12);this.sun.target.position.copy(target);this.sun.target.updateMatrixWorld();
  }
  drawCar(r:Racer,dt:number,t=clamp(this.accumulator/STEP,0,1)){
    const b=r.body,v=this.views[r.id],x=(b.px+(b.x-b.px)*t)*UNIT,z=(b.py+(b.y-b.py)*t)*UNIT,heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t;
    const lift=clamp(b.z/30,0,1),rampFlight=b.jumpCooldown>1,height=b.z*UNIT*(rampFlight?1.8:1)+(rampFlight&&b.z>0?.5*(b.vz>0?1:clamp(b.z/8,0,1)):0);
    let rampHeight=0;const road=this.race!.track,ground=road.heightAt(x/UNIT,z/UNIT)*UNIT,ramp=road.shortcut[14],dx=b.x-ramp.x,dy=b.y-ramp.y,along=dx*Math.cos(ramp.heading)+dy*Math.sin(ramp.heading),side=-dx*Math.sin(ramp.heading)+dy*Math.cos(ramp.heading);
    if(b.z===0&&along>-110&&along<0&&Math.abs(side)<60)rampHeight=(1+along/110)*.56;
    const fx=Math.cos(heading),fy=Math.sin(heading),half=b.spec.length*.5,sideWidth=b.spec.width*.5;
    const pitch=Math.atan2(road.heightAt(b.x+fx*half,b.y+fy*half)-road.heightAt(b.x-fx*half,b.y-fy*half),half*2);
    const roll=Math.atan2(road.heightAt(b.x-fy*sideWidth,b.y+fx*sideWidth)-road.heightAt(b.x+fy*sideWidth,b.y-fx*sideWidth),sideWidth*2);
    v.body.position.set(x,height+ground+rampHeight+Math.max(-.035,b.suspension*UNIT)+.07,z);v.body.rotation.y=-heading-Math.PI/2;
    v.body.rotation.x=b.z>0?clamp(b.vz*.0015,-.15,.18):rampHeight>0?pitch+.19:pitch+clamp(-b.acceleration*.00012,-.025,.025);v.body.rotation.z=b.z>0?0:roll+clamp(b.lateralSpeed*.0007,-.075,.075);
    v.body.scale.setScalar(1+lift*.4);v.body.visible=r.destroyed<=0||Math.sin(this.race!.time*20)>0;
    v.shadow.position.set(x+height*.28,ground+.04,z+height*.22);v.shadow.rotation.set(pitch,-heading-Math.PI/2,roll,'YXZ');v.shadow.rotateX(-Math.PI/2);v.shadow.scale.setScalar(1-lift*.16);(v.shadow.material as THREE.Material).opacity=.6-lift*.25;
    v.label.position.set(x,height+ground+1.8,z);v.label.visible=r.destroyed<=0&&(r.id===this.race!.localId||Math.hypot(b.x-this.cameraX,b.y-this.cameraY)<450);
    const charge=this.race!.sunset?.charge;
    const marked=charge?.attacker===r||this.race!.sunset?.counterTarget===r;
    v.label.material.color.set(marked?'#ffba53':'#ffffff');
    if(this.race!.nitroStyle(r)){
      const scale=clamp(760/innerHeight,1,1.7)*(marked?1.2:1);
      v.label.center.y=0;
      v.label.scale.set(1.9*scale,.38*scale,1);
    }else if(r.id!==this.race!.localId)v.label.scale.set(marked?2:1.4,marked?.48:.32,1);
    v.shield.visible=b.shieldTime>0||(b.invincible>0&&r.respawns>0);v.shield.rotation.y=this.race!.time;v.armor.visible=b.armorTime>0;v.ram.visible=b.ramTime>0;
    for(const [i,f] of v.flames.entries()){
      const length=1.8+clamp(Math.abs(b.forwardSpeed)/650,0,1)*.7+Math.sin(this.race!.time*63+i*2)*.3;
      f.visible=b.boosting;f.scale.set(.9+Math.sin(this.race!.time*47+i)*.13,length,1);f.position.z=b.spec.length*UNIT*.5+length/2;
    }
    for(const [i,wheel] of (v.body.userData.wheels as THREE.Group[]).entries())if(i<2)wheel.rotation.y=-b.steeringAngle;
    if(dt===0)return;const nearby=Math.hypot(b.x-this.cameraX,b.y-this.cameraY)<900;
    const kind=road.material(r.s),speed=Math.abs(b.forwardSpeed);
    const loose=kind==='dirt'||kind==='sand'||kind==='snow'||kind==='ash'||kind==='gravel';
    const rolling=nearby&&b.z===0&&r.destroyed<=0&&speed>42;
    if(rolling&&road.region){
      const low=this.profile.settings.quality==='low'||innerHeight<550||innerWidth<700;
      const density=(r.id===this.race!.localId?1:.28)*(low?.65:1)*Math.min(1,speed/330);
      v.wheelEmission+=dt*density*(kind==='water'?54:kind==='snow'?44:kind==='ice'?10:30);
      const pairs=Math.floor(v.wheelEmission);v.wheelEmission-=pairs;
      if(pairs)this.wheelSpray(r.hint,Math.min(pairs,4),x,z,heading,b.spec.width,b.spec.length,speed,low);
    }else v.wheelEmission=0;
    if(rolling&&(loose||b.drifting&&Math.abs(b.lateralSpeed)>35)){
      const previous=v.skid,rear=b.spec.length*UNIT*.3,halfWidth=b.spec.width*UNIT*.41;
      const connected=previous&&Math.hypot(x-previous.x,z-previous.z)<4;
      v.driftEmission+=dt*(this.profile.settings.quality==='low'||r.id!==this.race!.localId?15:30);
      const puffs=Math.floor(v.driftEmission);v.driftEmission-=puffs;
      for(const side of [-1,1]){
        const px=x-Math.cos(heading)*rear-Math.sin(heading)*side*halfWidth,pz=z-Math.sin(heading)*rear+Math.cos(heading)*side*halfWidth;
        if(connected){
          const ax=previous.x-Math.cos(previous.heading)*rear-Math.sin(previous.heading)*side*halfWidth,az=previous.z-Math.sin(previous.heading)*rear+Math.cos(previous.heading)*side*halfWidth;
          const length=Math.hypot(px-ax,pz-az);
          if(length>.001){
            const a=road.heightAt(ax/UNIT,az/UNIT)*UNIT,b=road.heightAt(px/UNIT,pz/UNIT)*UNIT;
            this.matrix.position.set((ax+px)/2,.055+(a+b)/2,(az+pz)/2);
            this.matrix.scale.set(loose?.16:.11,.012,Math.hypot(length,b-a)+.02);
            this.matrix.rotation.set(Math.atan2(b-a,length),-Math.atan2(pz-az,px-ax)-Math.PI/2,0,'YXZ');
            this.matrix.updateMatrix();const index=this.skidCount%1200;
            this.skidMesh.setColorAt(index,new THREE.Color(kind==='snow'?'#7890aa':loose?'#583626':'#142025'));
            this.skidMesh.instanceColor!.needsUpdate=true;this.skidMesh.setMatrixAt(index,this.matrix.matrix);this.skidCount++;this.skidMesh.count=Math.min(1200,this.skidCount);this.skidMesh.instanceMatrix.needsUpdate=true;}
        }
        if(kind==='asphalt')this.emitParticles(px,ground+.15,pz,'#d2d3bb',puffs,true,.18);
        if(b.driftCharge>.25)this.emitParticles(px,ground+.12,pz,b.driftCharge>2.4?'#cd87ff':b.driftCharge>1.25?'#ffbd67':'#80e9ff',puffs,false,.08);
      }
      v.skid={x,z,heading};
    }else{v.skid=undefined;v.driftEmission=0;}
    if(nearby&&(b.empTime>0||b.disrupted>0)&&this.frameCount%5===0)this.emitParticles(x,ground+.6+height,z,b.empTime>0?'#80d9ff':'#e0a0ff',2,false,.08);
    if(nearby&&b.hp<b.maxHp*.5&&this.frameCount%5===0)this.emitParticles(x,ground+.7+height,z,b.hp<b.maxHp*.25?'#5a6261':'#c6c7b8',1,true,.15);
    if(nearby&&b.boosting){
      const fx=Math.cos(heading),fz=Math.sin(heading),rear=b.spec.length*UNIT*.55;
      if(!v.boosting){this.emitParticles(x-fx*rear,ground+.3+height,z-fz*rear,'#ffd182',14,false,.13,heading);if(b.z===0&&kind==='asphalt')this.emitParticles(x-fx*rear,ground+.1,z-fz*rear,'#c6b191',8,true,.14,heading);}
      const interval=this.profile.settings.quality==='low'?1/24:r.id===this.race!.localId?1/45:1/20;
      v.emission+=dt;while(v.emission>=interval){v.emission-=interval;
        for(const side of [-1,1]){
          const px=x-fx*rear-fz*side*.45,pz=z-fz*rear+fx*side*.45;
          this.emitParticles(px,ground+.3+height,pz,side<0?'#8defff':'#ffbd69',1,false,.13,heading);
          if(b.z===0&&kind==='asphalt')this.emitParticles(px,ground+.12,pz,'#c9b698',1,true,.13,heading);
        }
      }
    }else v.emission=0;
    v.boosting=b.boosting;
  }
  private wheelSurface(x:number,y:number,hint:number):Surface{
    const road=this.race!.track,cut=road.shortcut,a=cut[0],b=cut[cut.length-1];
    // The shortcut is drawn above the road where the two ribbons overlap.
    const dx=b.x-a.x,dy=b.y-a.y,px=x-a.x,py=y-a.y,len2=dx*dx+dy*dy;
    const along=(px*dx+py*dy)/len2;
    if(along>=0&&along<1&&(px*dy-py*dx)**2<=len2*(a.width/2)**2)
      return road.material(cut[Math.floor(along*(cut.length-1))].s);
    // Each ribbon strip starts at the cross section through its first sample.
    const p=road.nearest(x,y,hint,false);
    const behind=(x-p.x)*Math.cos(p.heading)+(y-p.y)*Math.sin(p.heading)<0;
    return road.material(behind?road.samples.at(p.index-1)!.s:p.s);
  }
  private wheelSpray(hint:number,pairs:number,x:number,z:number,heading:number,width:number,length:number,speed:number,low:boolean){
    const c=Math.cos(heading),s=Math.sin(heading),rear=length*UNIT*.32;
    const power=Math.min(1,speed/450);
    for(let i=0;i<pairs;i++)for(const side of [-1,1]){
      // Leave room for combat and boost effects in the same bounded pool.
      if(this.particles.length>=(low?71:209))return;
      const offset=side*width*UNIT*.44,back=rear+i*.27;
      const px=x-c*back-s*offset,pz=z-s*back+c*offset;
      const kind=this.wheelSurface(px/UNIT,pz/UNIT,hint);
      if(kind==='asphalt')continue;
      const water=kind==='water'||kind==='wet',snow=kind==='snow'||kind==='ice';
      const dust=water?'#bfeeff':snow?'#ffffff':kind==='sand'?'#bf7a36':kind==='ash'?'#dfba9c':kind==='gravel'?'#ffdda1':'#ffcc7f';
      const scale=kind==='water'?1:kind==='wet'?.53:1;
      const ground=this.race!.track.heightAt(px/UNIT,pz/UNIT)*UNIT;
      for(let j=0;j<(water||kind==='gravel'||kind==='dirt'||snow?2:1);j++){
        const chip=j===1,spread=side*(.7+Math.random()*2.6)*power*(water?2:1)*scale;
        const trail=power*(1.1+Math.random()*3),life=water?.37:chip?.45:kind==='ice'?.24:.8;
        const color=chip?(water||snow?'#faffff':'#493027'):dust;
        this.particles.push({x:px,y:ground+.12,z:pz,vx:-s*spread-c*trail,vz:c*spread-s*trail,
          vy:chip?1.1+Math.random()*2.3:water?1.2:.7,life,max:life,
          size:chip?(water||snow?.103:.086):(water?.24:.19+.175*power)*scale,color:new THREE.Color(color),smoke:!chip,chip,surface:kind});
      }
    }
  }
  drawGhost(){if(!this.ghost||!this.ghostImage)return;const frames=this.ghost.frames,race=this.race!;while(this.ghostIndex<frames.length-2&&frames[this.ghostIndex+1][0]<race.time)this.ghostIndex++;const a=frames[this.ghostIndex],b=frames[this.ghostIndex+1]??a;if(!a)return;const t=clamp((race.time-a[0])/Math.max(.001,b[0]-a[0]),0,1);this.ghostImage.position.set((a[1]+(b[1]-a[1])*t)*UNIT,.1+race.track.heightAt(a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t)*UNIT,(a[2]+(b[2]-a[2])*t)*UNIT);this.ghostImage.rotation.y=-a[3]-angleDelta(b[3],a[3])*t-Math.PI/2;this.ghostImage.visible=race.time<this.ghost.time&&race.countdown<=0;}
  drawTrackObjects(){
    const charge=this.race!.sunset?.charge;
    const targetDriver=charge?.attacker??this.race!.sunset?.counterTarget;
    this.chargeMark.visible=!!targetDriver;
    if(targetDriver)this.chargeMark.position.copy(this.views[targetDriver.id].body.position);
    this.chargePath.visible=charge?.phase==='warning'||charge?.phase==='rush';
    if(charge&&this.chargePath.visible)this.chargePath.children.forEach((arrow,index)=>{
      const point=track.at(charge.attacker.s+index*78);
      const left=point.x-Math.sin(point.heading)*charge.lane,top=point.y+Math.cos(point.heading)*charge.lane;
      arrow.position.set(left*UNIT,.09+track.heightAt(left,top)*UNIT,top*UNIT);
      arrow.rotation.set(-Math.PI/2,0,-point.heading-Math.PI/2);
    });
    const race=this.race!;
    this.markers?.update();
    if(this.patrol?.update())sound.siren();
    for(const view of this.laneUsers)view.update(race.player.body);
    race.traffic?.cars.forEach((c,i)=>this.roadUsers[i].update(c));
    if(race.rockfall){
      this.scenery.userData.lavaTime.value=race.time;
      race.rockfall.sites.forEach((p,i)=>this.rockMarkers[i].update(race.countdown>0||race.matchOver?Infinity:p.remaining,this.cameraAngle));
    }
    race.pickups.forEach((p,i)=>{const v=this.pickupViews[i];v.visible=p.cooldown<=0&&(p.kind!=='item'||race.mode!=='time');if(p.kind==='item'){
      const item=ITEMS[(Math.floor(race.time*.7)+i*3)%ITEMS.length];v.position.y=race.track.heightAt(p.x,p.y)*UNIT+1.05+Math.sin(race.time*3+i)*.1;v.children[0].rotation.set(.1,race.time*.8+i,.12);
      if(v.userData.item!==item){v.userData.item=item;v.children[0].clear();v.children[0].add(this.itemModels.get(item)!.clone(true));((v.children[1] as THREE.Sprite).material as THREE.SpriteMaterial).map=this.iconTextures.get(item)!;((v.children[2] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(ITEM_ART[item].color);}
    }});
    const ids=new Set(race.hazards.map(h=>h.id));for(const [id,v] of this.hazardViews)if(!ids.has(id)){release(v);this.hazardViews.delete(id);}
    for(const h of race.hazards){let v=this.hazardViews.get(h.id);if(!v){v=this.createHazard(h);this.hazardViews.set(h.id,v);this.world.add(v);
        if(race.track.region){
          const pitch=Math.atan(slopeAt(race.track.region,h.x,h.y,0));
          const roll=Math.atan(slopeAt(race.track.region,h.x,h.y,Math.PI/2));
          v.rotation.set(-roll,0,pitch);
        }}v.position.set(h.x*UNIT,.08+race.track.heightAt(h.x,h.y)*UNIT,h.y*UNIT);if(h.type==='mine')(v.children[1] as THREE.Mesh).scale.setScalar(.8+Math.sin(race.time*12)*.2);if(h.type==='airstrike'){v.children[1].rotation.z=race.time*2;const missile=v.children[2];missile.position.y=Math.max(0,h.arm)*12;missile.visible=h.arm<.65;}}
    const target=race.projectiles.find(p=>p.type==='missile'&&p.owner===race.localId),targetBody=target?race.racers[target.target]?.body:undefined;this.targetRing.visible=!!targetBody;if(targetBody)this.targetRing.position.set(targetBody.x*UNIT,.1+race.track.heightAt(targetBody.x,targetBody.y)*UNIT,targetBody.y*UNIT);
    const projectileIds=new Set(race.projectiles.map(p=>p.id));for(const [id,v] of this.projectileViews)if(!projectileIds.has(id)){release(v);this.projectileViews.delete(id);}
    for(const p of race.projectiles){let v=this.projectileViews.get(p.id);if(!v){
      v=new THREE.Group();
      if(p.type==='missile'){const rocket=this.itemModels.get('missile')!.clone(true);rocket.rotation.x=-Math.PI/2;rocket.scale.setScalar(.65);v.add(rocket);}
      else{const tracer=effectMesh(cubeGeo,'#fff8ca',1,true);tracer.scale.set(.055,.055,.8);v.add(tracer);}
      const tail=effectMesh(coneGeo,p.type==='missile'?'#ffb65d':'#ffe1a0',.85,true);tail.rotation.x=Math.PI/2;tail.scale.set(p.type==='missile'?.13:.045,p.type==='missile'?.7:1.2,.09);tail.position.z=p.type==='missile'?.65:.4;v.add(tail);
      const core=effectMesh(coneGeo,'#f4fffb',.9,true);core.rotation.x=Math.PI/2;core.scale.set(.05,.4,.05);core.position.z=.42;v.add(core);this.world.add(v);this.projectileViews.set(p.id,v);
    }v.position.set(p.x*UNIT,.55+race.track.heightAt(p.x,p.y)*UNIT,p.y*UNIT);v.rotation.y=-p.heading-Math.PI/2;if(p.type==='missile'&&this.frameCount%3===0)this.emitParticles(p.x*UNIT,.45+race.track.heightAt(p.x,p.y)*UNIT,p.y*UNIT,'#dfd8c9',1,true,.1);}
  }
  createHazard(h:Hazard){
    const v=new THREE.Group();if(h.type==='crate'){const crate=mesh(cubeGeo,'#be9361');crate.scale.set(1,.9,1);crate.position.y=.4;v.add(crate);for(const side of [-1,1]){const band=mesh(cubeGeo,'#efd7a1');band.scale.set(.08,.92,1.03);band.position.set(side*.3,.4,0);v.add(band);}}
    if(h.type==='oil'){for(let i=0;i<5;i++){const geometry=new THREE.CircleGeometry(1,48),pos=geometry.attributes.position;for(let j=1;j<pos.count;j++){const a=Math.atan2(pos.getY(j),pos.getX(j)),r=1+Math.sin(a*5)*.065+Math.cos(a*7)*.035;pos.setX(j,pos.getX(j)*r);pos.setY(j,pos.getY(j)*r);}const slick=mesh(geometry,['#101b2c','#4c447a','#467580','#ae80ba','#83b1b0'][i],i===0?.9:.35);slick.userData.ownedGeometry=true;slick.rotation.x=-Math.PI/2;slick.rotation.z=i*.2;slick.scale.set(1.6-i*.22,1.1-i*.16,1);slick.position.set(i*.07,i*.008,0);slick.material.userData.owned=true;v.add(slick);}}
    if(h.type==='mine'){const base=this.itemModels.get('mine')!.clone(true);base.position.y=.18;v.add(base);const light=effectMesh(ballGeo,'#ff546c',.9,true);light.scale.setScalar(.14);light.position.y=.37;v.add(light);const ring=effectMesh(ringGeo,'#ff546c',.7,true);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(.66);ring.position.y=.02;v.add(ring);}
    if(h.type==='airstrike'){const radius=h.radius*UNIT;for(let i=0;i<2;i++){const ring=effectMesh(ringGeo,i?'#ffe0a1':'#ff7455',.9,true);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(radius*(i?.5:1));v.add(ring);}const rocket=this.itemModels.get('missile')!.clone(true);rocket.scale.setScalar(1.2);rocket.rotation.z=Math.PI;v.add(rocket);for(let i=0;i<4;i++){const a=i*Math.PI/2,tick=effectMesh(cubeGeo,'#ffad78',.9,true);tick.position.set(Math.cos(a)*radius,.015,Math.sin(a)*radius);tick.scale.set(.5,.02,.07);tick.rotation.y=-a;v.add(tick);}}
    if(h.type==='crate')v.traverse(o=>{if(o instanceof THREE.Mesh)o.material.userData.owned=true;});return v;
  }
  emitParticles(x:number,y:number,z:number,color:THREE.ColorRepresentation,count:number,smoke=false,size=.15,heading?:number){
    const max=this.profile.settings.quality==='low'?100:400;
    for(let i=0;i<count&&this.particles.length<max;i++){const life=smoke?.7+Math.random()*.5:.3+Math.random()*.45;this.particles.push({x,y,z,vx:(Math.random()-.5)*(smoke?.8:4),vy:smoke?.7+Math.random():1+Math.random()*3,vz:(Math.random()-.5)*(smoke?.8:4),life,max:life,size,color:new THREE.Color(color),smoke});if(heading!==undefined){const p=this.particles[this.particles.length-1],speed=smoke?2:7;p.vx-=Math.cos(heading)*speed;p.vz-=Math.sin(heading)*speed;p.vy=smoke?.5:Math.random()*.8;}}
  }
  effect(e:RaceEvent){
    const b=this.race!.player.body,near=Math.hypot(e.x-b.x,e.y-b.y)<1000,traffic=trafficImpact(e,b,this.race!.localId);sound.event(e,b,this.race!.localId);
    if(near&&traffic){
      // Single contact-specific fan, not a generic collision burst layered twice.
      const y=.27+this.race!.track.heightAt(e.x,e.y)*UNIT,first=this.particles.length;
      this.emitParticles(e.x*UNIT,y,e.y*UNIT,'#fff0bc',traffic.sparks,false,.10+traffic.strength*.055);
      for(let i=first;i<this.particles.length;i++){const spark=this.particles[i],fan=(Math.random()-.5)*2.15,speed=2+traffic.strength*4+Math.random()*3;
        spark.vx=(traffic.nx*Math.cos(fan)-traffic.ny*Math.sin(fan))*speed;spark.vz=(traffic.ny*Math.cos(fan)+traffic.nx*Math.sin(fan))*speed;
        spark.vy=.65+Math.random()*(1.5+traffic.strength*2.2);spark.life=spark.max=.20+Math.random()*.30;
      }
      const chips=this.particles.length;this.emitParticles(e.x*UNIT,y+.06,e.y*UNIT,'#f1bb82',traffic.chips,false,.10);
      for(let i=chips;i<this.particles.length;i++){const chip=this.particles[i],side=(Math.random()-.5)*4;chip.chip=true;chip.vx=traffic.nx*(2+Math.random()*3)-traffic.ny*side;chip.vz=traffic.ny*(2+Math.random()*3)+traffic.nx*side;chip.vy=1+Math.random()*2.7;chip.life=chip.max=.40+Math.random()*.25;}
      if(traffic.smoke)this.emitParticles(e.x*UNIT,y+.12,e.y*UNIT,'#a39d91',traffic.smoke,true,.15+traffic.strength*.13);
      if(traffic.local){if(this.profile.settings.shake){
        // Motion is capped and decays within a fraction of a second: never
        // freeze the physics or alter input, zoom or camera follow target.
        if(Math.hypot(this.impactX,this.impactY)<=traffic.kick){this.impactX=traffic.nx*traffic.kick;this.impactY=traffic.ny*traffic.kick;}
        this.shake=Math.max(this.shake,traffic.shake);
      }}
    }
    if(near&&e.type==='rock'){
      const y=.25+this.race!.track.heightAt(e.x,e.y)*UNIT;
      this.shake=Math.max(this.shake,.45*(1-Math.hypot(e.x-b.x,e.y-b.y)/1000));
      const first=this.particles.length;
      this.emitParticles(e.x*UNIT,y,e.y*UNIT,'#ffd13c',20,false,.18);
      this.emitParticles(e.x*UNIT,y,e.y*UNIT,'#ff5015',12,false,.26);
      for(let i=first;i<this.particles.length;i++){
        const spark=this.particles[i],angle=i*2.4,speed=4+Math.random()*7;
        spark.vx=Math.cos(angle)*speed;spark.vz=Math.sin(angle)*speed;
        spark.vy=2+Math.random()*5;spark.chip=true;spark.size=.12;
      }
      this.emitParticles(e.x*UNIT,y+.25,e.y*UNIT,'#713932',9,true,.3);
    }
    if(near&&!traffic&&(e.type==='collision'||e.type==='explosion')){
      const strength=clamp(e.type==='collision'?e.value/420:e.value,0,1);
      this.emitParticles(e.x*UNIT,.3+this.race!.track.heightAt(e.x,e.y)*UNIT,e.y*UNIT,e.type==='explosion'?'#ffb755':'#ffe0a3',e.type==='explosion'?32:Math.round(4+strength*14),false,.13);
      if(e.type==='explosion')this.emitParticles(e.x*UNIT,.5+this.race!.track.heightAt(e.x,e.y)*UNIT,e.y*UNIT,'#657573',14,true,.3);
      if(e.racer===this.race!.localId||e.other===this.race!.localId)this.shake=Math.max(this.shake,strength);
    }
    if(near&&(e.item&&['item','pickup'].includes(e.type)||e.type==='explosion')){
      const item=e.item??'shock';
      const {object,animate}=createItemEffect(item,e.type,this.race!.racers[e.racer]?.body.heading??0,this.iconTextures.get(item)!);object.position.set(e.x*UNIT,.12+this.race!.track.heightAt(e.x,e.y)*UNIT,e.y*UNIT);animate(0);this.world.add(object);
      const limit=this.profile.settings.quality==='low'?20:48;if(this.itemEffects.length>=limit)release(this.itemEffects.shift()!.object);this.itemEffects.push({event:e,started:this.race!.time,object,duration:1.1,animate});if(e.type==='pickup')this.emitParticles(e.x*UNIT,.4+this.race!.track.heightAt(e.x,e.y)*UNIT,e.y*UNIT,ITEM_ART[item].color,6,false,.08);
    }
    this.onEvent(e);
  }
  animateEffects(dt:number){
    const time=this.race!.time;this.itemEffects=this.itemEffects.filter(fx=>{const age=time-fx.started;if(age>=fx.duration){release(fx.object);return false;}const e=fx.event,follow=e.type==='item'&&e.item&&['repair','shield','armor','nitro','ram','gun','missile','multi'].includes(e.item);if(follow){fx.object.position.copy(this.views[e.racer].body.position);if(['nitro','ram','gun','missile','multi'].includes(e.item!))fx.object.rotation.y=this.views[e.racer].body.rotation.y;}fx.object.userData.cameraQuaternion=this.camera.quaternion;fx.animate(age);return true;});
    this.particles=this.particles.filter(p=>p.life>dt);this.particleMesh.count=0;this.chips.count=0;
    this.particles.forEach(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(!p.smoke)p.vy-=7*dt;const age=1-p.life/p.max,s=p.size*(p.smoke?1+age*2:1)*Math.min(1,p.life*5);this.matrix.position.set(p.x,Math.max(.05,p.y),p.z);if(p.chip){
        if(this.chips.count>=this.chips.instanceMatrix.count)return;
        this.matrix.rotation.set(age*9,age*5,age*6);this.matrix.scale.set(s,s*1.5,s);
        this.matrix.updateMatrix();this.chips.setMatrixAt(this.chips.count,this.matrix.matrix);this.chips.setColorAt(this.chips.count++,p.color);return;
      }
      const i=this.particleMesh.count++;
      this.matrix.quaternion.copy(this.camera.quaternion);this.matrix.scale.set(s*(p.smoke?5:.7),s*(p.smoke?5:2),1);this.matrix.updateMatrix();this.particleMesh.setMatrixAt(i,this.matrix.matrix);this.particleMesh.setColorAt(i,p.color);});this.chips.instanceMatrix.needsUpdate=true;if(this.chips.instanceColor)this.chips.instanceColor.needsUpdate=true;this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
  }
}
