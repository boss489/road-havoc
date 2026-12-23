import { chromium } from '@playwright/test';
import sharp from 'sharp';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}});await page.goto('http://127.0.0.1:5178');await page.waitForFunction(()=>!!window.__havoc);await page.evaluate(async()=>{await window.__havoc.start();const h=window.__havoc,s=h.scene;h.race.paused=true;for(const v of s.views)v.label.visible=false;document.querySelector('#ui').style.display='none';s.camera.position.set(53,21,130);s.camera.lookAt(37.5,0,113.5);s.renderer.render(s.world,s.camera);});
 const screenshot=await page.screenshot();await sharp(screenshot).webp({quality:88}).toFile('public/assets/garage.webp');console.log('Rendered original Sunset Bay cover.');
}finally{await browser.close();}
