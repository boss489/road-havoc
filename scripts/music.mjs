import { writeFileSync } from 'node:fs';
const rate=22050,bpm=144,beat=60/bpm,length=beat*64,n=Math.ceil(rate*length),data=new Float32Array(n);
const noise=i=>Math.sin(i*127.1+311.7)*43758.5453%1;
function add(start,duration,fn){const from=Math.floor(start*rate),count=Math.floor(duration*rate);for(let i=0;i<count&&from+i<n;i++)data[from+i]+=fn(i/rate,i);}
for(let b=0;b<64;b++){
  add(b*beat,.28,t=>Math.sin(2*Math.PI*(45*t+9*(1-Math.exp(-t*35))))*Math.exp(-t*18)*.65);
  if(b%4===1||b%4===3)add(b*beat,.18,(t,i)=>(noise(i)*.4+Math.sin(t*180*2*Math.PI)*.18)*Math.exp(-t*25));
  for(let j=0;j<2;j++)add(b*beat+j*beat/2,.065,(t,i)=>noise(i*3.7)*Math.exp(-t*75)*.12);
  const root=[55,65.406,43.654,49][Math.floor(b/16)%4];
  for(let j=0;j<2;j++)add(b*beat+j*beat/2,beat*.44,t=>{const f=root*(j?2:1),phase=t*f%1;return ((phase*2-1)*.12+Math.sin(t*f*2*Math.PI)*.13)*Math.min(1,t*80)*Math.exp(-t*7);});
  const intervals=[0,7,12,15,12,7,3,7],note=root*4*2**(intervals[b%8]/12);
  add(b*beat+beat/4,beat*.7,t=>(Math.sin(t*note*2*Math.PI)+Math.sin(t*note*1.004*2*Math.PI))*.045*Math.min(1,t*60)*Math.exp(-t*8));
  if(b%4===0)for(const semitone of [0,3,7])add(b*beat,beat*3.9,t=>Math.sin(t*root*4*2**(semitone/12)*2*Math.PI)*.022*Math.min(1,t*3)*Math.min(1,(beat*3.9-t)*5));
}
const out=Buffer.alloc(44+n*2);out.write('RIFF');out.writeUInt32LE(36+n*2,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)out.writeInt16LE(Math.round(Math.tanh(data[i]*1.3)*26000),44+i*2);writeFileSync('public/assets/night-drive.wav',out);console.log('Original 144 BPM synthwave loop exported:',length.toFixed(2),'s');
