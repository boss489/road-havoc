import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,channel:process.platform==='darwin'?'chrome':undefined}),pages=[],errors=[];
const url=process.env.BASE_URL||'https://boss489.github.io/road-havoc/';
try{
  for(let i=0;i<2;i++){const context=await browser.newContext({viewport:i?{width:390,height:844}:{width:1024,height:768},isMobile:!!i,hasTouch:!!i}),p=await context.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.getByRole('button',{name:'친구와 온라인 · 2–4인'}).waitFor();assert.equal(await p.evaluate(()=>typeof window.__havoc),'undefined');await p.getByRole('button',{name:'친구와 온라인 · 2–4인'}).click();}
  const [host,guest]=pages;await host.getByRole('button',{name:'새 방 만들기'}).click();await host.locator('.room-code strong').filter({hasText:/^[A-HJ-NP-Z2-9]{8}$/}).waitFor();const code=await host.locator('.room-code strong').innerText();await guest.locator('#online-code').fill(code);await guest.getByRole('button',{name:'방 참가하기'}).click();await guest.getByRole('button',{name:'준비 완료',exact:true}).click();await host.getByRole('button',{name:'경기 시작'}).click();
  for(const p of pages)await p.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>90,{},{timeout:45000});
  assert((await guest.locator('#online-status').innerText()).includes('DRIVER 2'));assert((await host.locator('#online-status').innerText()).includes('DRIVER 1'));
  await guest.keyboard.down('a');await guest.waitForTimeout(300);await guest.keyboard.up('a');await guest.getByRole('button',{name:'일시정지',exact:true}).click();await guest.getByRole('heading',{name:'경기는 계속됩니다.'}).waitFor();await guest.getByRole('button',{name:'계속 달리기'}).click();
  await mkdir('artifacts/multiplayer',{recursive:true});await guest.screenshot({path:'artifacts/multiplayer/public-mobile.png'});
  const status=await guest.locator('#online-status').innerText();await host.getByRole('button',{name:'일시정지',exact:true}).click();await host.getByRole('button',{name:'방 나가기',exact:true}).click();await guest.getByText('호스트가 방을 나갔습니다. 새 방에서 다시 만나요.',{exact:true}).waitFor({timeout:15000});
  assert.deepEqual(errors,[]);const report={url,browser:browser.version(),realWebRTC:true,productionDebugHooks:false,hostAndGuestDrove:true,mobilePauseResume:true,hostLeave:true,status,errors};await writeFile('artifacts/multiplayer/public-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
