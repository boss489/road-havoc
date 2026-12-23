import sharp from 'sharp';
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:960,height:720}});await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);
 const images=await page.evaluate(async()=>{
  const THREE=await import('/node_modules/.vite/deps/three.js'),{createCar,carReflections}=await import('/src/models.ts'),{CARS}=await import('/src/data.ts');
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setSize(960,720);renderer.setPixelRatio(1);renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  carReflections(renderer);const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#e7f7ff','#556445',1.8));const key=new THREE.DirectionalLight('#fff1d2',3.2);key.position.set(-3,6,-4);scene.add(key);const fill=new THREE.DirectionalLight('#b7e9f3',1);fill.position.set(4,2,2);scene.add(fill);
  const camera=new THREE.PerspectiveCamera(30,4/3,.1,30);camera.position.set(3.6,2.7,-4.9);camera.lookAt(0,.35,0);
  const result={};for(const spec of CARS){const car=createCar(spec);scene.add(car);renderer.render(scene,camera);result[spec.id]=renderer.domElement.toDataURL('image/png').split(',')[1];scene.remove(car);}renderer.dispose();return result;
 });
 for(const [id,data] of Object.entries(images))await sharp(Buffer.from(data,'base64')).trim().extend({top:24,bottom:24,left:24,right:24,background:{r:0,g:0,b:0,alpha:0}}).resize({width:960}).png().toFile(`public/assets/cars/${id}.png`);
 console.log('Rendered',Object.keys(images).length,'original 3D garage cars.');
}finally{await browser.close();}
