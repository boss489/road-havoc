import type Phaser from 'phaser';
import { ITEMS, type Item } from './data.ts';

export const ITEM_ART:Record<Item,{color:number;path:string}>={
  gun:{color:0xffcc68,path:'M4 8h13v6H4zM17 9h5m-5 3h5M6 14l-2 6h5l2-6M5 5h8v3'},
  missile:{color:0xff7959,path:'M12 2c4 4 4 9 2 14h-4C8 11 8 6 12 2ZM9 10l-5 6v3l6-3m5-6 5 6v3l-6-3M10 19l2 3 2-3M11 7h2'},
  multi:{color:0xff9dca,path:'M12 2l3 5v9H9V7l3-5ZM4 7l2 4v8H2v-8l2-4Zm16 0 2 4v8h-4v-8l2-4M10 19l2 3 2-3M3 21h2m14 0h2'},
  mine:{color:0xff647c,path:'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3'},
  oil:{color:0xc18bff,path:'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM8 14c-1 3 1 5 4 5M3 22h18'},
  emp:{color:0x75cfff,path:'m13 3-6 10h5l-1 8 6-11h-5l1-7ZM4 6a9 9 0 0 0 0 12M20 6a9 9 0 0 1 0 12'},
  shock:{color:0xffb95c,path:'m12 2 2 6 6-3-3 6 5 2-6 2 3 6-6-3-2 5-2-6-6 3 3-6-5-2 6-2-3-6 6 3 2-6Z'},
  shield:{color:0x62efff,path:'m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm0 4 5 2v4c0 2-5 6-5 6s-5-4-5-6V8l5-2Z'},
  repair:{color:0x87f2a2,path:'M4 7h16v14H4V7Zm4 0V3h8v4m-4 4v6m-3-3h6'},
  jammer:{color:0xe78fff,path:'M12 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm0 4v3M8 12a6 6 0 0 1 8 0M4 8a12 12 0 0 1 16 0M3 3l18 18'},
  armor:{color:0xd6dba5,path:'m7 3 5 3 5-3 5 5-4 4v9H6v-9L2 8l5-5ZM9 10h6v7H9zM6 18h12'},
  nitro:{color:0x5ff5d9,path:'M9 2h6v4l3 3v12H6V9l3-3V2Zm0 4h6m-2 3-4 6h4l-2 4 5-6h-4l1-4Z'},
  airstrike:{color:0xff8167,path:'M12 2l2 7 8 5v3l-8-2v5l3 2H7l3-2v-5l-8 2v-3l8-5 2-7Z'},
  ram:{color:0xffa34f,path:'M3 19V9l4-5 5 5 5-5 4 5v10l-4-4-5 4-5-4-4 4Zm4-8 5 4 5-4'}
};
export const itemColor=(item:Item)=>'#'+ITEM_ART[item].color.toString(16).padStart(6,'0');
export const itemIcon=(item:Item)=>`<svg class="icon item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ITEM_ART[item].path}"/></svg>`;

export function createItemTextures(scene:Phaser.Scene){
  if(scene.textures.exists('item-pods'))return;
  const canvas=document.createElement('canvas');canvas.width=96*ITEMS.length;canvas.height=96;
  const c=canvas.getContext('2d')!;
  for(const [i,item] of ITEMS.entries()){
    c.save();c.translate(i*96+48,46);const color=itemColor(item);
    const glow=c.createRadialGradient(0,0,12,0,0,46);glow.addColorStop(0,color+'66');glow.addColorStop(1,color+'00');c.fillStyle=glow;c.fillRect(-48,-46,96,96);
    const shell=new Path2D('M-23-30H23L33-20V20L23 30H-23L-33 20V-20Z');
    const metal=c.createLinearGradient(-30,-30,30,30);metal.addColorStop(0,'#647b85');metal.addColorStop(.45,'#162d37');metal.addColorStop(1,'#0b1922');
    c.fillStyle=metal;c.fill(shell);c.strokeStyle=color;c.lineWidth=2;c.stroke(shell);
    c.fillStyle=color+'25';c.fillRect(-24,-22,48,44);c.strokeStyle=color+'66';c.lineWidth=1;c.strokeRect(-24,-22,48,44);
    c.save();c.translate(-18,-20);c.scale(1.5,1.5);c.strokeStyle='#f1ffff';c.lineWidth=1.8;c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(ITEM_ART[item].path));c.restore();
    c.fillStyle=color;for(const x of [-30,27])for(const y of [-15,8])c.fillRect(x,y,3,8);
    c.fillStyle='#091a22';c.fillRect(-12,24,24,15);c.fillStyle=color;c.font='bold 12px sans-serif';c.textAlign='center';c.fillText('?',0,36);
    c.strokeStyle='#ffffff77';c.beginPath();c.moveTo(-20,-26);c.lineTo(20,-26);c.stroke();c.restore();
  }
  const texture=scene.textures.addCanvas('item-pods',canvas)!;
  ITEMS.forEach((item,i)=>texture.add(item,0,i*96,0,96,96));
}
