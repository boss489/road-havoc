import * as THREE from 'three';
import {rng} from './data.ts';
import {part,cylinder,UNIT} from './models.ts';
import type {Track} from './track.ts';
import {ROCK_RADIUS,ROCK_WARNING,ROCK_SCAR,ROCK_FALL,type RockSite} from './rockfall.ts';

// Bake periodic value noise once. The ground shader moves the hot channels only.
export function lavaField(){
  const random=rng(183),size=512,data=new Uint8Array(size*size*4);
  const grids=[4,8,16,32,64,128].map(n=>({n,values:Float32Array.from({length:n*n},()=>random()-.5)}));
  function noise(u:number,v:number,octave:number){
    const {n,values}=grids[octave];
    const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
    const tx=a*a*(3-2*a),ty=b*b*(3-2*b);
    const mask=n-1;
    const row=(k:number)=>values[(k&mask)*n+(i&mask)]*(1-tx)+values[(k&mask)*n+((i+1)&mask)]*tx;
    return row(j)*(1-ty)+row(j+1)*ty;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,k=(x+y*size)*4;
    let f=noise(u,v,0)+.43*noise(u,v,1);
    const grain=noise(u,v,2)+.56*noise(u,v,3)+.32*noise(u,v,4)+.17*noise(u,v,5);
    f+=grain*.21;
    data[k]=Math.min(255,Math.abs(f)*400);
    data[k+1]=Math.min(255,Math.abs(grain)*340);
    data[k+2]=random()*255;data[k+3]=255;
  }
  const map=new THREE.DataTexture(data,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  const material=new THREE.ShaderMaterial({
    uniforms:{field:{value:map},seconds:{value:0}},
    vertexShader:`varying vec2 st;
      void main(){st=uv*4.8;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D field;uniform float seconds;varying vec2 st;
      void main(){
        vec3 g=texture2D(field,st).rgb;
        vec2 f=texture2D(field,st*2.+vec2(.014,-.008)*seconds+g.g*.022).rg;
        float crust=g.r+.048*f.r+.024*g.b;
        float hot=1.-smoothstep(.05,.235,crust);
        vec3 basalt=mix(vec3(.014,.009,.024),vec3(.054,.026,.041),g.g+g.b*.14);
        basalt+=vec3(.34,.018,.002)*exp(-11.*abs(crust-.19));
        vec3 melt=mix(vec3(.93,.042,.003),vec3(1.,.63,.075),smoothstep(.38,1.38,hot+.36*f.r-.29*f.g));
        gl_FragColor=vec4(mix(basalt,melt,hot),1.);
        #include <colorspace_fragment>
      }`
  });
  material.addEventListener('dispose',()=>map.dispose());
  return material;
}

const basalt=new THREE.CylinderGeometry(.9,1,1,6);
export function volcanicOutcrop(g:THREE.Group,x:number,z:number,r:number,random:()=>number,vent:boolean){
  if(vent){
    cylinder(g,'#431621',x,.19,z,r*.91,.45);
    cylinder(g,'#ff470d',x,.46,z,r*.73,.15);
    cylinder(g,'#ffb21c',x,.55,z,r*.46,.11);
    cylinder(g,'#ffee82',x,.62,z,r*.25,.05);
  }
  const n=vent?12:7;
  for(let j=0;j<n;j++){
    const angle=j*2*Math.PI/n,dist=vent?.84:j===0?0:.63;
    const px=x+Math.cos(angle)*dist*r,pz=z+Math.sin(angle)*dist*r;
    const h=vent?.64+random()*.6:(j===0?1.1:.3+random()*.61)*r,w=r*(vent?.29:.4);
    part(g,basalt,'#401a25',px,h*.24,pz,w*1.07,h*.53,w*1.07,angle);
    part(g,basalt,'#db411b',px,h*.48,pz,w,h*.06,w,angle);
    part(g,basalt,j%2?'#302634':'#221e2e',px,h*.75,pz,w,h*.52,w,angle);
    part(g,basalt,j%3?'#4b3945':'#5e3e42',px,h*1.01+.025,pz,w*.88,.06,w*.88,angle);
  }
}

// Camera-facing embers and pale ash. One draw call, no per-frame allocations.
export function cinders(seconds:THREE.IUniform<number>){
  const random=rng(365),geo=new THREE.BufferGeometry(),vertices=[];
  for(let i=0;i<2400;i++){
    const x=27+random()*125,z=17+random()*125,phase=random()*7;
    for(let k=0;k<3;k++)vertices.push(x,phase,z);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const mat=new THREE.ShaderMaterial({
    uniforms:{seconds},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`uniform float seconds;varying vec4 tint;
      void main(){
        float u=fract(position.y+seconds*.24);
        vec3 p=vec3(position.x+sin(seconds+position.x)*.65,u*8.,position.z+u*2.);
        vec4 v=modelViewMatrix*vec4(p,1.);
        float size=.02+.044*fract(position.x);
        int i=gl_VertexID%3;
        v.xy+=(i==0?vec2(-1.,0.):i==1?vec2(.6,2.6):vec2(.8,-1.))*size;
        tint=vec4(position.y<4.?vec3(1.,.42,.08):vec3(.6,.48,.49),.82*sin(u*3.14159));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying vec4 tint;void main(){gl_FragColor=tint;}`
  });
  return new THREE.Mesh(geo,mat);
}

// One reusable marker per site. The gridded surface follows the road even on a climb.
export function rockMarker(track:Track,site:RockSite){
  const root=new THREE.Group(),h=track.heightAt(site.x,site.y);
  root.position.set(site.x*UNIT,h*UNIT,site.y*UNIT);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const pen=canvas.getContext('2d')!,map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;map.userData.generated=true;
  const radius=ROCK_RADIUS*UNIT,geo=new THREE.PlaneGeometry(radius*2,radius*2,16,16);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,.09+(track.heightAt(site.x+pos.getX(i)/UNIT,site.y+pos.getZ(i)/UNIT)-h)*UNIT);
  const mark=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  mark.renderOrder=2;root.add(mark);
  const stone=new THREE.Group(),shell=new THREE.IcosahedronGeometry(.85,1);
  const vertices=shell.attributes.position,colors=[];
  for(let i=0;i<vertices.count;i+=3){
    const center=new THREE.Vector3();
    for(let j=i;j<i+3;j++)center.add(new THREE.Vector3().fromBufferAttribute(vertices,j));
    center.divideScalar(3);
    const shade=new THREE.Color(['#562428','#23182a','#923522','#39202b'][i%4]);
    for(let j=i;j<i+3;j++){
      const p=new THREE.Vector3().fromBufferAttribute(vertices,j).lerp(center,.09);
      vertices.setXYZ(j,p.x,p.y,p.z);colors.push(shade.r,shade.g,shade.b);
    }
  }
  shell.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  stone.add(new THREE.Mesh(shell,new THREE.MeshBasicMaterial({vertexColors:true})),
    new THREE.Mesh(new THREE.IcosahedronGeometry(.834,1),new THREE.MeshBasicMaterial({color:'#ffb634'})));
  root.add(stone);
  const fire=new THREE.Group();
  for(let i=0;i<6;i++){
    const plume=new THREE.Mesh(new THREE.ConeGeometry(i?.24:.7,i?1.3+i*.28:2.1,6),
      new THREE.MeshBasicMaterial({color:i%2?'#ff5713':'#ffe569',transparent:true,opacity:.8,depthWrite:false}));
    plume.position.set(i?.45*Math.sin(i*5):0,1.05,i?.45*Math.cos(i*5):0);
    fire.add(plume);
  }
  root.add(fire);
  const tau=Math.PI*2;
  function disk(r:number,color:string,width=0,amount=1){
    pen.beginPath();pen.arc(96,96,r,-Math.PI/2,tau*amount-Math.PI/2);
    if(width){pen.lineWidth=width;pen.strokeStyle=color;pen.stroke();}
    else{pen.fillStyle=color;pen.fill();}
  }
  let drawn=Infinity;
  function update(left:number,angle:number){
    root.visible=left<=ROCK_WARNING&&left>=-ROCK_SCAR;
    if(!root.visible)return;
    stone.visible=fire.visible=left>0&&left<=ROCK_FALL;
    if(stone.visible){
      const u=left/ROCK_FALL;
      stone.position.y=.56+6.6*(2*u-u*u);
      stone.rotation.set(u*5,u*8,u*4);
      fire.position.y=stone.position.y;
    }
    if(Math.abs(drawn-left)<3&&Math.sign(left)===Math.sign(drawn))return;
    pen.clearRect(0,0,192,192);
    pen.save();pen.translate(96,96);pen.rotate(-angle);pen.translate(-96,-96);
    if(left>0){
      disk(96,'#1b0917');disk(91,'#ef3418');disk(82,'#5b1423');
      disk(90,'#fff4bb',7);disk(76,'#ffe343',10,left/ROCK_WARNING);
      pen.save();pen.beginPath();pen.arc(96,96,66,0,tau);pen.clip();
      pen.strokeStyle='#ad3027';pen.lineWidth=11;
      for(let k=-190;k<190;k+=26){pen.beginPath();pen.moveTo(k,0);pen.lineTo(k+192,192);pen.stroke();}
      pen.restore();
      disk(39+18*Math.max(0,1-left/ROCK_FALL),'#210b15cf');
      pen.fillStyle='#fff8cf';pen.font='900 68px sans-serif';pen.textAlign='center';pen.fillText('!',96,120);
    }else{
      const age=-left/ROCK_SCAR;
      pen.globalAlpha=1-age;disk(88,'#230f13bb');disk(55,'#170f17');
      for(let j=0;j<15;j++){
        const a=j*2.4,r=40+j%5*8;
        pen.strokeStyle=j%2?'#ff752f':'#ffce5d';pen.lineWidth=4;
        pen.beginPath();pen.moveTo(96+10*Math.sin(a),96+10*Math.cos(a));pen.lineTo(96+r*Math.sin(a+.12),96+r*Math.cos(a+.12));pen.stroke();
      }
      if(age<.3){
        pen.globalAlpha=1-age/.3;
        const wave=52+age*130;
        disk(wave,'#ff4f0a');disk(wave-8,'#ffb42d',10);
        for(let j=0;j<18;j++){
          pen.strokeStyle=j%2?'#ffce48':'#ff7220';pen.lineWidth=4+j%4*2;
          pen.beginPath();pen.moveTo(96,96);pen.lineTo(96+Math.sin(j*2.4)*(65+j%4*9),96+Math.cos(j*2.4)*(65+j%4*9));pen.stroke();
        }
        disk(41,'#fff5bb');
      }
      pen.globalAlpha=1;
    }
    pen.restore();map.needsUpdate=true;drawn=left;
  }
  root.visible=false;
  return {root,update};
}
