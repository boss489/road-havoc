import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),pages=[];
try{
  for(let i=0;i<3;i++){const c=await browser.newContext({viewport:{width:640,height:480}}),p=await c.newPage();pages.push(p);await p.goto('http://127.0.0.1:5178');await p.waitForFunction(()=>window.__havoc);await p.evaluate(()=>window.__havoc.profile.settings.quality='low');await p.getByRole('button',{name:'친구와 온라인 · 2–4인'}).click();}
  const [host,guest,slow]=pages;await host.getByRole('button',{name:'새 방 만들기'}).click();await host.waitForFunction(()=>window.__havoc.room?.status==='lobby');const code=await host.evaluate(()=>window.__havoc.room.code);
  await guest.locator('#online-code').fill(code);await guest.getByRole('button',{name:'방 참가하기'}).click();await guest.getByRole('button',{name:'준비 완료',exact:true}).click();
  await slow.locator('#online-code').fill(code);await slow.evaluate(()=>{document.querySelector('[data-action="online-join"]').click();const room=window.__havoc.room,send=room.send.bind(room);room.send=(link,message)=>{if(message.type!=='hello')send(link,message);};});
  await host.waitForFunction(()=>window.__havoc.room.links.size===2&&window.__havoc.room.members.length===2&&[...window.__havoc.room.links.values()].every(l=>l.connection.open));
  await host.getByRole('button',{name:'경기 시작'}).click();await host.waitForFunction(()=>window.__havoc.room.status==='racing');await guest.waitForFunction(()=>window.__havoc.room.status==='racing');await slow.getByText('경기가 시작되어 참가가 마감되었습니다.',{exact:true}).waitFor();
  assert.equal(await host.evaluate(()=>window.__havoc.room.members.length),2);console.log('A pending unjoined connection cannot block two ready drivers.');
}finally{for(const p of pages)if(!p.isClosed())await p.evaluate(()=>window.__havoc?.room?.close()).catch(()=>{});await browser.close();}
