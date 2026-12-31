import test from 'node:test';
import assert from 'node:assert/strict';
import { trafficImpact, trafficCueLayers, type TrafficImpactEvent } from '../src/traffic-impact.ts';
import { eventMix } from '../src/audio-mix.ts';
import type { RaceEvent } from '../src/race.ts';
const body={x:0,y:0,heading:0};
const hit=(data:Partial<TrafficImpactEvent>={}):TrafficImpactEvent=>({type:'collision',impactKind:'traffic',racer:0,x:0,y:0,value:150,normalX:0,normalY:1,...data});
test('civilian impact severity controls sparse glancing scrape and forceful vehicle-specific contact',()=>{
 const scrape=trafficImpact(hit({value:55}),body,0)!,car=trafficImpact(hit({value:200}),body,0)!,bus=trafficImpact(hit({value:300,impactHeavy:true}),body,0)!;
 assert.equal(scrape.cue,'traffic-scrape');assert.equal(car.cue,'traffic-crash');assert.equal(bus.cue,'traffic-heavy');
 assert(scrape.sparks<car.sparks&&car.sparks<bus.sparks);assert(scrape.kick<car.kick&&car.kick<bus.kick&&bus.kick<=.645);
 assert(scrape.chips<car.chips&&car.chips<bus.chips);assert.equal(scrape.smoke,0);assert(bus.smoke>0);
 assert.equal(trafficImpact(hit({value:30,impactHeavy:true}),body,0)!.cue,'traffic-scrape');
});
test('traffic contact normal is normalized and both camera shove and audio pan are directional',()=>{
 const right=trafficImpact(hit({normalX:0,normalY:8}),body,0)!,left=trafficImpact(hit({normalX:0,normalY:-8}),body,0)!;
 assert.equal(right.ny,1);assert.equal(left.ny,-1);assert.equal(right.pan,-left.pan);assert(right.pan<0&&left.pan>0);
 const centered=trafficImpact(hit({normalX:0,normalY:0}),body,0)!;assert.equal(centered.nx,-1);assert(Math.abs(centered.ny)<1e-6);
 const safe=trafficImpact(hit({normalX:NaN,normalY:Infinity,value:Infinity}),body,0)!;assert(Number.isFinite(safe.kick));assert(Number.isFinite(safe.pan));
 const remote=trafficImpact(hit({racer:2,normalX:0,normalY:1}),body,0)!;assert.equal(remote.kick,0);assert.equal(remote.shake,0);
});
test('legacy traffic wording remains supported, while ordinary collisions retain their original cue',()=>{
 const legacy=trafficImpact(hit({impactKind:undefined,text:'버스 접촉',impactHeavy:undefined}),body,0)!;assert.equal(legacy.heavy,true);
 assert.equal(trafficImpact(hit({impactKind:undefined,text:undefined}),body,0),undefined);
 assert.equal(trafficImpact(hit({impactKind:'wall',text:'차량 접촉'}),body,0),undefined);
 const ordinary=eventMix({type:'collision',x:0,y:0,value:150,racer:0},body,0)!;assert.equal('trafficCue' in ordinary,false);
 const roadHit=eventMix(hit({value:300,impactHeavy:true}) as RaceEvent,body,0)!;assert('trafficCue' in roadHit&&roadHit.trafficCue==='traffic-heavy');assert.equal(roadHit.priority,4);
 const remote=eventMix(hit({racer:2,x:0,y:300,value:300,impactHeavy:true}) as RaceEvent,body,0)!;assert(remote.gain<roadHit.gain&&remote.priority===1&&remote.pan>0);
 assert.equal(eventMix(hit({racer:2,x:0,y:1200}) as RaceEvent,body,0),undefined);
});
test('three traffic sounds use distinct original short metal/body layers, not explosion cues',()=>{
 const scrape=trafficCueLayers('traffic-scrape',.2),car=trafficCueLayers('traffic-crash',.7),bus=trafficCueLayers('traffic-heavy',1);
 assert.equal(scrape.length,3);assert.equal(car.length,4);assert.equal(bus.length,4);
 const bodyTone=(layers:ReturnType<typeof trafficCueLayers>)=>layers.find(v=>v.kind==='tone')!;
 assert(bodyTone(bus).from<bodyTone(car).from&&bodyTone(car).from<bodyTone(scrape).from);
 assert(bodyTone(bus).duration>bodyTone(car).duration&&bodyTone(car).duration>bodyTone(scrape).duration);
 for(const layers of [scrape,car,bus])assert(layers.every(v=>v.start+v.duration<.55));
});
