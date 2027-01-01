import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../src/track.ts';
import { CARS,emptyUpgrades } from '../src/data.ts';
import { createBody } from '../src/physics.ts';
import { roadContact,roadCue,wheelMaterial } from '../src/road-feedback.ts';

const bodyAt=(track:Track,f:number)=>{
  const p=track.at(track.length*f);return createBody(CARS[0],emptyUpgrades(),p.x,p.y,p.heading);
};
test('Relative terrain grip distinguishes asphalt, water, dirt, snow, ice and ash',()=>{
  const runs=[
    [1,.25,'포장','dry'],[3,.045,'얕은 물','slippery'],[2,.02,'흙길','loose'],
    [5,.17,'눈길','loose'],[5,.26,'빙판','slippery'],[7,.21,'화산재','loose']
  ] as const;
  const results=runs.map(([region,f,label,tone])=>{
    const t=new Track(region),b=bodyAt(t,f),cue=roadCue(t,b,-1);
    assert.equal(cue.label,label);assert.equal(cue.tone,tone);
    assert.equal(cue.grip,Math.round(t.surfaceAt(b.x,b.y,roadContact(t,b.x,b.y,-1).near.s).grip*100));
    return cue;
  });
  assert.equal(results[0].grip,100);
  assert(results[4].grip!<results[1].grip!&&results[1].grip!<results[2].grip!);
  assert.match(results[4].detail,/감속/);
});
test('Individual tyres use local shoulder material even when the road is paved',()=>{
  for(const [region,f,inside,outside] of [
    [0,.12,'asphalt','dirt'],[1,.25,'asphalt','gravel'],[3,.045,'water','gravel'],
    [5,.26,'ice','snow'],[7,.21,'ash','ash']
  ] as const){
    const t=new Track(region),p=t.at(t.length*f);
    const shoulder={x:p.x-Math.sin(p.heading)*(p.width*.5+35),y:p.y+Math.cos(p.heading)*(p.width*.5+35)};
    assert.equal(wheelMaterial(t,p.x,p.y,-1),inside);
    assert.equal(wheelMaterial(t,shoulder.x,shoulder.y,-1),outside);
    const body=bodyAt(t,f);Object.assign(body,shoulder);
    const cue=roadCue(t,body,-1);
    assert.equal(cue.label,'노면 이탈');assert.equal(cue.tone,'danger');assert(cue.grip!<=54);
  }
});
test('Air and oil override road warnings; deliberate drift never reports accidental slip',()=>{
  const t=new Track(5),b=bodyAt(t,.26);
  b.forwardSpeed=200;b.lateralSpeed=55;b.driftAngle=.27;
  assert.match(roadCue(t,b,-1).detail,/미끄러짐/);
  b.drifting=true;assert.doesNotMatch(roadCue(t,b,-1).detail,/미끄러짐/);
  b.drifting=false;b.gripRecovery=.3;assert.doesNotMatch(roadCue(t,b,-1).detail,/미끄러짐/);
  b.oilTime=1;const oil=roadCue(t,b,-1);assert.equal(oil.label,'오일 미끄럼');assert(oil.grip!<15);
  b.z=2;const air=roadCue(t,b,-1);assert.equal(air.grip,null);assert.equal(air.label,'체공 중');
});
test('Shared road contact is identical to prior physics selection across all courses',()=>{
  for(let region=0;region<11;region++){
    const t=new Track(region);
    for(const p of [...t.samples.filter((_,i)=>i%13===0),...t.shortcut]){
      for(const offset of [0,p.width*.4,p.width*.55]){
        const x=p.x-Math.sin(p.heading)*offset,y=p.y+Math.cos(p.heading)*offset;
        let expected=t.nearest(x,y);
        if(t.region&&expected.branch&&expected.distance>expected.width/2){
          const main=t.nearest(x,y,expected.index,false);
          if(main.distance<=main.width/2)expected=main;
        }
        assert.deepEqual(roadContact(t,x,y,-1),{near:expected,offroad:expected.distance>expected.width*.5});
      }
    }
  }
});
