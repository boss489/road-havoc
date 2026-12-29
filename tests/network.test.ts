import test from 'node:test';
import assert from 'node:assert/strict';
import {neutralInput} from '../src/physics.ts';
import {track} from '../src/track.ts';
import {networkRace,snapshot,validSnapshot,applySnapshot,validInput,validMembers,type Member} from '../src/net-state.ts';
const members:Member[]=[{peer:'host',car:'viper',ready:true},{peer:'guest',car:'volt',ready:true}];
test('VOLT stays off after depletion across simulation ticks and a guest snapshot',()=>{
  const host=networkRace(members,'host',42),guest=networkRace(members,'guest',42);
  host.countdown=0;host.paused=false;
  const driver=host.racers[1],body=driver.body;
  driver.input={...neutralInput(),boost:true,throttle:1};body.nitro=.05;
  host.update();assert.equal(body.nitro,0);
  for(let tick=0;tick<24;tick++)host.update();
  assert(body.nitro>.3&&!body.boosting);
  const state=snapshot(host,1,[]);assert(validSnapshot(state));applySnapshot(guest,state);
  assert(guest.player.body.nitroExhausted);
  delete state.cars[1].nitroExhausted;assert(validSnapshot(state));
  driver.input.boost=false;host.update();
  driver.input.boost=true;host.update();assert(body.boosting&&!body.nitroExhausted);
});
test('Online snapshots preserve car identity, combat, progress and the local driver',()=>{
  const host=networkRace(members,'host',42),guest=networkRace(members,'guest',42);host.countdown=0;host.paused=false;
  host.racers[1].input={...neutralInput(),steer:.33,throttle:1};for(let i=0;i<120;i++)host.update();
  assert.equal(host.racers[1].input.steer,.33,'remote human input must not be replaced by AI');host.racers[1].item='missile';host.racers[1].itemCooldown=0;host.useItem(host.racers[1]);
  const state=JSON.parse(JSON.stringify(snapshot(host,1,host.events)));assert(validSnapshot(state));applySnapshot(guest,state);
  assert.equal(guest.player.id,1);assert.equal(guest.player.body.spec.id,'volt');assert.equal(guest.projectiles[0].owner,1);assert(Math.abs(guest.player.body.x-host.racers[1].body.x)<.001);assert.equal(guest.time,host.time);assert(guest.events.some(e=>e.type==='item'&&e.racer===1));
  host.humanIds.delete(1);const departed=snapshot(host,1,[]);applySnapshot(guest,departed);assert(!guest.humanIds.has(1));
});
test('Malformed peer messages and invalid player indices are rejected before applying',()=>{
  assert(validMembers(members));assert(!validMembers([...members,members[1]]));assert(!validMembers([{peer:'<script>',car:'viper',ready:true}]));
  assert(validInput(neutralInput()));assert(!validInput({...neutralInput(),steer:2}));assert(!validInput({...neutralInput(),throttle:NaN}));assert(!validInput({...neutralInput(),item:'true'}));
  assert(validInput({...neutralInput(),throttle:-1,brake:true}));assert(!validInput({...neutralInput(),throttle:-1.01}));
  const base=snapshot(networkRace(members,'host',42),1,[]);assert(validSnapshot(base));
  for(const mutate of [(s:any)=>s.cars[0].b[0]=Infinity,(s:any)=>s.cars.pop(),(s:any)=>s.pickups=[],(s:any)=>s.humans=[99],(s:any)=>s.events=[{type:'item',x:0,y:0,value:1,racer:99,item:'emp'}],(s:any)=>s.projectiles=[[1,1,1,1,1,1,1,99,0,1,1,'missile']]]){const bad=structuredClone(base);mutate(bad);assert(!validSnapshot(bad));}
});
test('Guest reverse intent and the reverse hold survive authoritative snapshots',()=>{
  const host=networkRace(members,'host',42),guest=networkRace(members,'guest',42);host.countdown=0;host.paused=false;
  const driver=host.racers[1];driver.input={...neutralInput(),throttle:-1,brake:true};
  const p=track.at(track.length*.14);Object.assign(driver.body,{x:p.x,y:p.y,heading:p.heading});driver.hint=-1;
  for(let i=0;i<160;i++)host.update();
  assert(driver.body.forwardSpeed<-30);assert.equal(driver.body.reverseTime,.4);
  const s=JSON.parse(JSON.stringify(snapshot(host,1,[])));assert(validSnapshot(s));applySnapshot(guest,s);
  assert.equal(guest.player.body.reverseTime,.4);assert(guest.player.body.forwardSpeed<0);
  driver.input=neutralInput();host.update();assert.equal(driver.body.reverseTime,0);
});
test('A single contact identifies both drivers and survives snapshot validation and delivery',()=>{
  const host=networkRace(members,'host',42),guest=networkRace(members,'guest',42);
  for(const [i,r] of host.racers.slice(0,2).entries()){const b=r.body;b.x=b.px=i*60;b.y=b.py=0;b.heading=b.previousHeading=0;b.vx=i===0?350:0;b.invincible=0;}
  host.collisions();const contacts=host.events.filter(e=>e.type==='collision');
  assert.equal(contacts.length,1);assert.deepEqual([contacts[0].racer,contacts[0].other].sort(),[0,1]);assert(contacts[0].x>0&&contacts[0].x<60);
  const state=JSON.parse(JSON.stringify(snapshot(host,1,contacts)));assert(validSnapshot(state));applySnapshot(guest,state);assert.deepEqual(guest.events,JSON.parse(JSON.stringify(contacts)));
  for(const other of [-1,8,1.5,NaN,'0',contacts[0].racer]){const bad=structuredClone(state);bad.events[0].other=other;assert(!validSnapshot(bad),'invalid second collision participant');}
  const previous=structuredClone(state);delete previous.events[0].other;assert(validSnapshot(previous),'old optional-field-free events remain readable');
});
