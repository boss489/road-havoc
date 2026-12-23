import type Phaser from 'phaser';
import { ITEM_ART } from './item-art.ts';
import type { RaceEvent } from './race.ts';

export function drawItemEffect(g:Phaser.GameObjects.Graphics,e:RaceEvent,age:number,x:number,y:number,heading:number){
  if(!e.item)return;
  const item=e.item,color=ITEM_ART[item].color,t=Math.min(1,age/1.1),fade=1-t,turn=Math.PI*2;
  g.save();g.translateCanvas(x,y);g.rotateCanvas(heading);
  const ring=(radius:number,width=3,alpha=fade)=>{g.lineStyle(width,color,alpha);g.strokeCircle(0,0,radius);};
  const spoke=(angle:number,from:number,to:number,width=2)=>{g.lineStyle(width,color,fade);g.lineBetween(Math.cos(angle)*from,Math.sin(angle)*from,Math.cos(angle)*to,Math.sin(angle)*to);};
  if(e.type==='explosion'){
    const radius=(35+t*145)*e.value;ring(radius,6*fade+1);ring(radius*.7,2,fade*.5);for(let i=0;i<12;i++)spoke(i*turn/12,radius*.8,radius+20,2);
  }else if(e.type==='pickup'){
    ring(25+t*80,3,fade*.7);
    for(let i=0;i<8;i++){const a=i*turn/8+t;g.fillStyle(color,fade);g.fillCircle(Math.cos(a)*(24+t*55),Math.sin(a)*(24+t*55),4*fade+1);}
  }else if(item==='emp'||item==='shock'){
    const radius=28+Math.min(1,age/.65)*302;
    ring(radius,6*fade+1);ring(radius*.82,2,fade*.45);
    if(item==='emp'){
      g.lineStyle(2,0xe2faff,fade);g.beginPath();
      for(let i=0;i<=48;i++){const a=i*turn/48,r=radius*(i%2?1:.9)+Math.sin(i*7+age*30)*6,px=Math.cos(a)*r,py=Math.sin(a)*r;i?g.lineTo(px,py):g.moveTo(px,py);}g.strokePath();
    }else{g.fillStyle(color,fade*.055);g.fillCircle(0,0,radius);for(let i=0;i<16;i++)spoke(i*turn/16,radius*.83,radius+18,3);}
  }else if(item==='repair'){
    ring(38+t*24,2,fade*.6);
    for(let i=0;i<7;i++){const a=i*turn/7+age,px=Math.cos(a)*42,py=Math.sin(a)*42;g.save();g.translateCanvas(px,py);g.rotateCanvas(-heading);g.fillStyle(color,fade);g.fillRect(-3,-12-t*36,6,18);g.fillRect(-9,-6-t*36,18,6);g.restore();}
    g.lineStyle(4,0xd7ffe2,fade*.7);g.lineBetween(-35+t*70,-22,-35+t*70,22);
  }else if(item==='shield'||item==='armor'){
    const radius=item==='shield'?30+t*35:60-t*15;ring(radius,2,fade*.4);
    for(let i=0;i<6;i++){const a=i*turn/6+age*.6,b=a+turn/6*.76;g.lineStyle(item==='armor'?9:4,color,fade);g.lineBetween(Math.cos(a)*radius,Math.sin(a)*radius,Math.cos(b)*radius,Math.sin(b)*radius);}
  }else if(item==='jammer'){
    for(let i=0;i<3;i++){const radius=30+((t+i/3)%1)*170;g.lineStyle(3,color,fade*(1-i*.2));g.beginPath();g.arc(0,0,radius,-.8+t*2,2.3+t*2);g.strokePath();g.beginPath();g.arc(0,0,radius,2.5+t*2,5.5+t*2);g.strokePath();}
    for(let i=0;i<10;i++){const a=i*2.4+Math.floor(age*12),r=35+i*11;g.fillStyle(color,fade*.65);g.fillRect(Math.cos(a)*r,Math.sin(a)*r,7,3);}
  }else if(item==='nitro'||item==='ram'){
    for(let i=0;i<4;i++){const px=item==='nitro'?-45-i*30-t*100:40+i*22+t*70,span=16+i*5;g.lineStyle(5-i*.6,color,fade*(1-i*.18));g.beginPath();g.moveTo(px-15,-span);g.lineTo(px,0);g.lineTo(px-15,span);g.strokePath();}
  }else if(item==='gun'||item==='missile'||item==='multi'){
    const flash=Math.max(0,1-age/.4),count=item==='multi'?3:1;
    for(let i=0;i<count;i++){const side=(i-(count-1)/2)*20;g.fillStyle(color,flash);g.fillTriangle(36,side-14*flash,36,side+14*flash,65+flash*45,side);g.fillStyle(0xffffed,flash);g.fillCircle(42,side,9*flash);}
    if(item==='gun')for(let i=0;i<5;i++){g.fillStyle(color,fade);g.fillRect(12-i*8-t*25,22+i*4+t*42,7,3);}
  }else if(item==='oil'||item==='mine'){
    g.translateCanvas(-70,0);ring(18+t*65,2,fade*.55);
    if(item==='oil')for(let i=0;i<9;i++){const a=i*turn/9;g.fillStyle(i%2?color:0x151827,fade*.75);g.fillEllipse(Math.cos(a)*(15+t*55),Math.sin(a)*(15+t*35),12*fade+3,8*fade+2);}
    else for(let i=0;i<8;i++)spoke(i*turn/8,22+t*20,32+t*25,3);
  }else if(item==='airstrike'){
    ring(65+t*75,2,fade*.65);for(let i=0;i<4;i++)spoke(i*turn/4,45+t*75,80+t*75,4);
  }
  g.restore();
}
