import Phaser from 'phaser';
import { STEP, ITEMS, angleDelta, clamp } from './data.ts';
import type { Controls } from './input.ts';
import { Race, type Racer, type RaceEvent } from './race.ts';
import type { Profile, Ghost } from './storage.ts';
import { track } from './track.ts';
import { buildWorld, effectTextures } from './world.ts';
import { sound } from './audio.ts';
import { ITEM_ART, createItemTextures } from './item-art.ts';
import { drawItemEffect } from './item-effects.ts';
interface CarView { body:Phaser.GameObjects.Image;shadow:Phaser.GameObjects.Image;label:Phaser.GameObjects.Text }
export class RoadScene extends Phaser.Scene {
  race?:Race;profile!:Profile;controls!:Controls;onFrame:(race:Race,fps:number)=>void=()=>{};onFinish:(race:Race)=>void=()=>{};onEvent:(event:RaceEvent)=>void=()=>{};onReady=()=>{};
  views:CarView[]=[];world:Phaser.GameObjects.Image[]=[];graphics!:Phaser.GameObjects.Graphics;roadMarks!:Phaser.GameObjects.Graphics;smoke!:Phaser.GameObjects.Particles.ParticleEmitter;sparks!:Phaser.GameObjects.Particles.ParticleEmitter;fire!:Phaser.GameObjects.Particles.ParticleEmitter;debris!:Phaser.GameObjects.Particles.ParticleEmitter;
  accumulator=0;lastEffect=0;cameraAngle=0;cameraX=0;cameraY=0;resultDelay=0;finished=false;lastCountdown=-1;frameCount=0;skids=new Map<string,Phaser.GameObjects.RenderTexture>();stamp!:Phaser.GameObjects.Image;fps=60;
  pickupViews:Phaser.GameObjects.Image[]=[];itemEffects:{event:RaceEvent;started:number;heading:number}[]=[];
  ghost?:Ghost;ghostImage?:Phaser.GameObjects.Image;ghostIndex=0;
  constructor(){super('Road');}
  preload(){this.load.atlas('cars',`${import.meta.env.BASE_URL}assets/cars.png`,`${import.meta.env.BASE_URL}assets/cars.json`);this.load.image('environment',`${import.meta.env.BASE_URL}assets/environment.png`);}
  create(){
    this.cameras.main.setBackgroundColor('#25575c');this.world=buildWorld(this,this.profile.settings.quality);effectTextures(this);createItemTextures(this);this.graphics=this.add.graphics().setDepth(15);this.roadMarks=this.add.graphics().setDepth(3);
    const low=this.profile.settings.quality==='low';
    this.smoke=this.add.particles(0,0,'fx',{frame:0,lifespan:{min:400,max:1100},speed:{min:5,max:35},scale:{start:.35,end:1.2},alpha:{start:.6,end:0},emitting:false,maxParticles:low?100:260}).setDepth(19);
    this.sparks=this.add.particles(0,0,'fx',{frame:2,lifespan:{min:150,max:450},speed:{min:90,max:250},scale:{start:.22,end:0},alpha:{start:1,end:0},rotate:{min:0,max:360},blendMode:'ADD',emitting:false,maxParticles:low?100:240}).setDepth(22);
    this.fire=this.add.particles(0,0,'fx',{frame:1,lifespan:{min:180,max:500},speed:{min:15,max:85},scale:{start:.8,end:0},rotate:{min:0,max:360},blendMode:'ADD',emitting:false,maxParticles:low?80:200}).setDepth(23);
    this.debris=this.add.particles(0,0,'fx',{frame:3,lifespan:{min:500,max:1300},speed:{min:80,max:250},scale:{start:.32,end:.08},rotate:{min:0,max:360},alpha:{start:1,end:0},emitting:false,maxParticles:90}).setDepth(21);
    this.stamp=this.make.image({key:'skid',add:false}).setScale(.5);this.onReady();
  }
  startRace(race:Race,profile:Profile){
    this.race=race;this.profile=profile;this.accumulator=0;this.finished=false;this.resultDelay=0;this.lastCountdown=-1;
    this.itemEffects=[];for(const view of this.pickupViews)view.destroy();
    this.pickupViews=race.pickups.map(()=>this.add.image(0,0,'item-pods','gun').setDisplaySize(74,74).setDepth(16).setVisible(false));
    for(const v of this.views){v.body.destroy();v.shadow.destroy();v.label.destroy();}this.views=[];
    for(const rt of this.skids.values())rt.destroy();this.skids.clear();
    for(const r of race.racers){const frame=r.body.spec.id==='bison'?'bulldog':r.body.spec.id;
      const shadow=this.add.image(r.body.x,r.body.y,'cars',frame).setTintFill(0x10181b).setAlpha(.38).setDepth(4);
      const body=this.add.image(r.body.x,r.body.y,'cars',frame).setDepth(10);if(r.body.spec.id==='bison')body.setTint(0x464955);
      if(r.id===0&&profile.paints[profile.selected])body.setTint(Number.parseInt(profile.paints[profile.selected].slice(1),16));
      const label=this.add.text(0,0,r.id===0?'YOU':r.name,{fontFamily:'Rajdhani, sans-serif',fontSize:r.id===0?'14px':'11px',fontStyle:'bold',color:r.id===0?'#fff5d9':'#cfdbd3',stroke:'#172b30',strokeThickness:3}).setOrigin(.5).setDepth(30);
      this.views.push({body,shadow,label});
    }
    const b=race.player.body;this.cameraAngle=-b.heading-Math.PI/2;this.cameraX=b.x;this.cameraY=b.y;this.cameras.main.setRotation(this.cameraAngle);this.cameras.main.setZoom(.9);this.cameras.main.centerOn(b.x,b.y);this.scene.resume();
    this.ghostImage?.destroy();this.ghostIndex=0;if(this.ghost&&race.mode==='time')this.ghostImage=this.add.image(0,0,'cars',this.ghost.car).setDisplaySize(48,85).setAlpha(.3).setTint(0x80e9da).setDepth(9);else this.ghostImage=undefined;
  }
  skid(x:number,y:number,angle:number){
    const cx=Math.floor(x/1024),cy=Math.floor(y/1024),key=cx+','+cy;let rt=this.skids.get(key);
    if(!rt){if(this.skids.size>=18){const first=this.skids.keys().next().value!;this.skids.get(first)!.destroy();this.skids.delete(first);}rt=this.add.renderTexture(cx*1024,cy*1024,512,512).setOrigin(0).setScale(2).setDepth(-1).setAlpha(.7);this.skids.set(key,rt);}
    this.stamp.setRotation(angle+Math.PI/2);rt.draw(this.stamp,(x-cx*1024)/2,(y-cy*1024)/2);
  }
  update(_time:number,ms:number){
    const race=this.race;if(!race)return;this.frameCount++;const realDt=Math.min(.1,ms/1000);this.fps+=((1000/Math.max(1,ms))-this.fps)*.02;
    if(race.paused){sound.update(undefined,true);return;}
    if(!race.playerAutopilot&&!race.player.finished)race.player.input=this.controls.read(this.profile.settings);
    this.accumulator+=realDt*(race.result?.3:1);
    let steps=0;while(this.accumulator>=STEP&&steps<12){race.update(STEP);this.accumulator-=STEP;steps++;}
    if(steps===12)this.accumulator=Math.min(this.accumulator,STEP);
    const b=race.player.body,cam=this.cameras.main,speed=Math.hypot(b.vx,b.vy),width=this.scale.width,height=this.scale.height;
    const t=clamp(this.accumulator/STEP,0,1),heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t;
    let desired=-heading-Math.PI/2;const direction=track.at(race.player.s+220).heading;
    desired+=clamp(angleDelta(-direction-Math.PI/2,desired),-.18,.18)*.25;
    const rotation=this.profile.settings.rotation;
    if(rotation>0)this.cameraAngle+=angleDelta(desired,this.cameraAngle)*Math.min(1,realDt*(1+rotation*3));else this.cameraAngle=0;
    cam.setRotation(this.cameraAngle);
    const baseZoom=Math.min(width/460,height/780,1.12*width/window.innerWidth),zoom=baseZoom*(1.14-speed/2200-(b.boosting?.08:0));cam.setZoom(Phaser.Math.Linear(cam.zoom,zoom,Math.min(1,realDt*3)));
    const forwardX=Math.sin(-this.cameraAngle),forwardY=-Math.cos(this.cameraAngle),look=height*.18/cam.zoom;
    const targetX=b.px+(b.x-b.px)*t+forwardX*look+b.lateralSpeed*-.06*Math.sin(heading),targetY=b.py+(b.y-b.py)*t+forwardY*look+b.lateralSpeed*.06*Math.cos(heading);
    this.cameraX+=(targetX-this.cameraX)*Math.min(1,realDt*7);this.cameraY+=(targetY-this.cameraY)*Math.min(1,realDt*7);cam.centerOn(this.cameraX,this.cameraY);
    this.graphics.clear();
    if(this.ghost&&this.ghostImage){const frames=this.ghost.frames;while(this.ghostIndex<frames.length-2&&frames[this.ghostIndex+1][0]<race.time)this.ghostIndex++;const a=frames[this.ghostIndex],z=frames[this.ghostIndex+1]??a;if(a){const t=clamp((race.time-a[0])/Math.max(.001,z[0]-a[0]),0,1);this.ghostImage.setPosition(a[1]+(z[1]-a[1])*t,a[2]+(z[2]-a[2])*t).setRotation(a[3]+angleDelta(z[3],a[3])*t+Math.PI/2).setVisible(race.time<this.ghost.time&&race.countdown<=0);}}
    if(this.frameCount%10===0){const radius=Math.hypot(width,height)/cam.zoom*.65+900;for(const image of this.world)image.setVisible(Math.hypot(image.x+512-this.cameraX,image.y+512-this.cameraY)<radius);}
    for(const r of race.racers)this.drawCar(r,realDt);
    this.drawTrackObjects();
    for(const event of race.events)this.effect(event);race.events.length=0;
    this.itemEffects=this.itemEffects.filter(fx=>race.time-fx.started<1.1);
    for(const fx of this.itemEffects){const e=fx.event,follow=e.type==='item'&&e.item&&['repair','shield','armor','nitro','ram'].includes(e.item),car=this.views[e.racer];drawItemEffect(this.graphics,e,race.time-fx.started,follow?car.body.x:e.x,follow?car.body.y:e.y,follow?car.body.rotation-Math.PI/2:fx.heading);}
    const count=Math.ceil(race.countdown);if(count!==this.lastCountdown&&count>=0){this.lastCountdown=count;sound.tone(count>0?520:1040,count>0?.15:.45,'sine',.16);}
    sound.update(b,false);
    if(this.frameCount%3===0)this.onFrame(race,this.fps);
    if(race.result&&!this.finished){this.resultDelay+=realDt;if(this.resultDelay>1.7){this.finished=true;race.paused=true;this.onFinish(race);}}
  }
  drawCar(r:Racer,dt:number){
    const race=this.race!,b=r.body,v=this.views[r.id],visible=Math.hypot(b.x-this.cameraX,b.y-this.cameraY)<1500/this.cameras.main.zoom;
    v.body.setVisible(visible);v.shadow.setVisible(visible);v.label.setVisible(visible&&r.destroyed<=0);if(!visible)return;
    const t=clamp(this.accumulator/STEP,0,1),x=b.px+(b.x-b.px)*t,y=b.py+(b.y-b.py)*t,heading=b.previousHeading+angleDelta(b.heading,b.previousHeading)*t,rot=heading+Math.PI/2;
    const wreck=r.destroyed>0,lift=clamp(b.z/30,0,1),scale=1+lift*.5,shadowScale=1-lift*.2,bodyY=y-b.z*.5;
    v.shadow.setPosition(x+14+b.z*.45,y+18+b.z*.45).setRotation(rot).setDisplaySize(b.spec.width*1.22*shadowScale,b.spec.length*1.1*shadowScale).setAlpha(wreck?.15:.4-lift*.18);
    v.body.setPosition(x,bodyY).setRotation(rot+(wreck?(2.2-r.destroyed)*4:0)).setDisplaySize(b.spec.width*1.25*scale,b.spec.length*1.1*scale);
    v.body.setAlpha(wreck?.35:b.invincible>0&&r.respawns>0?.62+Math.sin(this.time.now*.025)*.25:1);
    v.label.setPosition(x-Math.sin(this.cameraAngle)*58*scale,y-Math.cos(this.cameraAngle)*58*scale-b.z*.4).setRotation(-this.cameraAngle).setAlpha(r.id===0?1:.75);
    const fx=Math.cos(heading),fy=Math.sin(heading),rx=-fy,ry=fx;
    const point=(front:number,side:number)=>({x:x+(fx*front+rx*side)*scale,y:bodyY+(fy*front+ry*side)*scale});
    const g=this.graphics,front=point(35,0),rear=point(-30,0);
    if(wreck)return;
    if(b.shieldTime>0){
      const radius=(52+Math.sin(race.time*5)*2)*scale,alpha=Math.min(1,b.shieldTime*2);g.fillStyle(0x55ddff,.07*alpha);g.fillCircle(x,bodyY,radius);g.lineStyle(2,0xa5faff,.6*alpha);g.strokeCircle(x,bodyY,radius);
      for(let i=0;i<6;i++){const a=i*Math.PI/3+race.time*.4;g.lineStyle(4,0x62efff,.8*alpha);g.beginPath();g.arc(x,bodyY,radius+4,a,a+.65);g.strokePath();}
    }else if(b.invincible>0&&r.respawns>0){g.lineStyle(1,0xe5d6ab,.65);g.strokeCircle(x,y,45);}
    if(b.armorTime>0)for(const side of [-1,1])for(const f of [-22,0,22]){const a=point(f-8,side*28),z=point(f+8,side*28);g.lineStyle(7,0x667874,.9);g.lineBetween(a.x,a.y,z.x,z.y);g.lineStyle(2,0xe3e9ac,Math.min(.85,b.armorTime));g.lineBetween(a.x,a.y,z.x,z.y);}
    if(b.empTime>0){g.lineStyle(2,0x85dfff,.8);for(const side of [-1,1]){const a=point(-30,side*26),z=point(30,side*26);g.beginPath();g.moveTo(a.x,a.y);for(let i=1;i<6;i++){const p=point(-30+i*10,side*(26+Math.sin(i*9+race.time*35)*9));g.lineTo(p.x,p.y);}g.lineTo(z.x,z.y);g.strokePath();}}
    if(b.oilTime>0&&this.frameCount%6===0){this.smoke.setParticleTint(0x9c7fc7);this.smoke.emitParticleAt(rear.x,rear.y,1);}
    const cosmetics=r.id===0?this.profile.cosmetics[this.profile.selected]??[]:[];
    if(cosmetics.includes('glow')){g.lineStyle(7,0x4fe3cf,.22);g.strokeEllipse(x,y,73,73);}
    if(cosmetics.includes('stripe')){const a=point(-28,-4),z=point(28,-4);g.lineStyle(3,0xfff1ce,.7);g.lineBetween(a.x,a.y,z.x,z.y);}
    if(cosmetics.includes('decal')){const a=point(-3,-4),z=point(3,4);g.fillStyle(0xfff5de,.8);g.fillCircle(x,bodyY,8*scale);g.lineStyle(2,0x16272d);g.lineBetween(a.x,a.y,z.x,z.y);}
    if(cosmetics.includes('wing')){const a=point(-34,-24),z=point(-34,24);g.lineStyle(5,0x17252b);g.lineBetween(a.x,a.y,z.x,z.y);}
    if(cosmetics.includes('armor'))for(const side of [-1,1]){const a=point(-15,side*22),z=point(17,side*22);g.lineStyle(3,0x899da0);g.lineBetween(a.x,a.y,z.x,z.y);}
    if(cosmetics.includes('wheels'))for(const front of [-24,24])for(const side of [-1,1]){const a=point(front,side*22);g.fillStyle(0xe8c777);g.fillCircle(a.x,a.y,3);}
    if(cosmetics.includes('bumper')||b.ramTime>0||b.spec.id==='bison'){const a=point(38,-25),z=point(38,25);g.lineStyle(b.ramTime>0||b.spec.id==='bison'?8:4,b.ramTime>0?0xff963d:0xa5b4b5);g.lineBetween(a.x,a.y,z.x,z.y);}
    for(const side of [-1,1]){
      const light=point(30,side*13),beamA=point(120,side*24-20),beamB=point(120,side*24+20);g.fillStyle(0xffe2aa,.045);g.fillTriangle(light.x,light.y,beamA.x,beamA.y,beamB.x,beamB.y);
      if(b.spec.id==='bison'){g.fillStyle(0xff362b,race.bossWindup>0?.5+Math.sin(this.time.now*.03)*.5:1);g.fillCircle(light.x,light.y,4);}
      const brake=point(-31,side*14);g.fillStyle(r.input.brake?0xff4343:0xd5473b,r.input.brake?1:.6);g.fillCircle(brake.x,brake.y,r.input.brake?3:1.8);
    }
    if(b.hp<b.maxHp*.75){g.lineStyle(1,0x252d30,.8);for(let i=0;i<4;i++){const a=point(10-i*9,-8+i*3),z=point(5-i*9,11-i*3);g.lineBetween(a.x,a.y,z.x,z.y);}g.lineStyle(1,0xd3d9c2,.6);g.lineBetween(x-4,y-9,x+6,y+6);}
    if(this.frameCount%3===0&&b.hp<b.maxHp*.5){this.smoke.setParticleTint(b.hp<b.maxHp*.25?0x31393c:0x899792);this.smoke.emitParticleAt(front.x,front.y,1);if(b.hp<b.maxHp*.25&&this.frameCount%9===0)this.fire.emitParticleAt(front.x,front.y,1);}
    if(b.drifting&&Math.abs(b.lateralSpeed)>35&&this.frameCount%2===0){
      const color=b.driftCharge>2.4?0xc78aff:b.driftCharge>1.25?0xffac4c:0x60d8ff;
      this.smoke.setParticleTint(r.nearestDistance>145?0xd3b17c:0xd8dfd5);
      for(const side of [-1,1]){const tire=point(-24,side*16);this.smoke.emitParticleAt(tire.x,tire.y,1);this.skid(tire.x,tire.y,b.heading);if(b.driftCharge>.2){this.sparks.setParticleTint(color);this.sparks.emitParticleAt(tire.x,tire.y,1);}}
    }
    if(b.boosting){
      for(const side of [-1,1]){const a=point(-37,side*11),z=point(-90-(Math.sin(this.time.now*.04)*14),side*11);g.fillStyle(0x52d9ff,.27);g.fillTriangle(a.x-rx*7,a.y-ry*7,a.x+rx*7,a.y+ry*7,z.x,z.y);g.lineStyle(3,0xe2faff,.8);g.lineBetween(a.x,a.y,z.x,z.y);}
      if(this.frameCount%2===0){this.fire.setParticleTint(0x9de7ff);this.fire.emitParticleAt(rear.x,rear.y,1);}
    }else if(cosmetics.includes('exhaust')&&this.frameCount%20===0){this.fire.setParticleTint(0xffffff);this.fire.emitParticleAt(rear.x,rear.y,1);}
    if(r.slip>.4&&r.id===0){g.lineStyle(1,0xb8f1da,.25);for(const side of [-1,1]){const a=point(25,side*28),z=point(-65,side*20);g.lineBetween(a.x,a.y,z.x,z.y);}}
  }
  drawTrackObjects(){
    const race=this.race!,g=this.graphics,marks=this.roadMarks;marks.clear();
    for(const [index,p] of race.pickups.entries()){
      const view=this.pickupViews[index],visible=p.cooldown<=0&&Math.hypot(p.x-this.cameraX,p.y-this.cameraY)<1300;
      view.setVisible(visible&&p.kind==='item'&&race.mode!=='time');if(!visible)continue;
      const heading=p.kind==='jump'?track.shortcut[0].heading:track.at(p.s).heading,fx=Math.cos(heading),fy=Math.sin(heading),rx=-fy,ry=fx;
      if(p.kind==='item'){
        if(race.mode==='time')continue;
        const item=ITEMS[(Math.floor(race.time*1.4)+index*3)%ITEMS.length],color=ITEM_ART[item].color,bob=10+Math.sin(race.time*3+index)*5;
        view.setFrame(item).setPosition(p.x-Math.sin(this.cameraAngle)*bob,p.y-Math.cos(this.cameraAngle)*bob).setRotation(-this.cameraAngle+Math.sin(race.time*2+index)*.07);
        g.fillStyle(0x09141f,.3);g.fillEllipse(p.x+6,p.y+10,49,23);g.lineStyle(2,color,.45);g.strokeEllipse(p.x,p.y,58,34);
        for(let j=0;j<3;j++){const a=race.time*1.5+j*Math.PI*2/3;g.fillStyle(color,.65);g.fillCircle(p.x+Math.cos(a)*33,p.y+Math.sin(a)*22,2.5);}
      }
      else{for(let i=0;i<4;i++){const x=p.x+fx*(i*22-30),y=p.y+fy*(i*22-30),span=p.kind==='jump'?52:90;marks.lineStyle(7,p.kind==='jump'?0xf8ab50:0x6fe6d1,.8);marks.beginPath();marks.moveTo(x+rx*span-fx*13,y+ry*span-fy*13);marks.lineTo(x,y);marks.lineTo(x-rx*span-fx*13,y-ry*span-fy*13);marks.strokePath();}}
    }
    for(const h of race.hazards){if(Math.hypot(h.x-this.cameraX,h.y-this.cameraY)>1300)continue;
      if(h.type==='crate'){g.fillStyle(0x342d26,.5);g.fillRect(h.x-19,h.y-14,49,49);g.fillStyle(0x9a7550);g.fillRect(h.x-24,h.y-24,43,43);g.lineStyle(3,0xd7ac6d);g.strokeRect(h.x-24,h.y-24,43,43);g.lineBetween(h.x-24,h.y-24,h.x+19,h.y+19);g.lineBetween(h.x-24,h.y+19,h.x+19,h.y-24);}
      if(h.type==='oil'){
        g.fillStyle(0x10121e,.83);g.fillEllipse(h.x,h.y,136,92);
        for(let i=0;i<5;i++){const a=i*2.4;g.fillStyle(0x171a2d,.7);g.fillEllipse(h.x+Math.cos(a)*48,h.y+Math.sin(a)*29,51,35);g.lineStyle(2,i%2?0x7be1cf:0xc185ec,.3);g.strokeEllipse(h.x-8+i*4,h.y+4,90-i*13,50-i*7);}
      }
      if(h.type==='mine'){
        for(let i=0;i<8;i++){const a=i*Math.PI/4;g.lineStyle(5,0x63767a);g.lineBetween(h.x+Math.cos(a)*12,h.y+Math.sin(a)*12,h.x+Math.cos(a)*22,h.y+Math.sin(a)*22);}
        g.fillStyle(0x14212b);g.fillCircle(h.x,h.y,17);g.lineStyle(2,0xa7bfc2);g.strokeCircle(h.x,h.y,17);
        const armed=h.arm<=0;g.fillStyle(armed?0xff5368:0xffd474,.6+Math.sin(race.time*(armed?16:5))*.4);g.fillCircle(h.x,h.y,7);
        g.lineStyle(1,0xff647c,armed?.32:.15);g.strokeCircle(h.x,h.y,h.radius);
      }
      if(h.type==='airstrike'){
        const alpha=.45+Math.sin(race.time*14)*.2;g.fillStyle(0xff4936,.06);g.fillCircle(h.x,h.y,h.radius);g.lineStyle(3,0xff7959,alpha);g.strokeCircle(h.x,h.y,h.radius);g.strokeCircle(h.x,h.y,28);
        g.lineStyle(5,0xffdd91,.9);g.beginPath();g.arc(h.x,h.y,h.radius-9,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(1-h.arm/2.1,0,1));g.strokePath();
        for(let i=0;i<4;i++){const a=i*Math.PI/2;g.lineStyle(3,0xff7959,.85);g.lineBetween(h.x+Math.cos(a)*15,h.y+Math.sin(a)*15,h.x+Math.cos(a)*52,h.y+Math.sin(a)*52);}
        if(h.arm<.45){const d=Math.max(0,h.arm)*750;g.lineStyle(9,0xff7040,.45);g.lineBetween(h.x+d*.5,h.y-d,h.x+d*.5+35,h.y-d-70);g.lineStyle(3,0xfff5c9,1);g.lineBetween(h.x+d*.5,h.y-d,h.x+d*.5+25,h.y-d-50);}
      }
    }
    for(const p of race.projectiles){
      if(Math.hypot(p.x-this.cameraX,p.y-this.cameraY)>1400)continue;
      const fx=Math.cos(p.heading),fy=Math.sin(p.heading);g.save();g.translateCanvas(p.x,p.y);g.rotateCanvas(p.heading);
      if(p.type==='missile'){
        g.fillStyle(0xff9a4b,.5);g.fillTriangle(-14,-6,-14,6,-42-Math.sin(race.time*60)*8,0);g.lineStyle(3,0xfff4c1,.95);g.lineBetween(-13,0,-31,0);
        g.fillStyle(0x8dabb6);g.fillTriangle(-9,-3,-18,-12,3,-3);g.fillTriangle(-9,3,-18,12,3,3);g.fillStyle(0xe5e9dc);g.fillRoundedRect(-13,-4,26,8,3);g.fillStyle(0xff7052);g.fillTriangle(11,-4,11,4,21,0);g.lineStyle(1,0x405a66);g.lineBetween(-7,-4,-7,4);
        if(this.frameCount%3===0){this.smoke.setParticleTint(0x99a9a3);this.smoke.emitParticleAt(p.x-fx*24,p.y-fy*24,1);}
      }else{g.lineStyle(7,0xffaa4c,.2);g.lineBetween(3,0,-32,0);g.lineStyle(2,0xffedba,1);g.lineBetween(4,0,-25,0);g.fillStyle(0xffffff);g.fillCircle(4,0,2.5);}
      g.restore();
      if(p.type==='missile'&&p.owner===0&&race.racers[p.target]){const b=race.racers[p.target].body;g.lineStyle(2,0xff8569,.65);for(const side of [-1,1])for(const top of [-1,1]){g.lineBetween(b.x+side*38,b.y+top*38,b.x+side*25,b.y+top*38);g.lineBetween(b.x+side*38,b.y+top*38,b.x+side*38,b.y+top*25);}}
    }
  }
  effect(e:RaceEvent){
    const b=this.race!.player.body,near=Math.hypot(e.x-b.x,e.y-b.y)<900;if(near)sound.effect(e.type);
    if(e.type==='collision'&&near){this.sparks.setParticleTint(0xffd499);this.sparks.explode(Math.min(20,Math.floor(e.value/8)),e.x,e.y);if(e.racer===0&&this.profile.settings.shake)this.cameras.main.shake(100,Math.min(.007,e.value/50000));}
    if(e.type==='explosion'&&near){this.fire.setParticleTint(0xffffff);this.fire.explode(Math.floor(22*e.value),e.x,e.y);this.smoke.setParticleTint(0x5a6260);this.smoke.explode(18,e.x,e.y);this.debris.explode(18,e.x,e.y);this.sparks.setParticleTint(0xffb757);this.sparks.explode(30,e.x,e.y);if(this.profile.settings.shake)this.cameras.main.shake(200,.006*e.value);}
    if((e.type==='item'||e.type==='pickup'||e.type==='explosion')&&e.item&&near){
      if(this.itemEffects.length>=(this.profile.settings.quality==='low'?20:48))this.itemEffects.shift();
      this.itemEffects.push({event:e,started:this.race!.time,heading:this.race!.racers[e.racer].body.heading});
      if(e.type==='item')sound.item(e.item);
      this.sparks.setParticleTint(ITEM_ART[e.item].color);this.sparks.explode(e.type==='pickup'?12:8,e.x,e.y);
    }
    if(e.type==='boost'&&e.racer===0&&this.profile.settings.shake){navigator.vibrate?.(15);}
    this.onEvent(e);
  }
}
