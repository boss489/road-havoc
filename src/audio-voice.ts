import {chooseVictim,limiterCurve,type AudioSettings} from './audio-mix.ts';
import type {Item} from './data.ts';
import {trafficCueLayers} from './traffic-impact.ts';
type AudioCtx=AudioContext|OfflineAudioContext;
export type Mixer=ReturnType<typeof createMixer>;
export function createMixer(c:AudioCtx,destination:AudioNode){const master=c.createGain(),music=c.createGain(),musicState=c.createGain(),duck=c.createGain(),engine=c.createGain(),effects=c.createGain(),compressor=c.createDynamicsCompressor(),limiter=c.createWaveShaper();compressor.threshold.value=-13;compressor.knee.value=16;compressor.ratio.value=5;compressor.attack.value=.003;compressor.release.value=.18;limiter.curve=limiterCurve;limiter.oversample='none';music.connect(musicState).connect(duck).connect(master);engine.connect(master);effects.connect(master);master.connect(compressor).connect(limiter).connect(destination);return {master,music,musicState,duck,engine,effects,compressor,limiter};}
export function setMix(m:Mixer,c:AudioCtx,v:AudioSettings,hidden=false){const t=c.currentTime;m.master.gain.setTargetAtTime(hidden?0:v.volume,t,.025);m.music.gain.setTargetAtTime(v.music?v.musicVolume*.57:0,t,.035);m.engine.gain.setTargetAtTime(v.engineVolume,t,.035);m.effects.gain.setTargetAtTime(v.effectsVolume,t,.025);}
export function createNoise(c:AudioCtx){const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0);let seed=7712;for(let i=0;i<data.length;i++)data[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1;return buffer;}
export class Voice{private sources=new Set<AudioScheduledSourceNode>();private gate:GainNode;private at:number;private closed=false;private released=false;private panner?:StereoPannerNode;
 constructor(private c:AudioCtx,bus:AudioNode,private noise:AudioBuffer,private offset:number,readonly priority:number,gain:number,pan:number,private done:()=>void){this.at=c.currentTime;this.gate=c.createGain();this.gate.gain.value=gain;const p=this.panner=c.createStereoPanner?.();if(p){p.pan.value=pan;this.gate.connect(p).connect(bus);}else this.gate.connect(bus);}
 private schedule(src:AudioScheduledSourceNode,node:AudioNode,start:number,duration:number,level:number,attack=.004){const c=this.c,t=this.at+start,end=t+duration,g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0002,level),t+Math.min(attack,duration*.25));g.gain.exponentialRampToValueAtTime(.0001,end);node.connect(g).connect(this.gate);this.sources.add(src);src.onended=()=>{this.sources.delete(src);src.disconnect();node.disconnect();g.disconnect();if(!this.sources.size)this.close();};if(src instanceof AudioBufferSourceNode)src.start(t,this.offset);else src.start(t);src.stop(end);}
 sample(buffer:AudioBuffer,cut:readonly [number,number],level:number,rate=1){
  const src=this.c.createBufferSource(),gain=this.c.createGain();
  src.buffer=buffer;src.playbackRate.value=rate;
  // Fade the edges of the cut, adjusting wall-clock duration for pitch.
  const end=this.at+cut[1]/rate;
  gain.gain.setValueAtTime(0,this.at);
  gain.gain.linearRampToValueAtTime(level,this.at+.002);
  gain.gain.setValueAtTime(level,end-.008);
  gain.gain.linearRampToValueAtTime(0,end);
  src.connect(gain).connect(this.gate);
  this.sources.add(src);
  src.onended=()=>{this.sources.delete(src);src.disconnect();gain.disconnect();if(!this.sources.size)this.close();};
  src.start(this.at,cut[0],cut[1]);
 }
 tone(start:number,duration:number,from:number,to:number,level:number,type:OscillatorType='sine',attack=.004){const o=this.c.createOscillator(),t=this.at+start;o.type=type;o.frequency.setValueAtTime(Math.max(16,from),t);o.frequency.exponentialRampToValueAtTime(Math.max(16,to),t+duration*.87);this.schedule(o,o,start,duration,level,attack);}
 grit(start:number,duration:number,from:number,to:number,level:number,q=.85,attack=.003){const n=this.c.createBufferSource(),f=this.c.createBiquadFilter(),t=this.at+start;n.buffer=this.noise;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(Math.max(30,from),t);f.frequency.exponentialRampToValueAtTime(Math.max(30,to),t+duration*.8);n.connect(f);this.schedule(n,f,start,duration,level,attack);}
 stop(){const t=this.c.currentTime;this.gate.gain.setTargetAtTime(0,t,.003);this.release();for(const s of this.sources){try{s.stop(t+.012);}catch{}}if(this.c.state!=='running'||!this.sources.size)this.close();}
 private release(){if(!this.released){this.released=true;this.done();}}
 private close(){if(this.closed)return;this.closed=true;this.gate.disconnect();this.panner?.disconnect();this.release();}
}
export class VoicePool{private voices:Voice[]=[];private offset=0;private dropped=0;private preempted=0;constructor(private c:AudioCtx,private bus:AudioNode,private noise:AudioBuffer,readonly cap=12){}play(priority:number,gain:number,pan:number,fn:(v:Voice)=>void){const idx=chooseVictim(this.voices,priority,this.cap);if(idx===-2){this.dropped++;return false;}if(idx>=0){this.preempted++;this.voices[idx].stop();}this.offset=(this.offset+1)%17;const voice=new Voice(this.c,this.bus,this.noise,this.offset*.031,priority,gain,pan,()=>{this.voices=this.voices.filter(v=>v!==voice);});this.voices.push(voice);try{fn(voice);return true;}catch{voice.stop();return false;}}stop(){for(const v of [...this.voices])v.stop();this.voices=[];}stats(){return {active:this.voices.length,cap:this.cap,dropped:this.dropped,preempted:this.preempted};}}
export type Cue='traffic-scrape'|'traffic-crash'|'traffic-heavy'|'collision'|'explosion'|'boost'|'shot'|'pickup'|'drift'|'finish'|'emp'|'rock'|'takeoff'|'landing'|'near'|'lap'|'final'|'warning'|'siren'|'count'|'go'|'shift'|'ui'|'reward'|'equip'|'error';
export function effectCue(v:Voice,cue:Cue,strength=1){const s=Math.max(.1,Math.min(1,strength));switch(cue){
 case 'traffic-scrape':case 'traffic-crash':case 'traffic-heavy':
  for(const layer of trafficCueLayers(cue,s)){const {start,duration,from,to,level}=layer;if(layer.kind==='grit')v.grit(start,duration,from,to,level,layer.q);else v.tone(start,duration,from,to,level,'triangle');}break;
 case 'collision':v.grit(0,.08+s*.19,1100+s*2700,260+s*510,.21+.32*s,.9);v.tone(.005,.09+s*.14,220+s*40,58,.21*s,'triangle');if(s>.55)v.grit(.045,.24,2600,450,.18*s);break;
 case 'explosion':v.grit(0,.6,2050,240,.49,.65);v.tone(0,.59,115,26,.37);v.grit(.07,.28,5100,570,.25);break;
 case 'boost':v.grit(0,.46,440,2900,.32,1.4,.025);v.tone(.015,.33,145,490,.16,'triangle');break;
 case 'shot':v.grit(0,.105,5800,1250,.26);v.tone(.003,.075,280,95,.12,'triangle');break;
 case 'pickup':v.tone(0,.13,630,890,.13,'triangle');v.tone(.07,.18,1020,1320,.11);break;
 case 'drift':v.grit(0,.17,1800,420,.08*s);v.tone(0,.16,510,780,.14,'triangle');v.tone(.1,.21,910,1320,.14*s);break;
 case 'finish':v.tone(0,.23,392,392,.18,'triangle');v.tone(.19,.26,587,587,.18,'triangle');v.tone(.4,.53,784,784,.22,'triangle');v.tone(.4,.5,988,988,.13);break;
 case 'emp':v.tone(0,.42,1440,48,.19,'sawtooth');v.grit(0,.25,4750,440,.16);break;
 case 'rock':v.grit(0,.36,1100,180,.43,.77);v.tone(.008,.35,155,35,.3,'triangle');v.grit(.013,.17,4500,780,.21);break;
 case 'takeoff':v.grit(0,.21,960,2600,.16,1.4,.026);v.tone(.025,.13,150,340,.06,'triangle');break;
 case 'landing':v.tone(0,.14,118,49,.18*s,'triangle');v.grit(0,.22,990,340,.29*s,.72);break;
 case 'near':v.grit(0,.17,1130,3300,.14,1.6,.02);v.tone(.028,.19,680,980,.1,'triangle');break;
 case 'lap':v.tone(0,.12,540,740,.12,'triangle');v.tone(.08,.18,880,1060,.13);break;
 case 'final':v.tone(0,.18,480,480,.17,'triangle');v.tone(.135,.18,640,640,.16,'triangle');v.tone(.27,.32,960,1040,.17,'triangle');break;
 case 'warning':v.tone(0,.15,840,690,.19,'triangle');v.tone(.18,.17,840,690,.19,'triangle');break;
 case 'siren':v.tone(0,.23,550,1010,.19,'triangle');v.tone(.22,.29,1010,485,.17,'triangle');break;
 case 'count':v.tone(0,.16,520,478,.18,'triangle');break;case 'go':v.tone(0,.25,760,1120,.23,'triangle');v.tone(.02,.24,380,560,.12);break;
 case 'shift':v.grit(0,.085,920,460,.10);v.tone(0,.07,150,80,.06,'triangle');break;
 case 'ui':v.tone(0,.065,750,940,.09,'triangle');break;
 case 'reward':v.tone(0,.19,523,698,.15,'triangle');v.tone(.12,.28,870,1060,.16);v.tone(.22,.37,1310,1310,.12);break;
 case 'equip':v.tone(0,.1,390,590,.11,'triangle');v.tone(.08,.16,690,950,.13);break;
 case 'error':v.tone(0,.19,300,145,.14,'triangle');break;
 }}
export function itemCue(v:Voice,item:Item){switch(item){case 'gun':for(let i=0;i<3;i++){v.grit(i*.065,.08,5800,850,.19);v.tone(i*.065,.07,240,80,.08,'square');}break;case 'missile':v.grit(0,.4,650,2500,.22);v.tone(0,.35,130,650,.10,'sawtooth');break;case 'multi':for(let i=0;i<3;i++){v.tone(i*.07,.23,180+i*50,650+i*100,.07,'sawtooth');v.grit(i*.07,.21,1100,3200,.09);}break;case 'mine':v.tone(0,.08,440,440,.12,'square');v.tone(.14,.13,880,880,.13);break;case 'oil':v.grit(0,.4,500,210,.18);v.tone(0,.3,180,55,.12);break;case 'emp':effectCue(v,'emp');break;case 'shock':v.tone(0,.55,170,28,.26);v.grit(.06,.3,800,310,.16);break;case 'shield':v.tone(0,.55,420,1200,.12);v.tone(.04,.5,630,1800,.10,'triangle');break;case 'repair':[660,830,990].forEach((n,i)=>v.tone(i*.1,.24,n,n,.12));break;case 'jammer':[900,370,1100,260].forEach((n,i)=>v.tone(i*.07,.12,n,n*.7,.055,'square'));break;case 'armor':v.grit(0,.22,1800,220,.22);v.tone(0,.35,240,65,.16,'triangle');break;case 'ram':v.tone(0,.4,95,48,.18,'triangle');v.grit(.02,.2,3100,300,.22);break;case 'nitro':v.tone(0,.32,380,1000,.13,'triangle');break;case 'airstrike':[0,.18,.36].forEach(t=>v.tone(t,.12,740,520,.15,'triangle'));break;}}
