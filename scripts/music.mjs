/* ROAD HAVOC — entirely original, seeded, wrap-rendered electronic score.
 * No samples, quotations or external music. MP3 assets are generated locally. */
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';
import { mapScores, renderMapScore } from './map-score.mjs';

const RATE=32000, BITRATE=96, PREROLL=.32, FRAME=1152;
const OUT=fileURLToPath(new URL('../public/assets/music/',import.meta.url));
const key=createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).update(await readFile(new URL('./map-score.mjs',import.meta.url))).update(await readFile(new URL('../package-lock.json',import.meta.url))).digest('hex');
const scores=[
  {id:'garage',title:'AFTERGLOW GARAGE',bpm:104,bars:32,seed:0xcfe1,root:45,scale:[0,2,3,5,7,9,10],chords:[[0,3,7,10],[5,9,12,14],[-2,2,5,9],[3,7,10,14]],motif:[4,7,6,4,2,3,1,2,4,8,7,5,6,3,2,1],drum:'garage'},
  {id:'sprint',title:'CHROME CURRENT',bpm:144,bars:48,seed:0x9374,root:43,scale:[0,2,3,5,7,8,10],chords:[[0,3,7,12],[-4,-1,3,7],[3,7,10,12],[-2,2,5,10]],motif:[0,4,6,8,7,5,4,1,2,4,5,9,8,6,4,3],drum:'sprint'},
  {id:'combat',title:'REDLINE PRESSURE',bpm:144,bars:48,seed:0x2ace,root:42,scale:[0,1,3,5,7,8,10],chords:[[0,3,7,10],[1,5,8,12],[-2,1,5,8],[3,5,10,12]],motif:[0,1,4,3,7,6,4,2,1,8,7,4,6,5,3,1],drum:'combat'},
  {id:'final',title:'LAST LIGHT',bpm:144,bars:32,seed:0x786b,root:43,scale:[0,2,3,5,7,8,10],chords:[[0,3,7,14],[3,7,10,15],[-4,0,3,12],[-2,2,5,9]],motif:[7,4,8,6,5,9,7,4,6,10,9,7,8,5,4,2],drum:'final'},
];
await mkdir(OUT,{recursive:true});
if(!process.argv.includes('--force'))try{const old=JSON.parse(await readFile(OUT+'manifest.json','utf8'));if(old.key===key&&old.tracks.length===scores.length+mapScores.length&&await Promise.all(old.tracks.map(async t=>(await stat(OUT+t.file)).size===t.bytes)).then(a=>a.every(Boolean))){console.log('Original fifteen-track score is up to date.');process.exit(0)}}catch{}
const TAU=2*Math.PI;
function seedRandom(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const hz=m=>440*2**((m-69)/12),clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const envelope=(t,d,attack,release)=>Math.min(1,t/attack)*Math.min(1,Math.max(0,(d-t)/release));
function render(s){
  const beat=60/s.bpm,seconds=s.bars*4*beat,n=Math.round(seconds*RATE),L=new Float32Array(n),R=new Float32Array(n),rnd=seedRandom(s.seed);
  const noise=Float32Array.from({length:RATE*2},()=>rnd()*2-1);
  function put(time,duration,volume,pan,sample,echo=0){
    const start=Math.round(time*RATE),size=Math.round(duration*RATE),l=volume*Math.cos((pan+1)*Math.PI/4),r=volume*Math.sin((pan+1)*Math.PI/4),delay=Math.round(beat*.75*RATE),delay2=Math.round(beat*1.25*RATE);
    for(let i=0;i<size;i++){
      const v=sample(i/RATE,i),j=((start+i)%n+n)%n;L[j]+=l*v;R[j]+=r*v;
      if(echo){R[(j+delay)%n]+=l*v*echo;L[(j+delay2)%n]+=r*v*echo*.63;}
    }
  }
  function note(t,d,m,v,pan,type,echo=0){
    const f=hz(m),p=TAU*f;
    if(type==='bass')put(t,d,v,pan,(x)=>{
      const a=envelope(x,d,.009,.055),k=Math.exp(-x*8),z=p*x;return a*(Math.sin(z)*.72+Math.sin(2*z)*(.11+.10*k)+Math.sin(3*z)*.07*k+Math.sin(z*.5)*.19);});
    if(type==='pluck')put(t,d,v,pan,x=>{
      const a=envelope(x,d,.005,Math.min(.08,d*.4))*Math.exp(-x*3.3);return a*(Math.sin(p*x+1.25*Math.sin(p*1.995*x)*Math.exp(-x*8))*.72+Math.sin(p*x*2.003)*.19);},echo);
    if(type==='pad')put(t,d,v,pan,x=>{
      const a=envelope(x,d,.15,.28),z=p*x,slow=.85+.15*Math.sin(TAU*1.6*x);return a*slow*(Math.sin(z)*.48+Math.sin(z*1.003)*.20+Math.sin(z*.997)*.19+Math.sin(2*z)*.10);},echo);
    if(type==='lead')put(t,d,v,pan,x=>{
      const a=envelope(x,d,.014,.10),z=p*x+.25*Math.sin(TAU*5.2*x);return a*(Math.sin(z+Math.sin(z*2.001)*.62)*.75+Math.sin(z*.998)*.21+Math.sin(z*3)*.08);},echo);
    if(type==='stab')put(t,d,v,pan,x=>{
      const a=envelope(x,d,.008,.06)*Math.exp(-x*5),z=p*x;return a*(Math.sin(z)*.58+Math.sin(z*1.5)*.16+Math.sin(z*2.01)*.12+Math.sin(z*3)*.06);},echo);
  }
  function kick(t,amp=1){put(t,.33,.51*amp,0,x=>Math.sin(TAU*(46*x+66*(1-Math.exp(-x*36))/36))*Math.exp(-x*15)*Math.min(1,x*600));}
  function snare(t,amp=1){let off=Math.floor(rnd()*RATE);put(t,.24,.26*amp,.05,(x,i)=>{const z=noise[(off+i)%noise.length],prev=noise[(off+i-1+noise.length)%noise.length];return ((z-prev*.75)*.48+Math.sin(TAU*(170*x+26*(1-Math.exp(-x*35))/35))*.38*Math.exp(-x*29))*Math.exp(-x*20)*Math.min(1,x*350);});}
  function hat(t,amp,open=false,pan=.27){let off=Math.floor(rnd()*RATE);const d=open?.25:.075;put(t,d,.11*amp,pan,(x,i)=>{
    const z=noise[(off+i)%noise.length],prev=noise[(off+i-1+noise.length)%noise.length];return (z-prev)*.53*Math.exp(-x*(open?18:61))*Math.min(1,x*850);});}
  function tom(t,pitch,amp){put(t,.24,.22*amp,-.29,x=>Math.sin(TAU*(pitch*x+70*(1-Math.exp(-x*28))/28))*Math.exp(-x*18)*Math.min(1,x*300));}
  const melodyTone=(degree,octave)=>s.root+s.scale[(degree%7+7)%7]+Math.floor(degree/7)*12+octave;
  for(let bar=0;bar<s.bars;bar++){
    const at=bar*4*beat,phrase=Math.floor(bar/8),phase=bar%8,section=phrase%4,turn=phase===7,garage=s.drum==='garage',combat=s.drum==='combat',final=s.drum==='final';
    const chord=s.chords[(Math.floor(bar/2)+(section===2?1:0))%4],root=s.root+chord[0];
    const sparse=section===2&&phase<4, energy=sparse?.68:section===0?.83:1;
    // Bass and drum groove: each scene has a unique fingerprint and phrase breaks.
    const kicks=garage?[0,1.5,2.75]:combat?[0,.75,1.5,2,3.25]:[0,1,2,3];
    for(const b of kicks)if(!(turn&&b>=3))kick(at+b*beat,energy*(b===0?1:.83));
    for(const b of [1,3])if(!sparse||b===3)snare(at+b*beat,energy*(garage?.73:1));
    for(let k=0;k<8;k++){
      const b=k*.5+(garage&&k%2?.045:0),open=k===5||((final||!garage)&&k===7&&!turn);
      hat(at+b*beat,energy*(k%2?.8:.46),open,k%4<2?.29:-.29);
    }
    if(!garage&&!sparse)for(const b of [1.75,3.5])hat(at+b*beat,energy*.44,false,-.48);
    if(turn){for(let j=0;j<3;j++)tom(at+(3.15+j*.23)*beat,165-j*33,.85);if(phrase===Math.floor(s.bars/8)-1)hat(at+3.5*beat,.7,true,-.3);}
    const bassPattern=garage?[0,1.5,2.25,3.25]:combat?[0,.5,.75,1.5,2,2.5,3.25]:final?[0,.5,1,1.5,2,2.5,3,3.5]:[0,.75,1.5,2,2.75,3.5];
    bassPattern.forEach((b,i)=>{if(turn&&b>3.1)return;const pitch=root+(i===3?7:i===bassPattern.length-1&&phase%2===1?12:0);note(at+b*beat,beat*(garage?.54:combat?.30:.38),pitch,.24*energy,0,'bass');});
    // Long stereo harmonic bed; passage changes preserve tonal direction.
    const voicing=chord.map((x,i)=>s.root+12+x+(i===0?12:0));
    voicing.forEach((m,i)=>note(at-.03,4*beat+.18,m,(garage?.065:.047)*(sparse?1.15:energy),[-.60,-.22,.22,.60][i],'pad',.045));
    if(garage||combat||section===1||section===3){
      const stabs=garage?[.75,2.5]:combat?[.5,1.5,2.75]:[1.5,3.5];
      for(const b of stabs)voicing.slice(1).forEach((m,i)=>note(at+b*beat,beat*.24,m+12,.038*energy,[-.42,.03,.42][i],'stab',.12));
    }
    // Arpeggiation develops over eight bars, with alternating answers and rests.
    if(!garage||section!==2||phase>=4){
      let arp=garage?[0,2,1,3]:[0,2,1,3,1,2,3,0];
      if(phase>=4)arp=[...arp].reverse();
      if(combat)arp=arp.map((v,i)=>i%3===0?0:v);
      arp.forEach((i,k)=>{if(sparse&&k%2)return;const b=k*4/arp.length+(garage&&k%2?.04:0),pitch=voicing[i]+(k%4===3?12:0);note(at+b*beat,beat*(garage?.37:.26),pitch,.061*energy,Math.sin(k*1.8)*.44,'pluck',garage?.22:.18);});
    }
    // Original scene-specific lead theme, varied with phrasing and section energy.
    if((!sparse&&phase>=2)||(garage&&phase>=4)){
      const span=garage?2:4;
      for(let i=0;i<span;i++){
        if((turn&&i>=span-1)||(phase%4===1&&i===0))continue;
        const k=(phase*span+i+phrase*3)%s.motif.length, d=s.motif[k]+(section===3&&i>=span-2?2:0), b=i*4/span+(i%2?.11:0),dur=beat*(garage?1.22:i===span-1?.74:.58);
        note(at+b*beat,dur,melodyTone(d,garage?24:24),.084*(sparse?.52:1),garage?.10:-.12,'lead',garage?.19:.24);
        if(final&&phase>=4&&i%2===0)note(at+b*beat,dur*.86,melodyTone(d+2,24),.036,.31,'lead',.15);
      }
    }
  }
  // Smooth saturation and conservative normalization before compression. All tails
  // wrapped throughout the render, so the end is naturally continuous with the start.
  let peak=0,ss=0;for(let i=0;i<n;i++){
    L[i]=Math.tanh(L[i]*1.22);R[i]=Math.tanh(R[i]*1.22);peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));ss+=L[i]*L[i]+R[i]*R[i];
  }
  const rms=Math.sqrt(ss/(2*n)),gain=Math.min(.72/peak,.17/rms),pre=Math.round(PREROLL*RATE),full=n+pre*2,encoder=new Mp3Encoder(2,RATE,BITRATE),parts=[];
  for(let i=0;i<full;i+=FRAME){
    const len=Math.min(FRAME,full-i),l=new Int16Array(len),r=new Int16Array(len);
    for(let j=0;j<len;j++){const p=(i+j-pre+n)%n;l[j]=Math.round(clip(L[p]*gain,-1,1)*32767);r[j]=Math.round(clip(R[p]*gain,-1,1)*32767);}
    const a=encoder.encodeBuffer(l,r);if(a.length)parts.push(Buffer.from(a));
  }
  const tail=encoder.flush();if(tail.length)parts.push(Buffer.from(tail));const mp3=Buffer.concat(parts);
  const seam=Math.max(Math.abs(L[n-1]-L[0]),Math.abs(R[n-1]-R[0]))*gain;
  // LAME raw stream introduces 1105 priming samples. The preroll lets the
  // decoder and runtime splice a sample-aligned seamless loop.
  const loopStart=(pre+1105)/RATE, file=s.id+'.mp3';
  return {mp3,metadata:{id:s.id,title:s.title,file,bpm:s.bpm,bars:s.bars,seconds:n/RATE,loopStart,bytes:mp3.length,sha256:createHash('sha256').update(mp3).digest('hex'),pcmPeak:peak*gain,pcmRms:rms*gain,seam}};
}
const tracks=[];
for(const s of [...scores,...mapScores]){const {mp3,metadata}=s.id.startsWith('map-')?renderMapScore(s):render(s);await writeFile(OUT+metadata.file,mp3);tracks.push(metadata);console.log(`${s.title}: ${metadata.seconds.toFixed(2)}s, ${(metadata.bytes/1000).toFixed(0)}kB, PCM peak ${metadata.pcmPeak.toFixed(3)}, RMS ${metadata.pcmRms.toFixed(3)}`)}
await writeFile(OUT+'manifest.json',JSON.stringify({key,rate:RATE,bitrate:BITRATE,tracks},null,2)+'\n');
