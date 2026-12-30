import test from 'node:test';
import assert from 'node:assert/strict';
import {CARS,STEP,emptyUpgrades,angleDelta} from '../src/data.ts';
import {createBody,neutralInput,stepBody,barrierContact} from '../src/physics.ts';
import {Track,type Point} from '../src/track.ts';
import {Race} from '../src/race.ts';
import {CIRCUITS} from '../src/circuits.ts';
import {elevation,slopeAt,surfaceList} from '../src/terrain.ts';
import {defaults,validateProfile} from '../src/storage.ts';

function drive(region:number,fraction:number,throttle:number,brake=false,steer=0){
  const t=new Track(region),p=t.at(t.length*fraction),body=createBody(CARS[0],emptyUpgrades(),p.x,p.y,p.heading);
  body.vx=300*Math.cos(p.heading);body.vy=300*Math.sin(p.heading);body.groundHeight=t.heightAt(p.x,p.y);
  const input={...neutralInput(),throttle,brake,steer};
  for(let k=0;k<36;k++)stepBody(body,input,STEP,1,0,t);
  const s=t.surfaceAt(body.x,body.y);
  assert.equal(s.kind,t.material(p.s));assert.equal(body.groundHeight,s.height);
  return {kind:s.kind,traction:body.traction,speed:body.forwardSpeed,yaw:angleDelta(body.heading,p.heading),slope:body.roadSlope};
}
test('Same VIPER, 300 initial speed and 36 steps on flat asphalt, soil and shallow water',()=>{
  const runs=[[3,.008],[2,.02],[3,.041]].map(([r,f])=>{
    const run=drive(r,f,1,false,.55);
    return {kind:run.kind,traction:run.traction,yaw:run.yaw,coast:drive(r,f,0).speed,throttle:drive(r,f,1).speed,brake:drive(r,f,0,true).speed};
  });
  console.log(JSON.stringify(runs));
  assert.deepEqual(runs.map(r=>r.kind),['asphalt','dirt','water']);
  for(const key of ['traction','yaw','coast','throttle'] as const)assert(runs[0][key]>runs[1][key]&&runs[1][key]>runs[2][key],key);
  assert(runs[0].brake<runs[1].brake&&runs[0].brake<runs[2].brake);
});
test('Cliff Edge climbs and descends under engine load, speed follows grade',()=>{
  const up=drive(4,.095,1),down=drive(4,.69,1);
  assert.equal(up.kind,'asphalt');assert.equal(down.kind,'asphalt');
  assert(up.slope>.12&&down.slope<-.12&&down.speed-up.speed>18);
});
test('New circuits have bends in both directions, non-crossing centerlines, clearance and two grades',()=>{
  const side=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=1;i<11;i++){
    const t=new Track(i),points=t.samples,n=points.length;
    assert(surfaceList(i).length>=2);
    const grades=points.map(p=>slopeAt(i,p.x,p.y,p.heading));
    assert(Math.max(...grades)>.07&&Math.min(...grades)<-.07);
    assert(points.some(p=>p.curvature<-.001)&&points.some(p=>p.curvature>.001));
    for(let j=0;j<n;j++){
      const a=points[j],b=points[(j+1)%n];
      for(let k=j+2;k<n;k++){
        const c=points[k],d=points[(k+1)%n];
        assert(!(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0));
        const gap=c.s-a.s;
        if(gap>680&&t.length-gap>680)assert(Math.hypot(a.x-c.x,a.y-c.y)>(a.width+c.width)*.5+58);
      }
    }
    for(const p of t.shortcut.slice(1,-1))assert(t.nearest(p.x,p.y).branch);
  }
});
test('Every shortcut counts each checkpoint once, reverse and teleports cannot synthesize laps',()=>{
  for(let region=0;region<11;region++){
    const r=new Race('viper',emptyUpgrades(),'time',1,1,region),t=r.track,d=r.player;
    r.progress(d,.39*t.length,0,290);assert.equal(d.gate,0);
    d.previousS=d.progress=-30;
    for(let lap=0;lap<3;lap++){
      for(const p of [...t.samples.filter(p=>p.s<t.shortcutStart),...t.shortcut,...t.samples.filter(p=>p.s>t.shortcutEnd)]){
        r.time+=.08;r.progress(d,p.s,0,p.width);
      }
      r.progress(d,.1,0,290);assert.equal(d.laps.length,lap+1);
      r.progress(d,t.length-3,0,290);assert.equal(d.laps.length,lap+1);
    }
    assert.equal(d.gate,49);assert(d.finished>0);
  }
});
test('Sloped rails collide at road level, reset restores terrain and ramp lands safely',()=>{
  for(let i=1;i<11;i++){
    const r=new Race('viper',emptyUpgrades(),'time',7,1,i),t=r.track,d=r.player,b=d.body;
    const rail=t.barriers.find(p=>Math.abs(slopeAt(i,p.x,p.y,p.heading))>.06)!;
    Object.assign(b,{x:rail.x,y:rail.y,heading:rail.heading,groundHeight:t.heightAt(rail.x,rail.y)});
    assert(barrierContact(b,rail));b.z=22;assert(!barrierContact(b,rail));
    d.progress=t.length*.20;d.gate=4;r.reset(d);assert.equal(b.z,0);assert.equal(b.groundHeight,t.heightAt(b.x,b.y));
    const p=t.shortcut[14];
    Object.assign(b,{x:p.x,y:p.y,heading:p.heading,vx:Math.cos(p.heading)*350,vy:Math.sin(p.heading)*350,groundHeight:t.heightAt(p.x,p.y)});
    d.hint=-1;r.countdown=0;let peak=0;
    for(let j=0;j<205;j++){r.update();peak=Math.max(peak,b.z);}
    assert(peak>15&&peak<110&&b.z===0&&d.hits===0,'ramp '+i);
  }
});
test('v1 and v2 records survive a v3 reload and Sunset stays on the original course',()=>{
  const p=defaults();p.tour[1]={layoutVersion:2,best:43,previousBest:50,events:[1,2,1],boss:true};
  const next=validateProfile(validateProfile(p));
  assert.equal(CIRCUITS[0].layoutVersion,1);assert.equal(elevation(0,1550,3400),0);
  assert.deepEqual(next.tour[1],{best:0,previousBest:43,archivedBests:{1:50,2:43},layoutVersion:4,events:[1,2,1],boss:true});
});
