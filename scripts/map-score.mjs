/* Eleven wholly original location themes for ROAD HAVOC. No samples or
 * borrowed melodies. Common 144 BPM grid lets the combat/final tracks
 * take over smoothly. Each map has its own harmony, motif, percussion,
 * bass articulation, lead/arp instruments and sectional arrangement. */
import { createHash } from 'node:crypto';
import { Mp3Encoder } from '@breezystack/lamejs';

const RATE=32000, BITRATE=96, PREROLL=.32, FRAME=1152;
const MAJ=[0,2,4,5,7,9,11], MIN=[0,2,3,5,7,8,10], DOR=[0,2,3,5,7,9,10], PHR=[0,1,3,5,7,8,10], LYD=[0,2,4,6,7,9,11], HMIN=[0,2,3,5,7,8,11];
// Chords use semitones relative to the tonic; motif values use scale degrees.
// Rhythm cells are in quarter-note beats. Each eight-bar phrase develops and
// answers the motif; the closing bar has a composed fill into the loop.
const raw=[
 {region:'SUNSET BAY',title:'COASTLINE GLOW',palette:'sunlit disco / electric piano / handclaps',seed:24101,root:45,scale:DOR,chords:[[0,3,7,9],[5,9,12,14],[-2,2,5,9],[3,7,10,14]],motif:[4,6,7,5,4,2,3,0,2,5,6,8,7,4,5,2],lead:'keys',arp:'glass',bass:'round',pad:'warm',kick:[0,1,2,3],snare:[1,3],bassRhythm:[0,.75,1.5,2.25,3,3.5],melodyRhythm:[0,.75,1.75,2.5,3.25],extra:'clap',swing:.05,bars:32},
 {region:'NEON DISTRICT',title:'VIOLET OVERPASS',palette:'night synthwave / detuned analog / gated clap',seed:29357,root:42,scale:MIN,chords:[[0,3,7,12],[3,7,10,15],[-4,0,3,7],[-2,2,5,9]],motif:[0,2,4,7,6,3,5,4,8,6,5,3,2,4,1,0],lead:'analog',arp:'pulse',bass:'saw',pad:'haze',kick:[0,.75,2,2.75,3.5],snare:[1,3],bassRhythm:[0,.5,1.25,1.75,2.5,3.25,3.75],melodyRhythm:[0,.5,1.25,2,3],extra:'clap',swing:0,bars:32},
 {region:'DUST RUN',title:'OASIS RUNNER',palette:'dry plucked strings / frame drums / modal groove',seed:46523,root:43,scale:PHR,chords:[[0,3,7,12],[1,5,8,13],[-2,1,5,10],[3,7,10,15]],motif:[0,1,4,3,5,6,4,1,3,4,6,7,5,4,3,1],lead:'reed',arp:'string',bass:'round',pad:'warm',kick:[0,1.5,2.75],snare:[1,3],bassRhythm:[0,.75,1.5,2,2.75,3.25],melodyRhythm:[0,.5,1,1.75,2.75,3.25],extra:'hand',swing:.045,bars:32},
 {region:'IRON HARBOR',title:'STEEL & TIDE',palette:'industrial techno / metallic percussion / clipped bass',seed:57487,root:40,scale:MIN,chords:[[0,3,7,10],[-2,2,5,10],[1,3,7,10],[-5,-2,2,7]],motif:[0,0,4,2,1,4,5,3,2,6,5,4,3,1,4,0],lead:'metal',arp:'pulse',bass:'grind',pad:'haze',kick:[0,1,2,2.5,3],snare:[1,3],bassRhythm:[0,.5,.75,1.5,2,2.75,3.5],melodyRhythm:[0,1.25,2,2.75,3.5],extra:'anvil',swing:0,bars:24},
 {region:'CLIFF EDGE',title:'RIDGE ASCENT',palette:'open fifths / airy reed / mountain acoustic pluck',seed:12283,root:45,scale:LYD,chords:[[0,4,7,11],[2,6,9,14],[-3,0,4,9],[-5,-1,2,7]],motif:[0,2,4,7,6,8,7,5,9,7,4,5,3,2,1,4],lead:'air',arp:'string',bass:'round',pad:'wide',kick:[0,1.5,2,3.25],snare:[1,3],bassRhythm:[0,1,1.75,2.5,3.25],melodyRhythm:[0,1,1.75,2.5,3.25],extra:'hand',swing:.025,bars:32},
 {region:'FROSTLINE',title:'BLUE AURORA',palette:'ice bells / chimes / luminous ambient pulse',seed:35677,root:47,scale:DOR,chords:[[0,3,7,14],[2,5,9,12],[5,9,12,16],[-2,2,5,9]],motif:[7,5,4,8,6,5,2,4,9,7,6,8,5,2,3,1],lead:'glass',arp:'glass',bass:'sub',pad:'wide',kick:[0,1,2,3],snare:[1,3],bassRhythm:[0,.75,1.5,2.25,3.5],melodyRhythm:[0,.75,1.25,2.5,3.25],extra:'ice',swing:0,bars:24},
 {region:'RAIN CITY',title:'MIRROR PAVEMENT',palette:'broken-beat garage / jazz keys / raindrop ticks',seed:41963,root:44,scale:DOR,chords:[[0,3,7,10],[5,9,12,15],[2,5,9,12],[-2,2,5,9]],motif:[2,4,6,5,3,5,7,4,8,7,5,6,4,2,3,0],lead:'keys',arp:'drop',bass:'round',pad:'warm',kick:[0,.75,2.5,3.25],snare:[1.5,3],bassRhythm:[0,.75,1.25,2,2.75,3.5],melodyRhythm:[.25,.75,1.5,2.25,3.5],extra:'rain',swing:.07,bars:32},
 {region:'EMBER PASS',title:'CINDER ENGINE',palette:'dark breakbeat / overdriven bass / low toms',seed:59863,root:41,scale:HMIN,chords:[[0,3,7,11],[-4,0,3,8],[3,7,11,15],[-5,-1,2,7]],motif:[0,2,5,4,6,7,3,1,2,6,5,4,8,6,3,0],lead:'grit',arp:'metal',bass:'grind',pad:'dark',kick:[0,.75,1.5,2,3.25],snare:[1,3],bassRhythm:[0,.5,1.25,1.75,2.5,3.25],melodyRhythm:[0,.75,1.5,2.5,3.25],extra:'tom',swing:0,bars:32},
 {region:'VELOCITY',title:'ION HORIZON',palette:'FM trance / glassy arpeggios / rapid electro pulse',seed:10253,root:46,scale:LYD,chords:[[0,4,7,14],[-3,0,4,11],[2,6,9,14],[-5,-1,2,9]],motif:[0,4,6,8,7,9,11,8,5,7,10,9,6,4,5,2],lead:'fm',arp:'pulse',bass:'saw',pad:'wide',kick:[0,1,2,3],snare:[1,3],bassRhythm:[0,.5,1,1.5,2,2.5,3,3.5],melodyRhythm:[0,.5,1,2,2.5,3.25],extra:'zap',swing:0,bars:32},
 {region:'CHAMPION CIRCUIT',title:'CROWN VELOCITY',palette:'anthemic synth brass / climbing strings / arena drums',seed:68767,root:43,scale:MAJ,chords:[[0,4,7,12],[5,9,12,16],[-3,0,4,9],[-5,-1,2,7]],motif:[0,4,7,9,8,7,5,4,6,8,10,11,9,7,5,2],lead:'brass',arp:'string',bass:'saw',pad:'wide',kick:[0,1,2,3],snare:[1,3],bassRhythm:[0,.75,1.5,2,2.75,3.5],melodyRhythm:[0,.75,1.5,2,3],extra:'clap',swing:0,bars:32},
 {region:'MAGMA RIFT',title:'FAULTLINE FURNACE',palette:'seismic industrial / acid bass / thunder percussion',seed:72973,root:41,scale:PHR,chords:[[0,3,7,10],[1,5,8,13],[-2,1,5,10],[-5,-2,1,7]],motif:[0,1,5,4,7,6,3,1,0,8,7,5,6,4,2,1],lead:'grit',arp:'metal',bass:'acid',pad:'dark',kick:[0,.75,1.5,2.25,3.25],snare:[1,3],bassRhythm:[0,.5,1.5,2,2.5,3.5],melodyRhythm:[0,.5,1.25,1.75,2.5,3.5],extra:'anvil',swing:0,bars:32},
];
export const mapScores=raw.map((s,i)=>({...s,id:`map-${i}`,regionIndex:i,bpm:144}));
const TAU=2*Math.PI;
const hz=m=>440*2**((m-69)/12);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const env=(t,d,a,r)=>Math.min(1,t/a)*Math.min(1,Math.max(0,(d-t)/r));
function random(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}

export function renderMapScore(s){
  const beat=60/s.bpm,n=Math.round(s.bars*4*beat*RATE),L=new Float32Array(n),R=new Float32Array(n),rnd=random(s.seed),noise=Float32Array.from({length:RATE*2},()=>rnd()*2-1);
  function put(time,duration,volume,pan,wave,echo=0){
    const start=Math.round(time*RATE),count=Math.round(duration*RATE),gL=volume*Math.cos((pan+1)*Math.PI/4),gR=volume*Math.sin((pan+1)*Math.PI/4),dt1=Math.round(.75*beat*RATE),dt2=Math.round(1.25*beat*RATE);
    let j=(start%n+n)%n;for(let i=0;i<count;i++){
      const v=wave(i/RATE,i);L[j]+=v*gL;R[j]+=v*gR;
      if(echo){R[(j+dt1)%n]+=v*gL*echo;L[(j+dt2)%n]+=v*gR*echo*.64;}
      if(++j===n)j=0;
    }
  }
  function tone(t,d,m,v,pan,voice,echo=0){
    const p=TAU*hz(m);
    const make={
      round:x=>{const z=p*x,k=Math.exp(-x*8);return env(x,d,.009,.065)*(Math.sin(z)*.76+Math.sin(z*.5)*.21+Math.sin(2*z)*(.15+.08*k));},
      sub:x=>{const z=p*x;return env(x,d,.016,.09)*(Math.sin(z)*.85+Math.sin(2*z)*.12+Math.sin(z*.5)*.2);},
      saw:x=>{const z=p*x,k=Math.exp(-x*10);return env(x,d,.008,.055)*(Math.sin(z)*.64+Math.sin(2*z)*.19+Math.sin(3*z)*.12*k+Math.sin(4*z)*.10*k+Math.sin(z*.5)*.18);},
      grind:x=>{const z=p*x,k=Math.exp(-x*6);return env(x,d,.007,.06)*Math.tanh((Math.sin(z)*.65+Math.sin(3*z)*.24+Math.sin(z*.5)*.22+Math.sin(z*1.003)*.20*k)*1.6);},
      acid:x=>{const z=p*x,k=Math.exp(-x*11);return env(x,d,.005,.055)*(Math.sin(z+1.6*k*Math.sin(2*z))*.64+Math.sin(z*.5)*.2+Math.sin(3*z)*.15*k);},
      keys:x=>{const z=p*x;return env(x,d,.009,.12)*Math.exp(-x*2.4)*(Math.sin(z+.85*Math.sin(z*2.01)*Math.exp(-x*6))*.72+Math.sin(z*1.002)*.17+Math.sin(3*z)*.06);},
      glass:x=>{const z=p*x;return env(x,d,.006,.16)*Math.exp(-x*2.8)*(Math.sin(z)*.65+Math.sin(z*2.003)*.22*Math.exp(-x*7)+Math.sin(z*3.01)*.11*Math.exp(-x*13));},
      string:x=>{const z=p*x,a=Math.exp(-x*4);return env(x,d,.004,.10)*a*(Math.sin(z)*.58+Math.sin(2*z)*.22+Math.sin(3*z)*.13*a+Math.sin(4*z)*.07*a);},
      reed:x=>{const z=p*x+.18*Math.sin(TAU*5.1*x);return env(x,d,.024,.11)*(Math.sin(z)*.65+Math.sin(3*z)*.20+Math.sin(5*z)*.06)*(.93+.07*Math.sin(TAU*3.4*x));},
      air:x=>{const z=p*x+.22*Math.sin(TAU*5*x);return env(x,d,.045,.13)*(Math.sin(z)*.82+Math.sin(2*z)*.11+Math.sin(z*1.001)*.10);},
      analog:x=>{const z=p*x+.15*Math.sin(TAU*4.6*x);return env(x,d,.015,.10)*(Math.sin(z)*.44+Math.sin(z*1.006)*.24+Math.sin(z*.995)*.24+Math.sin(2*z)*.12+Math.sin(3*z)*.06);},
      pulse:x=>{const z=p*x;return env(x,d,.006,.08)*Math.exp(-x*4)*(Math.sin(z)*.63+Math.sin(3*z)*.21+Math.sin(5*z)*.06);},
      metal:x=>{const z=p*x;return env(x,d,.004,.08)*Math.exp(-x*4.3)*(Math.sin(z+1.7*Math.sin(z*1.498)*Math.exp(-x*9))*.70+Math.sin(2*z)*.12);},
      drop:x=>{const z=p*x+Math.exp(-x*22)*.45;return env(x,d,.003,.12)*Math.exp(-x*6)*(Math.sin(z)*.70+Math.sin(2*z)*.15);},
      grit:x=>{const z=p*x+.18*Math.sin(TAU*6*x);return env(x,d,.012,.11)*Math.tanh((Math.sin(z)*.70+Math.sin(2*z)*.28+Math.sin(3*z)*.17+Math.sin(z*1.003)*.16)*1.4);},
      fm:x=>{const z=p*x;return env(x,d,.007,.12)*(Math.sin(z+1.85*Math.sin(2.001*z)*Math.exp(-x*6))*.73+Math.sin(z*.998)*.18);},
      brass:x=>{const z=p*x+.16*Math.sin(TAU*5*x),k=Math.min(1,x*7);return env(x,d,.028,.12)*(Math.sin(z)*.59+Math.sin(2*z)*.20*k+Math.sin(3*z)*.14*k+Math.sin(z*1.004)*.15);},
      warm:x=>{const z=p*x;return env(x,d,.20,.30)*(Math.sin(z)*.55+Math.sin(2*z)*.11+Math.sin(z*.998)*.23+Math.sin(z*1.002)*.18);},
      haze:x=>{const z=p*x;return env(x,d,.14,.28)*(Math.sin(z)*.43+Math.sin(z*.994)*.25+Math.sin(z*1.006)*.22+Math.sin(2*z)*.13);},
      wide:x=>{const z=p*x;return env(x,d,.24,.34)*(Math.sin(z)*.48+Math.sin(z*.997)*.25+Math.sin(z*1.003)*.23+Math.sin(2*z)*.12)*(.88+.12*Math.sin(TAU*.9*x));},
      dark:x=>{const z=p*x;return env(x,d,.17,.30)*(Math.sin(z)*.45+Math.sin(z*.997)*.22+Math.sin(2*z)*.14+Math.sin(z*.5)*.16);},
    }[voice];
    if(!make)throw Error(`Unknown map instrument ${voice}`);put(t,d,v,pan,make,echo);
  }
  function hit(t,kind,accent=1,pan=0){
    const off=Math.floor(rnd()*RATE),z=(i)=>noise[(off+i)%noise.length],hp=(i)=>z(i)-.77*noise[(off+i-1+noise.length)%noise.length];
    if(kind==='kick'){const base=s.extra==='anvil'||s.extra==='tom'?42:49;put(t,.32,.49*accent,0,x=>Math.sin(TAU*(base*x+73*(1-Math.exp(-x*38))/38))*Math.exp(-x*15)*Math.min(1,x*700));return;}
    if(kind==='snare'){put(t,.20,.255*accent,pan,(x,i)=>(hp(i)*.43+Math.sin(TAU*177*x)*.34*Math.exp(-x*26))*Math.exp(-x*20)*Math.min(1,x*450));return;}
    if(kind==='hat'||kind==='hatOpen'){const open=kind==='hatOpen';put(t,open?.22:.06,.11*accent,pan,(x,i)=>hp(i)*.57*Math.exp(-x*(open?21:70))*Math.min(1,x*800));return;}
    if(kind==='clap'){for(let k=0;k<3;k++)put(t+k*.013,.09,.095*accent,pan,(x,i)=>hp(i)*.55*Math.exp(-x*31)*Math.min(1,x*500));return;}
    if(kind==='hand'||kind==='tom'){const base=kind==='hand'?210:105;put(t,.23,.19*accent,pan,(x,i)=>(Math.sin(TAU*(base*x+58*(1-Math.exp(-x*25))/25))*.72+hp(i)*.20*Math.exp(-x*40))*Math.exp(-x*18)*Math.min(1,x*500));return;}
    if(kind==='anvil'){put(t,.22,.13*accent,pan,(x,i)=>(Math.sin(TAU*487*x)*.36+Math.sin(TAU*738*x)*.20+Math.sin(TAU*1213*x)*.16+hp(i)*.2)*Math.exp(-x*19)*Math.min(1,x*700),.12);return;}
    if(kind==='ice'||kind==='rain'||kind==='zap'){const base=kind==='ice'?1450:kind==='rain'?840:1100;put(t,.18,.10*accent,pan,x=>Math.sin(TAU*(base*x+240*(1-Math.exp(-x*40))/40))*Math.exp(-x*23)*Math.min(1,x*900),kind==='ice'?.22:.14);}
  }
  const degree=(m,oct)=>s.root+s.scale[(m%7+7)%7]+Math.floor(m/7)*12+oct;
  const swing=b=>b+(Math.round(b*2)%2&&Math.abs(b*2-Math.round(b*2))<.001?s.swing:0);
  const endPhrase=s.bars/8;
  for(let bar=0;bar<s.bars;bar++){
    const at=bar*4*beat,phrase=Math.floor(bar/8),phase=bar%8,breakdown=phrase===2&&phase<4,ending=phase===7,energy=breakdown?.70:phrase===0?.83:1;
    const chord=s.chords[(Math.floor(bar/2)+(phrase===2?1:0))%s.chords.length];
    // Driving rhythm, preserving the same tempo but a different syncopation per location.
    for(const b of s.kick)if(!(ending&&b>=3.2))hit(at+swing(b)*beat,'kick',energy*(b===0?1:.85));
    for(const b of s.snare){hit(at+swing(b)*beat,'snare',energy);if(s.extra==='clap')hit(at+swing(b)*beat+.009,'clap',.78*energy,.13);}
    for(let i=0;i<8;i++)if(!breakdown||i%2===0){const open=i===5||i===7&&!ending;hit(at+swing(i*.5)*beat,open?'hatOpen':'hat',energy*(i%2?.86:.51),i%4<2?.37:-.37);}
    for(let i=0;i<3;i++){const b=[.5,2.25,3.5][i];if(!breakdown||i===0)hit(at+swing(b)*beat,s.extra,energy*(i===1?.80:.56),i%2?.34:-.32);}
    if(ending)for(let i=0;i<4;i++)hit(at+(3+i*.24)*beat,i===3?'hatOpen':s.extra,.6+i*.07,i%2?.40:-.35);
    // Bass motif is harmonically tied to the score, not a single generic race riff.
    s.bassRhythm.forEach((b,i)=>{if(ending&&b>3.25)return;const interval=i===2&&bar%2===1?chord[2]-chord[0]:i===s.bassRhythm.length-1&&phase%2===1?12:0;const dur=Math.min(beat*.48,beat*((s.bassRhythm[i+1]??4)-b)*.87);tone(at+swing(b)*beat,Math.max(.08,dur),s.root+chord[0]+interval,.23*energy,0,s.bass);});
    // Wide harmonic bed (four independent voice positions, overlap/tails wrap).
    const voicing=chord.map((x,i)=>s.root+12+x+(i===0?12:0));
    voicing.forEach((m,i)=>tone(at-.045,4*beat+.19,m,.045*(breakdown?1.23:energy),[-.68,-.24,.24,.68][i],s.pad,.05));
    // Map signature arpeggio / counterline. Section A introduces it, B answers,
    // C exposes the lead against a sparse bed, D layers both on the climax.
    const cells=s.regionIndex===8?[0,2,1,3,2,1,3,0,2,0,1,3,2,1,0,3]:s.regionIndex===3?[0,0,2,1,0,3,1,2]:[0,2,1,3,1,2,3,0];
    const order=(phase>=4?[...cells].reverse():cells),arplen=order.length;
    order.forEach((idx,i)=>{if(breakdown&&i%2!==0||ending&&i>=arplen-1)return;const b=i*4/arplen, pitch=voicing[idx]+(i%4===3?12:0);tone(at+swing(b)*beat,beat*(arplen===16?.20:.29),pitch,.058*energy,Math.sin(i*1.7)*.48,s.arp,s.extra==='rain'||s.extra==='ice'?.25:.16);});
    if(phrase>0||phase>=2){
      const starts=s.melodyRhythm;
      starts.forEach((b,i)=>{if(ending&&b>=3.25||breakdown&&i%2===1)return;
        const k=(phase*starts.length+i+phrase*2)%s.motif.length,answer=phase>=4&&i===starts.length-1?2:0,oct=s.lead==='grit'||s.lead==='metal'?12:24;
        const dur=Math.min(beat*1.03,(starts[i+1]??4)-b===0?beat*.5:Math.max(.09,((starts[i+1]??4)-b)*beat*.92));
        const m=degree(s.motif[k]+answer,oct),amp=.088*(breakdown?.80:1);
        tone(at+swing(b)*beat,dur,m,amp,-.13,s.lead,.20);
        if(phrase===endPhrase-1&&phase>=4&&i%2===0&&(s.regionIndex===9||s.regionIndex===4||s.regionIndex===8))tone(at+swing(b)*beat,dur*.82,degree(s.motif[k]+2+answer,oct),amp*.39,.29,s.lead,.13);
      });
    }
  }
  let peak=0,ss=0;for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]*1.20);R[i]=Math.tanh(R[i]*1.20);peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));ss+=L[i]*L[i]+R[i]*R[i];}
  const rms=Math.sqrt(ss/(2*n)),gain=Math.min(.71/peak,.155/rms),pre=Math.round(PREROLL*RATE),full=n+pre*2,encoder=new Mp3Encoder(2,RATE,BITRATE),parts=[];
  for(let i=0;i<full;i+=FRAME){const len=Math.min(FRAME,full-i),l=new Int16Array(len),r=new Int16Array(len);for(let j=0;j<len;j++){const p=(i+j-pre+n)%n;l[j]=Math.round(clamp(L[p]*gain,-1,1)*32767);r[j]=Math.round(clamp(R[p]*gain,-1,1)*32767);}const a=encoder.encodeBuffer(l,r);if(a.length)parts.push(Buffer.from(a));}
  const tail=encoder.flush();if(tail.length)parts.push(Buffer.from(tail));const mp3=Buffer.concat(parts);
  const seam=Math.max(Math.abs(L[n-1]-L[0]),Math.abs(R[n-1]-R[0]))*gain;
  return {mp3,metadata:{id:s.id,title:s.title,region:s.region,regionIndex:s.regionIndex,palette:s.palette,file:s.id+'.mp3',bpm:s.bpm,bars:s.bars,seconds:n/RATE,loopStart:(pre+1105)/RATE,bytes:mp3.length,sha256:createHash('sha256').update(mp3).digest('hex'),pcmPeak:peak*gain,pcmRms:rms*gain,seam}};
}
