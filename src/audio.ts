import { surfaces,type Surface } from './terrain.ts';
import type { Item } from './data.ts';
import type { Body } from './physics.ts';
export class AudioSystem {
  context?:AudioContext;master?:GainNode;engine?:OscillatorNode;harmonic?:OscillatorNode;engineGain?:GainNode;filter?:BiquadFilterNode;skidGain?:GainNode;music?:AudioBufferSourceNode;musicGain?:GainNode;noise?:AudioBuffer;volume=.55;musicEnabled=true;lastImpact=0;boostGain?:GainNode;wasBoosting=false;
  private tyreGain?:GainNode;
  private tyreFilter?:BiquadFilterNode;
  async start(){
    if(this.context){await this.context.resume();return;}
    const ctx=this.context=new AudioContext();this.master=ctx.createGain();this.master.gain.value=this.volume;this.master.connect(ctx.destination);
    this.filter=ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=500;this.engineGain=ctx.createGain();this.engineGain.gain.value=0;
    this.engine=ctx.createOscillator();this.engine.type='sawtooth';this.harmonic=ctx.createOscillator();this.harmonic.type='triangle';this.engine.connect(this.filter);this.harmonic.connect(this.filter);this.filter.connect(this.engineGain);this.engineGain.connect(this.master);this.engine.start();this.harmonic.start();
    this.noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const source=ctx.createBufferSource();source.buffer=this.noise;source.loop=true;const skidFilter=ctx.createBiquadFilter();skidFilter.type='bandpass';skidFilter.frequency.value=1500;skidFilter.Q.value=1.8;this.skidGain=ctx.createGain();this.skidGain.gain.value=0;source.connect(skidFilter);skidFilter.connect(this.skidGain);this.skidGain.connect(this.master);source.start();
    // One filtered, locally generated noise loop for all wheel/ground sounds.
    const wheels=ctx.createBufferSource();wheels.buffer=this.noise;wheels.loop=true;
    this.tyreFilter=ctx.createBiquadFilter();this.tyreFilter.type='bandpass';this.tyreFilter.Q.value=.85;
    this.tyreGain=ctx.createGain();this.tyreGain.gain.value=0;
    wheels.connect(this.tyreFilter).connect(this.tyreGain).connect(this.master);wheels.start();
    const jet=ctx.createBufferSource();jet.buffer=this.noise;jet.loop=true;const jetFilter=ctx.createBiquadFilter();jetFilter.type='bandpass';jetFilter.frequency.value=850;jetFilter.Q.value=.7;this.boostGain=ctx.createGain();this.boostGain.gain.value=0;jet.connect(jetFilter);jetFilter.connect(this.boostGain);this.boostGain.connect(this.master);jet.start();
    try{const buffer=await ctx.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}assets/night-drive.wav`)).arrayBuffer());this.music=ctx.createBufferSource();this.music.buffer=buffer;this.music.loop=true;this.musicGain=ctx.createGain();this.musicGain.gain.value=this.musicEnabled?.23:0;this.music.connect(this.musicGain);this.musicGain.connect(this.master);this.music.start();}catch{ /* Engine and effects remain available when music decoding is unavailable. */ }
  }
  settings(volume:number,music:boolean){this.volume=volume;this.musicEnabled=music;if(this.master)this.master.gain.value=volume;if(this.musicGain)this.musicGain.gain.value=music?.23:0;}
  update(b?:Body,paused=false,kind:Surface='asphalt'){if(!this.context||!this.engineGain)return;const t=this.context.currentTime;const intensity=b&&!paused&&!b.z?Math.min(1,Math.abs(b.forwardSpeed)/400):0;
    const volume=kind==='asphalt'?0:kind==='water'?.16:kind==='wet'||kind==='ice'?.051:.095;
    this.tyreGain?.gain.setTargetAtTime(intensity*volume,t,.055);
    this.tyreFilter?.frequency.setTargetAtTime(surfaces[kind].frequency*(.55+.55*intensity),t,.05);
    if(!b||paused){this.alert?.stop();this.alert=undefined;this.engineGain.gain.setTargetAtTime(0,t,.06);this.skidGain!.gain.setTargetAtTime(0,t,.06);this.boostGain?.gain.setTargetAtTime(0,t,.06);this.wasBoosting=false;return;}if(b.boosting&&!this.wasBoosting)this.effect('boost');this.wasBoosting=b.boosting;this.boostGain?.gain.setTargetAtTime(b.boosting?.09:0,t,b.boosting?.05:.18);const speed=Math.abs(b.forwardSpeed),gear=Math.floor(speed/115),rpm=50+(speed%115)*.5+gear*8,voice=b.spec.id==='volt'?1.8:b.spec.mass>1600?.72:1;this.engine!.frequency.setTargetAtTime(rpm*voice,t,.08);this.harmonic!.frequency.setTargetAtTime(rpm*1.5*voice,t,.08);this.filter!.frequency.setTargetAtTime(350+speed*1.5+(b.boosting?500:0),t,.12);this.engineGain.gain.setTargetAtTime(.035+Math.min(.06,speed/5000),t,.06);this.skidGain!.gain.setTargetAtTime(b.drifting?Math.min(.10,Math.abs(b.lateralSpeed)/1800):0,t,.12);}
  private alert?:OscillatorNode;
  siren(){
    const c=this.context;if(!c||!this.master)return;
    const voice=this.alert=c.createOscillator(),gain=c.createGain(),t=c.currentTime;
    voice.type='triangle';
    voice.frequency.setValueAtTime(550,t);
    voice.frequency.linearRampToValueAtTime(1010,t+.21);
    voice.frequency.linearRampToValueAtTime(485,t+.49);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.12,t+.04);
    gain.gain.linearRampToValueAtTime(0,t+.52);
    voice.connect(gain).connect(this.master);voice.start();voice.stop(t+.53);
    voice.onended=()=>{if(this.alert===voice)this.alert=undefined;};
  }
  tone(freq:number,duration:number,type:OscillatorType='sine',volume=.15,end=freq){if(!this.context)return;const c=this.context,o=c.createOscillator(),g=c.createGain(),t=c.currentTime;o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(10,end),t+duration);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.master!);o.start(t);o.stop(t+duration);}
  burst(duration:number,cutoff:number,volume=.25){if(!this.context||!this.noise)return;const c=this.context,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();n.buffer=this.noise;f.type='lowpass';f.frequency.value=cutoff;g.gain.setValueAtTime(volume,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+duration);n.connect(f);f.connect(g);g.connect(this.master!);n.start();n.stop(c.currentTime+duration);}
  item(item:Item){
    if(item==='gun'){for(let i=0;i<3;i++)setTimeout(()=>{this.burst(.08,4800,.1);this.tone(240,.06,'square',.035,80);},i*65);}
    else if(item==='missile'||item==='multi'){this.burst(.38,2800,.16);this.tone(item==='multi'?180:130,.35,'sawtooth',.05,650);}
    else if(item==='mine'){this.tone(440,.08,'square',.06);setTimeout(()=>this.tone(880,.13,'sine',.09),140);}
    else if(item==='oil'){this.burst(.4,500,.14);this.tone(180,.3,'sine',.08,55);}
    else if(item==='emp'){this.tone(1500,.65,'sawtooth',.08,45);this.burst(.2,6000,.06);}
    else if(item==='shock'){this.tone(170,.55,'sine',.28,28);this.burst(.3,800,.16);}
    else if(item==='shield'){this.tone(420,.55,'sine',.1,1200);this.tone(630,.5,'triangle',.05,1800);}
    else if(item==='repair'){[660,830,990].forEach((n,i)=>setTimeout(()=>this.tone(n,.24,'sine',.08),i*100));}
    else if(item==='jammer'){[900,370,1100,260].forEach((n,i)=>setTimeout(()=>this.tone(n,.12,'square',.035,n*.7),i*70));}
    else if(item==='armor'||item==='ram'){this.burst(.15,1800,.14);this.tone(item==='ram'?95:240,.35,'triangle',.14,65);}
    else if(item==='nitro')this.tone(380,.32,'triangle',.06,1000);
    else if(item==='airstrike'){[0,180,360].forEach(ms=>setTimeout(()=>this.tone(740,.12,'triangle',.08,520),ms));}
  }
  effect(type:string){
    if(type==='rock'){this.burst(.38,950,.32);this.burst(.12,5100,.1);this.tone(155,.32,'triangle',.32,38);}
    if(type==='collision'){const now=performance.now();if(now-this.lastImpact<90)return;this.lastImpact=now;this.burst(.16,2200,.2);this.tone(100,.15,'triangle',.22,35);}if(type==='explosion'){this.burst(.75,1600,.4);this.tone(120,.6,'sine',.4,22);}if(type==='boost'){this.burst(.6,3500,.14);this.tone(160,.5,'sawtooth',.055,700);}if(type==='shot'){this.burst(.13,4500,.16);this.tone(420,.12,'square',.04,110);}if(type==='pickup'||type==='drift'){this.tone(720,.16,'sine',.12,1100);setTimeout(()=>this.tone(1100,.2,'sine',.1,1600),100);}if(type==='finish'){[523,659,784,1047].forEach((n,i)=>setTimeout(()=>this.tone(n,.6,'triangle',.18),i*140));}if(type==='emp')this.tone(1300,.5,'sawtooth',.1,55);}
}
export const sound=new AudioSystem();
