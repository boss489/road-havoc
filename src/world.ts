import Phaser from 'phaser';
import { rng } from './data.ts';
import { track, WORLD, type Point } from './track.ts';
type Ctx = CanvasRenderingContext2D;
interface Prop { x:number;y:number;kind:number;w:number;h:number;rotation:number;seed:number }
function path(c:Ctx,points:Point[],close=false){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));if(close)c.closePath();}
function line(c:Ctx,points:Point[],color:string,width:number,close=false){path(c,points,close);c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function polygon(c:Ctx,points:Point[],color:string){path(c,points,true);c.fillStyle=color;c.fill();}
function asphaltPattern(c:Ctx){const tile=document.createElement('canvas');tile.width=256;tile.height=256;const g=tile.getContext('2d')!;const r=rng(8291);g.fillStyle='#3a4242';g.fillRect(0,0,256,256);for(let i=0;i<11000;i++){const v=Math.floor(45+r()*65);g.fillStyle=`rgba(${v},${v+3},${v+3},${r()*.25})`;const size=r()*2+.5;g.fillRect(r()*256,r()*256,size,size);}for(let i=0;i<3;i++){g.strokeStyle='#1a272740';g.lineWidth=.7;g.beginPath();let x=r()*256,y=r()*256;g.moveTo(x,y);for(let j=0;j<6;j++){x+=r()*22-11;y+=r()*25;g.lineTo(x,y);}g.stroke();}return c.createPattern(tile,'repeat')!;}
export function buildWorld(scene:Phaser.Scene,quality:string){
  const random=rng(721),props:Prop[]=[];
  const source=scene.textures.get('environment').getSourceImage() as HTMLImageElement;
  const prop=(c:Ctx,frame:number,x:number,y:number,w:number,h:number,rotation=0)=>{c.save();c.translate(x,y);c.rotate(rotation);c.shadowColor='#152c3060';c.shadowOffsetX=18;c.shadowOffsetY=24;c.shadowBlur=4;c.drawImage(source,frame*256,0,256,256,-w/2,-h/2,w,h);c.restore();};
  for(let x=1100;x<6100;x+=240)for(let y=500;y<5600;y+=260){const px=x+random()*95-45,py=y+random()*95-45,n=track.nearest(px,py);if(n.distance<n.width/2+140)continue;const kind=px>3800&&py>2400?3:random()<.45?0:1+Math.floor(random()*2);props.push({x:px,y:py,kind,w:150+random()*90,h:150+random()*110,rotation:kind===0?random()*6:random()>.5?.05:Math.PI/2,seed:Math.floor(random()*10000)});}
  for(let s=0;s<track.length;s+=230){const p=track.at(s);if(s/track.length>.82)continue;for(const sign of [-1,1])if(random()>.45)props.push({x:p.x-Math.sin(p.heading)*(p.width/2+100)*sign,y:p.y+Math.cos(p.heading)*(p.width/2+100)*sign,kind:0,w:1,h:1,rotation:random()*6,seed:Math.floor(random()*10000)});}
  const chunkSize=1024,resolution=quality==='low'?.5:quality==='high'?.9:.7,images:Phaser.GameObjects.Image[]=[];
  for(let cy=0;cy<Math.ceil(WORLD.height/chunkSize);cy++)for(let cx=0;cx<Math.ceil(WORLD.width/chunkSize);cx++){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=Math.round(chunkSize*resolution);const c=canvas.getContext('2d')!;c.scale(canvas.width/chunkSize,canvas.height/chunkSize);c.translate(-cx*chunkSize,-cy*chunkSize);
    c.fillStyle='#929482';c.fillRect(cx*chunkSize,cy*chunkSize,chunkSize,chunkSize);
    const noise=rng(cx*401+cy*712+7);for(let j=0;j<1300;j++){c.fillStyle=noise()>.5?'#bdb49a28':'#405f5424';c.fillRect(cx*chunkSize+noise()*chunkSize,cy*chunkSize+noise()*chunkSize,noise()*16+2,noise()*8+2);}
    const shore:Point[]=[{x:-100,y:-100},{x:1100,y:-100}];for(let y=0;y<=6000;y+=100)shore.push({x:1080+Math.sin(y/600)*85,y});shore.push({x:-100,y:6000});polygon(c,shore,'#276d73');
    line(c,shore.slice(1,-1),'#c6b995',45);line(c,shore.slice(1,-1),'#6ca8a1',14);
    for(let y=0;y<6000;y+=32){c.strokeStyle=y%64?'#4c98932a':'#8ac1ae24';c.lineWidth=2;c.beginPath();c.moveTo(0,y);c.bezierCurveTo(350,y-18,800,y+18,990,y-12);c.stroke();}
    for(let y=650;y<5400;y+=1150)prop(c,5,500+(y%300),y,120,270,-.2+y/9000);
    const bridge=track.samples.filter(p=>p.s/track.length>.82&&p.s/track.length<.94);line(c,bridge,'#285e64',650);line(c,bridge,'#143e4655',380);line(c,bridge,'#9b9a86',340);
    c.lineJoin='round';c.lineCap='round';line(c,track.samples,'#233d3d50',340,true);line(c,track.samples,'#bab59f',322,true);line(c,track.samples,'#65716b',308,true);line(c,track.samples,'#252f32',294,true);
    path(c,track.samples,true);c.strokeStyle=asphaltPattern(c);c.lineWidth=286;c.stroke();
    line(c,track.shortcut,'#695a46',145);line(c,track.shortcut,'#b19968',125);c.setLineDash([18,25]);line(c,track.shortcut,'#dbc69477',3);c.setLineDash([]);
    for(let s=0;s<track.length;s+=28){const p=track.at(s),q=track.at(s+22),n={x:-Math.sin(p.heading),y:Math.cos(p.heading)},nq={x:-Math.sin(q.heading),y:Math.cos(q.heading)};
      for(const sign of [-1,1]){
        line(c,[{x:p.x+n.x*134*sign,y:p.y+n.y*134*sign},{x:q.x+nq.x*134*sign,y:q.y+nq.y*134*sign}],Math.floor(s/28)%2===0?'#dc785c':'#ded4bb',12);
        line(c,[{x:p.x+n.x*116*sign,y:p.y+n.y*116*sign},{x:q.x+nq.x*116*sign,y:q.y+nq.y*116*sign}],'#d8d0b17a',2);
      }
      if(Math.floor(s/28)%3===0)line(c,[p,q],'#ddd2ac8c',3);
      if(Math.floor(s/28)%15===0){c.save();c.translate(p.x+n.x*163,p.y+n.y*163);c.rotate(p.heading+Math.PI/2);c.fillStyle='#172f3555';c.fillRect(0,0,12,135);c.fillStyle='#56706c';c.fillRect(-3,-3,6,44);c.fillStyle='#ffe1a5';c.fillRect(-7,-5,14,5);c.restore();}
    }
    for(let s=450;s<track.length;s+=470){const p=track.at(s);c.save();c.translate(p.x,p.y);c.rotate(p.heading+Math.PI/2);c.strokeStyle='#121e2070';c.lineWidth=3;for(const x of [-22,22]){c.beginPath();c.moveTo(x,-75);c.quadraticCurveTo(x+15,0,x+8,65);c.stroke();}c.fillStyle='#293537';c.beginPath();c.ellipse(85,0,11,11,0,0,Math.PI*2);c.fill();c.strokeStyle='#a7a99466';c.lineWidth=2;c.stroke();if(Math.abs(p.curvature)>.002){c.fillStyle='#ffbc67';for(let i=0;i<3;i++){c.beginPath();c.moveTo(-20+i*20,-25);c.lineTo(-10+i*20,-12);c.lineTo(-20+i*20,1);c.lineTo(-13+i*20,1);c.lineTo(i*20,-12);c.lineTo(-13+i*20,-25);c.fill();}}c.restore();}
    for(const p of props){if(p.x<cx*chunkSize-230||p.x>(cx+1)*chunkSize+230||p.y<cy*chunkSize-230||p.y>(cy+1)*chunkSize+230)continue;const frame=p.kind===0?0:p.kind===3?(p.seed%9===0?4:3):p.kind===1?(p.seed%3===0?6:1):(p.x<3500?6:2);prop(c,frame,p.x,p.y,p.kind===0?145:p.w,p.kind===0?145:p.h,p.rotation);}
    for(const distance of [300,650,1000]){const stand=track.at(distance);prop(c,7,stand.x+290,stand.y,210,160,-Math.PI/2);}
    const start=track.at(0);c.save();c.translate(start.x,start.y);c.rotate(start.heading+Math.PI/2);for(let x=-132;x<132;x+=22)for(let y=0;y<2;y++){c.fillStyle=(Math.floor(x/22)+y)%2?'#eeeecc':'#20282b';c.fillRect(x,y*20,22,20);}for(let i=0;i<10;i++){const x=i%2===0?-80:25,y=100+Math.floor(i/2)*115;c.strokeStyle='#d0c9ac88';c.lineWidth=2;c.strokeRect(x,y,55,85);c.fillStyle='#ddd6bb';c.font='18px sans-serif';c.fillText(String(i+1),x+22,y+55);}c.restore();
    for(const fraction of [.32,.37]){const p=track.at(track.length*fraction);c.save();c.translate(p.x,p.y);c.rotate(p.heading+Math.PI/2);c.fillStyle='#1a242bcc';c.fillRect(-145,-100,290,200);for(let y=-85;y<100;y+=38){c.fillStyle='#75d9d2';c.fillRect(-143,y,8,20);c.fillRect(135,y,8,20);c.fillStyle='#aed8c41a';c.fillRect(-135,y,270,3);}c.restore();}
    const banner=track.at(-75);c.save();c.translate(banner.x,banner.y);c.rotate(banner.heading+Math.PI/2);c.fillStyle='#19282f';c.fillRect(-230,-38,65,90);c.fillRect(165,-38,65,90);c.fillStyle='#ed7843';c.fillRect(-226,-34,57,82);c.fillRect(169,-34,57,82);c.fillStyle='#1a262b';c.font='bold 14px sans-serif';c.fillText('ROAD',-218,0);c.fillText('HAVOC',-222,18);c.fillText('START',174,8);c.restore();
    const key=`world-${cx}-${cy}`;scene.textures.addCanvas(key,canvas);images.push(scene.add.image(cx*chunkSize,cy*chunkSize,key).setOrigin(0).setDisplaySize(chunkSize,chunkSize).setDepth(-100));
  }
  return images;
}
export function effectTextures(scene:Phaser.Scene){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const c=canvas.getContext('2d')!,random=rng(461);
  for(let frame=0;frame<4;frame++){c.save();c.translate(frame*64+32,32);if(frame===0){for(let i=0;i<22;i++){const x=random()*34-17,y=random()*34-17,r=8+random()*16,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(220,228,217,.22)');g.addColorStop(1,'rgba(160,180,172,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}}if(frame===1){const g=c.createLinearGradient(0,-28,0,28);g.addColorStop(0,'#fff7c8');g.addColorStop(.25,'#ffb94f');g.addColorStop(.6,'#fa5421');g.addColorStop(1,'#d7360c00');c.fillStyle=g;c.beginPath();c.moveTo(0,-28);c.bezierCurveTo(20,-8,9,11,0,29);c.bezierCurveTo(-12,12,-14,-8,0,-28);c.fill();}if(frame===2){c.fillStyle='#fff9ce';polygon(c,[{x:-2,y:-26},{x:3,y:-10},{x:2,y:27},{x:-2,y:15}],'#fff1ab');}if(frame===3){polygon(c,[{x:-10,y:-6},{x:7,y:-10},{x:14,y:5},{x:0,y:12},{x:-12,y:8}],'#73888c');line(c,[{x:-10,y:-6},{x:7,y:-10},{x:14,y:5}],'#d4c29f',2);}c.restore();}
  const texture=scene.textures.addCanvas('fx',canvas)!;for(let frame=0;frame<4;frame++)texture.add(frame,0,frame*64,0,64,64);
  const tire=document.createElement('canvas');tire.width=8;tire.height=18;const t=tire.getContext('2d')!;t.fillStyle='#18212488';t.fillRect(0,0,8,18);scene.textures.addCanvas('skid',tire);
}
