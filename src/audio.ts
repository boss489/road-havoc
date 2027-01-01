import {DrivingSamples} from './samples.ts';
import type {Body} from './physics.ts';
import type {Surface} from './terrain.ts';
import type {Mode} from './data.ts';
import type {RaceEvent} from './race.ts';
import {audioDefaults,audioPreferences,engineTargets,eventMix,raceMusic,isMapMusic,prepareMusicLoop,type AudioSettings,type MusicTrack} from './audio-mix.ts';
import {createMixer,createNoise,setMix,VoicePool,effectCue,itemCue,type Mixer,type Cue} from './audio-voice.ts';
type MusicInfo={id:MusicTrack;file:string;bpm:number;seconds:number;loopStart:number;loopEnd?:number;seam?:number};
type Playing={track:MusicTrack;source:AudioBufferSourceNode;gain:GainNode;started:number;offset:number;info:MusicInfo};
class MusicDirector{
 private manifest?:Promise<MusicInfo[]>;private cache=new Map<MusicTrack,{buffer:AudioBuffer,info:MusicInfo}>();private pending=new Map<MusicTrack,Promise<{buffer:AudioBuffer,info:MusicInfo}>>();private active?:Playing;private outgoing=new Set<Playing>();private desired:MusicTrack='garage';private revision=0;private failedUntil=0;private lastFailure?:MusicTrack;private previousPhase?:{track:MusicTrack;phase:number};
 constructor(private c:AudioContext,private bus:AudioNode){}
 private metadata(){if(!this.manifest)this.manifest=fetch(`${import.meta.env.BASE_URL}assets/music/manifest.json`).then(async r=>{if(!r.ok)throw Error('music manifest '+r.status);const d=await r.json();if(!Array.isArray(d.tracks)||!d.tracks.length)throw Error('invalid music manifest');return d.tracks as MusicInfo[];}).catch(err=>{this.manifest=undefined;throw err;});return this.manifest;}
 private load(track:MusicTrack){const found=this.cache.get(track);if(found){this.cache.delete(track);this.cache.set(track,found);return Promise.resolve(found);}const existing=this.pending.get(track);if(existing)return existing;const task=this.metadata().then(async list=>{const info=list.find(t=>t.id===track);if(!info||info.file!==`${track}.mp3`||!Number.isFinite(info.loopStart)||!Number.isFinite(info.seconds)||info.seconds<=0||info.seconds>150||info.loopStart<0)throw Error('invalid track');const response=await fetch(`${import.meta.env.BASE_URL}assets/music/${info.file}`);if(!response.ok||response.status===204)throw Error('music asset '+response.status);const buffer=await this.c.decodeAudioData(await response.arrayBuffer());if(buffer.duration+.015<info.loopStart+info.seconds)throw Error('music truncated');const loop=prepareMusicLoop(buffer,info.loopStart,info.seconds),value={buffer,info:{...info,...loop}};this.cache.set(track,value);while(this.cache.size>2)this.cache.delete(this.cache.keys().next().value!);return value;}).finally(()=>this.pending.delete(track));this.pending.set(track,task);return task;}
 set(track:MusicTrack,enabled:boolean){
  this.desired=track;
  if(!enabled||this.c.state!=='running'){this.revision++;return;}
  if(this.active?.track===track)return;
  if(this.lastFailure===track&&performance.now()<this.failedUntil)return;
  const rev=++this.revision,valid=()=>rev===this.revision&&this.desired===track&&this.c.state==='running';
  const play=(actual:MusicTrack,buffer:AudioBuffer,info:MusicInfo)=>{
   if(!valid()||this.active?.track===actual)return;
   const c=this.c,t=c.currentTime,old=this.active,oldPhase=old?t-old.started+old.offset:0;
   // Racing tracks transition at matching beat position even when the maps use different tempos.
   // A fresh garage/race transition starts the opening phrase rather than truncating it.
   const phase=old&&old.track!=='garage'&&actual!=='garage'?(old.info.bpm===info.bpm?oldPhase%info.seconds:((oldPhase*old.info.bpm/60)%4)*60/info.bpm):this.previousPhase?.track===actual?this.previousPhase.phase%info.seconds:0;
   const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;source.loop=true;source.loopStart=info.loopStart;source.loopEnd=info.loopEnd??Math.min(buffer.duration,info.loopStart+info.seconds);
   gain.gain.value=0;source.connect(gain).connect(this.bus);const entry:Playing={track:actual,source,gain,started:t,offset:phase,info};
   source.onended=()=>{this.outgoing.delete(entry);source.disconnect();gain.disconnect();if(this.active===entry)this.active=undefined;};
   source.start(t,source.loopStart+Math.max(0,phase));gain.gain.linearRampToValueAtTime(1,t+.62);this.active=entry;if(old)this.fade(old,.62);
   if(actual==='sprint'||actual==='combat'||isMapMusic(actual))void this.load('final').catch(()=>{});
  };
  void this.load(track).then(({buffer,info})=>{if(!valid())return;this.lastFailure=undefined;play(track,buffer,info);}).catch(()=>{
   if(!valid())return;this.lastFailure=track;this.failedUntil=performance.now()+2500;
   // Maps are loaded on demand. Offline or a failed map fetch falls back to the
   // precached original race score; the requested region remains available for retry.
   if(isMapMusic(track))void this.load('sprint').then(({buffer,info})=>play('sprint',buffer,info)).catch(()=>{});
  });
 }
 private fade(entry:Playing,duration:number){if(this.outgoing.has(entry))return;const t=this.c.currentTime;this.outgoing.add(entry);if(entry.gain.gain.cancelAndHoldAtTime)entry.gain.gain.cancelAndHoldAtTime(t);else entry.gain.gain.cancelScheduledValues(t);entry.gain.gain.setTargetAtTime(0,t,duration/5);try{entry.source.stop(t+duration+.04);}catch{}while(this.outgoing.size>1){const first=this.outgoing.values().next().value!;this.outgoing.delete(first);try{first.source.stop(t+.012);}catch{}}}
 stop(){this.revision++;const active=this.active;this.active=undefined;if(active){this.previousPhase={track:active.track,phase:(this.c.currentTime-active.started+active.offset)%active.info.seconds};this.fade(active,.09);}}
 reset(){this.revision++;const list=[...this.outgoing,...(this.active?[this.active]:[])];this.outgoing.clear();this.active=undefined;for(const p of list){try{p.source.stop();}catch{}p.source.disconnect();p.gain.disconnect();}this.cache.clear();this.pending.clear();}
 state(){return {track:this.active?.track??null,desired:this.desired,decoded:this.cache.size,loading:this.pending.size,fading:this.outgoing.size,failed:this.lastFailure??null,seam:this.active?.info.seam??null,phase:this.active?(this.c.currentTime-this.active.started+this.active.offset)%this.active.info.seconds:null};}
}
type Loop={source:AudioBufferSourceNode;filter:BiquadFilterNode;gain:GainNode};
type Scene='garage'|'race'|'paused'|'result';
export class AudioSystem{
 private samples?:DrivingSamples;
 private context?:AudioContext;private mix?:Mixer;private music?:MusicDirector;private pool?:VoicePool;private engine?:OscillatorNode;private harmonic?:OscillatorNode;private sub?:OscillatorNode;private engineFilter?:BiquadFilterNode;private engineGain?:GainNode;private harmonicGain?:GainNode;private subGain?:GainNode;private road?:Loop;private skid?:Loop;private jet?:Loop;private wind?:Loop;private preferences:AudioSettings={...audioDefaults};private scene:Scene='garage';private mode:Mode='classic';private region?:number;private lap=1;private hidden=false;private vehicle='';private gear=0;private lastShift=-1;private lastBooster=false;private lastCue=new Map<string,number>();private duckUntil=0;private driveFinished=false;private dangerKey='';private lastGround='asphalt';private driveGain=0;private cueCounts:Partial<Record<Cue|'item',number>>={};
 /** Synchronous trusted gesture, never awaits a soundtrack. */
 unlock(){if(this.hidden)return;try{if(!this.context||this.context.state==='closed')this.create();const c=this.context;if(!c)return;if(c.state!=='running')void c.resume().then(()=>this.applyMusic()).catch(()=>{});else this.applyMusic();}catch{}}
 private create(){const Context=window.AudioContext??(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!Context)return;const c=this.context=new Context(),m=this.mix=createMixer(c,c.destination),noise=createNoise(c);
  // A replacement context starts its own clock and has fresh oscillator defaults.
  this.lastCue.clear();this.lastShift=-1;this.duckUntil=0;this.vehicle='';
  this.samples=new DrivingSamples(c,m.engine);
  this.pool=new VoicePool(c,m.effects,noise,12);this.music=new MusicDirector(c,m.music);this.engineFilter=c.createBiquadFilter();this.engineFilter.type='lowpass';this.engineFilter.frequency.value=450;this.engineGain=c.createGain();this.engineGain.gain.value=0;this.engineFilter.connect(this.engineGain).connect(m.engine);this.engine=c.createOscillator();this.engine.type='sawtooth';this.engine.frequency.value=52;this.engine.connect(this.engineFilter);this.engine.start();this.harmonic=c.createOscillator();this.harmonicGain=c.createGain();this.harmonicGain.gain.value=.28;this.harmonic.type='triangle';this.harmonic.connect(this.harmonicGain).connect(this.engineFilter);this.harmonic.start();this.sub=c.createOscillator();this.subGain=c.createGain();this.subGain.gain.value=.18;this.sub.type='sine';this.sub.connect(this.subGain).connect(this.engineFilter);this.sub.start();const loop=(frequency:number,q:number):Loop=>{const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=noise;source.loop=true;filter.type='bandpass';filter.Q.value=q;filter.frequency.value=frequency;gain.gain.value=0;source.connect(filter).connect(gain).connect(m.engine);source.start();return {source,filter,gain};};this.road=loop(640,.82);this.skid=loop(1750,1.65);this.jet=loop(1250,.68);this.wind=loop(310,.57);
  m.master.gain.value=0;
  setMix(m,c,this.preferences,this.hidden);
  m.musicState.gain.value=this.scene==='paused'?0:1;
  c.onstatechange=()=>{
   if(c!==this.context)return;
   if(c.state==='running')this.applyMusic();
   else{this.pool?.stop();this.stopDrive();}
   if(c.state==='closed'){
    this.music?.reset();this.samples=undefined;this.context=undefined;this.mix=undefined;
   }
  };
 }
 settings(value:AudioSettings){
  this.preferences=audioPreferences(value);
  if(this.context&&this.mix)setMix(this.mix,this.context,this.preferences,this.hidden);
  if(!this.preferences.volume||!this.preferences.effectsVolume)this.pool?.stop();
  if(!this.preferences.music||this.preferences.musicVolume===0||this.preferences.volume===0)this.music?.stop();
  else this.applyMusic();
 }
 private enabledMusic(){return !this.hidden&&this.preferences.music&&this.preferences.volume>0&&this.preferences.musicVolume>0&&this.scene!=='paused';}
 private applyMusic(){const c=this.context,m=this.mix;if(!c||!m||c.state!=='running')return;m.musicState.gain.setTargetAtTime(this.scene==='paused'||this.hidden?0:this.scene==='result'?.76:1,c.currentTime,.12);this.music?.set(this.scene==='race'||this.scene==='paused'?raceMusic(this.mode,this.lap,this.region):'garage',this.enabledMusic());}
 garage(){if(this.scene!=='garage'){this.stopDrive();this.pool?.stop();this.scene='garage';this.resetDucking();this.applyMusic();}}
 beginRace(mode:Mode,region?:number){this.stopDrive();this.pool?.stop();this.mode=mode;this.region=region;this.lap=1;this.driveFinished=false;this.dangerKey='';this.scene='race';this.vehicle='';this.gear=0;this.lastShift=-1;this.lastCue.clear();this.resetDucking();this.applyMusic();}
 pauseRace(){this.scene='paused';this.dangerKey='';this.stopDrive();this.pool?.stop();this.resetDucking();this.applyMusic();}
 resumeRace(){this.scene='race';this.unlock();this.applyMusic();}
 result(){if(this.scene==='result')return;this.scene='result';this.stopDrive();this.pool?.stop();this.resetDucking();this.applyMusic();}
 setHidden(hidden:boolean){
  if(this.hidden===hidden)return;
  this.hidden=hidden;
  const c=this.context,m=this.mix;
  if(!c||!m)return;
  setMix(m,c,this.preferences,hidden);
  if(hidden){
   this.stopDrive();this.pool?.stop();this.music?.stop();
   m.master.gain.setValueAtTime(0,c.currentTime);
   m.musicState.gain.setValueAtTime(0,c.currentTime);
   // A quick pageshow may arrive before the suspend promise settles.
   void c.suspend().then(()=>{if(c===this.context&&!this.hidden)this.unlock();}).catch(()=>{});
  }else{this.unlock();this.applyMusic();}
 }
 private stopDrive(){
  this.samples?.stop();
  const c=this.context;
  if(!c)return;
  const t=c.currentTime;
  for(const g of [this.engineGain,this.road?.gain,this.skid?.gain,this.jet?.gain,this.wind?.gain])
   g?.gain.setTargetAtTime(0,t,c.state==='running' ? .045 : 0);
  this.driveGain=0;this.lastBooster=false;
 }
 private resetDucking(){const c=this.context,m=this.mix;if(!c||!m)return;this.duckUntil=0;m.duck.gain.cancelScheduledValues(c.currentTime);m.duck.gain.setTargetAtTime(1,c.currentTime,.12);}
 private duck(level:number,duration:number){const c=this.context,m=this.mix;if(!c||!m)return;const t=c.currentTime,end=Math.max(t+duration,this.duckUntil);this.duckUntil=end;const g=m.duck.gain;g.cancelScheduledValues(t);g.setTargetAtTime(level,t,.024);g.setTargetAtTime(1,end,.18);}
 drive(b:Body,kind:Surface,throttle:number){
  const c=this.context;
  if(!c||!this.engineGain||c.state!=='running'||this.hidden||this.scene!=='race'||this.driveFinished)return;
  const t=c.currentTime,v=engineTargets(b,throttle,kind);
  if(v.vehicle!==this.vehicle){
   this.engine!.type=v.wave;this.harmonic!.type=v.harmonicWave;
   this.vehicle=v.vehicle;this.gear=v.gear;
  }else if(v.shift&&v.gear!==this.gear&&Math.abs(b.forwardSpeed)>45&&t-this.lastShift>.22){
   this.cue('shift',1,.58);this.lastShift=t;this.gear=v.gear;
  }
  this.engine!.frequency.setTargetAtTime(v.freq,t,.072);
  this.harmonic!.frequency.setTargetAtTime(v.harmonic,t,.077);
  this.sub!.frequency.setTargetAtTime(v.sub,t,.08);
  this.engineFilter!.frequency.setTargetAtTime(v.filter,t,.095);
  const sampled=this.samples?.drive(v);
  this.engineGain.gain.setTargetAtTime(v.engine*(sampled?.motor ? .56 : 1),t,.065);
  this.harmonicGain!.gain.setTargetAtTime(v.harmonicGain,t,.075);
  this.subGain!.gain.setTargetAtTime(v.subGain,t,.075);
  this.road!.filter.frequency.setTargetAtTime(v.rollFrequency,t,.08);
  this.road!.gain.gain.setTargetAtTime(v.roll*(sampled?.road ? .5 : 1),t,.065);
  this.skid!.filter.frequency.setTargetAtTime(v.skidFrequency,t,.07);
  this.skid!.gain.gain.setTargetAtTime(v.skid,t,.065);
  this.jet!.filter.frequency.setTargetAtTime(b.boosting?1550:680,t,.1);
  this.jet!.gain.gain.setTargetAtTime(v.boost,t,.085);
  this.wind!.gain.gain.setTargetAtTime(v.wind,t,.1);
  this.driveGain=v.engine;this.lastGround=kind;this.lastBooster=b.boosting;
 }
 private cue(kind:Cue,priority:number,gain=1,pan=0,strength=1,key:string=kind,interval=0){
  const c=this.context;
  if(!c||c.state!=='running'||this.hidden||this.scene==='paused'||!this.pool||
     this.preferences.volume===0||this.preferences.effectsVolume===0)return false;
  const t=c.currentTime,last=this.lastCue.get(key);
  if(last!==undefined&&t-last<interval)return false;
  const played=this.pool.play(priority,gain,pan,v=>{
   if(!this.samples?.play(v,kind,strength))effectCue(v,kind,strength);
  });
  if(played){
   this.lastCue.set(key,t);
   this.cueCounts[kind]=(this.cueCounts[kind]??0)+1;
   if(priority>=4)this.duck(priority===5 ? .32 : .54,kind==='finish' ? .85 : .40);
  }
  return played;
 }
 countdown(count:number){this.cue(count>0?'count':'go',4,1,0,1,'countdown',.06);}
 siren(){this.cue('siren',5,.75,0,1,'siren',.55);}
 danger(key:string,pan=0){if(!key){this.dangerKey='';return;}if(this.dangerKey===key||this.hidden||this.scene!=='race')return;if(this.cue('warning',5,.76,pan,1,'road-warning',.28)||this.preferences.effectsVolume===0||this.preferences.volume===0)this.dangerKey=key;}
 ui(kind:'ui'|'reward'|'equip'|'error'='ui'){this.cue(kind,kind==='reward'?4:2,kind==='ui'?.77:1);}
 event(e:RaceEvent,b:Body,localId:number){
  const mix=eventMix(e,b,localId);
  if(!mix)return;
  const {priority,gain,pan,strength,local}=mix;
  if('trafficCue' in mix&&mix.trafficCue){this.cue(mix.trafficCue,priority,gain,pan,strength,local?'player-impact':'near-impact',local?.11:.17);return;}
  if(e.type==='lap'){if(e.value<=this.lap)return;this.lap=Math.min(3,e.value);if(this.lap===3){this.applyMusic();this.cue('final',5,gain,0,1,'final',2);}else{this.applyMusic();this.cue('lap',4,gain,0,1,'lap',.3);}return;}
  if(e.type==='finish'){if(local&&!this.driveFinished){this.driveFinished=true;this.stopDrive();this.cue('finish',5,1,0,1,'player-finish',2);}return;}
  // A nitro item and the boost it causes on the next physics step share
  // one onset. Nearby racers cannot consume the driver's cooldown.
  if(e.type==='boost'||e.type==='item'&&e.item==='nitro'){
   const played=this.cue('boost',local ? priority : 1,local ? gain : gain*.31,pan,strength,
     local ? 'driver-boost' : 'pack-boost',local ? .36 : .85);
   if(played&&e.type==='item')this.cueCounts.item=(this.cueCounts.item??0)+1;
   return;
  }
  if(e.type==='item'){
   const item=e.item;
   if(item&&this.context?.state==='running'&&!this.hidden&&this.scene==='race'&&
      this.preferences.volume>0&&this.preferences.effectsVolume>0&&
      this.pool?.play(priority,gain,pan,v=>itemCue(v,item)))this.cueCounts.item=(this.cueCounts.item??0)+1;
   return;
  }
  const cue=e.type==='jump'?(e.text==='CLEAN LANDING'?'landing':'takeoff'):e.type==='warning'&&e.text?.includes('TAKEDOWN')?'reward':e.type;
  const key=e.type==='collision'?(local?'player-impact':'near-impact'):e.type==='warning'?'warning':cue;
  const intervals:Partial<Record<Cue,number>>={collision:local?.075:.12,explosion:.055,rock:.14,warning:.5,pickup:.08,near:.12,drift:.2,emp:.12,takeoff:.22,landing:.22};
  this.cue(cue,priority,gain,pan,strength,key,intervals[cue]??0);
 }
 debug(){return {context:this.context?.state??'none',scene:this.scene,region:this.region,hidden:this.hidden,driveGain:this.driveGain,vehicle:this.vehicle,ground:this.lastGround,boosting:this.lastBooster,music:this.music?.state(),voices:this.pool?.stats(),cues:{...this.cueCounts},preferences:{...this.preferences}};}
}
export const sound=new AudioSystem();
