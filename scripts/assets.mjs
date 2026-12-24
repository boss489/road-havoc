import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('public/assets/cars',{recursive:true});
const input='public/assets/source/vehicles.png', meta=await sharp(input).metadata();
const ids=['viper','bulldog','phantom','drift','rhino','volt','raptor','nightfall'],w=Math.floor(meta.width/4),h=Math.floor(meta.height/2),frames={},composite=[];
for(let i=0;i<8;i++){
  const cell=await sharp(input).extract({left:i%4*w,top:Math.floor(i/4)*h,width:w,height:h}).png().toBuffer();
  const buffer=await sharp(cell).trim({threshold:20}).resize(256,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
  await writeFile(`public/assets/cars/${ids[i]}.png`,buffer);composite.push({input:buffer,left:i*256,top:0});
  frames[ids[i]]={frame:{x:i*256,y:0,w:256,h:512},rotated:false,trimmed:false,spriteSourceSize:{x:0,y:0,w:256,h:512},sourceSize:{w:256,h:512}};
}
await sharp({create:{width:2048,height:512,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(composite).png().toFile('public/assets/cars.png');
await writeFile('public/assets/cars.json',JSON.stringify({frames,meta:{image:'cars.png',size:{w:2048,h:512},scale:'1'}}));
await sharp('public/assets/source/garage.png').webp({quality:88}).toFile('public/assets/garage.webp');
for(const size of [192,512])await sharp('public/icon.svg').resize(size).png().toFile(`public/icon-${size}.png`);
console.log('Eight car sprites + atlas + garage + PWA icons exported',meta.width,meta.height);
const environment='public/assets/source/environment-clean.png',e=await sharp(environment).metadata(),ew=Math.floor(e.width/4),eh=Math.floor(e.height/2),props=[];
for(let i=0;i<8;i++){const cell=await sharp(environment).extract({left:i%4*ew,top:Math.floor(i/4)*eh,width:ew,height:eh}).png().toBuffer();const prop=await sharp(cell).trim({threshold:20}).resize(256,256,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();props.push({input:prop,left:i*256,top:0});}
await sharp({create:{width:2048,height:256,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(props).png().toFile('public/assets/environment.png');
const details='public/assets/source/environment-details.png',d=await sharp(details).metadata(),dw=Math.floor(d.width/4),dh=Math.floor(d.height/2),landmarks=[];
for(let i=0;i<8;i++){
  const cell=await sharp(details).extract({left:i%4*dw,top:Math.floor(i/4)*dh,width:dw,height:dh}).png().toBuffer();
  const sprite=await sharp(cell).trim({threshold:20}).resize(496,496,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).extend({top:8,bottom:8,left:8,right:8,background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
  landmarks.push({input:sprite,left:i*512,top:0});
}
await sharp({create:{width:4096,height:512,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(landmarks).webp({lossless:true,effort:6}).toFile('public/assets/environment-details.webp');
console.log('Eight coastal 2D landmarks exported');
