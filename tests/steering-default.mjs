// Run after npm run build. Only the isolated browser's profile is seeded.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {defaults} from '../src/storage.ts';

const out='test-results/steering-default',base='http://127.0.0.1:49876/road-havoc/';
await mkdir(out,{recursive:true});
const report={runs:[],errors:[]};
for(const [width,height] of [[390,844],[844,390]]){
  const browser=await chromium.launch({args:['--single-process','--in-process-gpu']});
  try{
    const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});
    await context.route('**/*',r=>{
      const url=r.request().url();
      return url.startsWith(base)?r.fulfill({path:'dist/'+(url.slice(base.length).split('?')[0]||'index.html')}):r.abort();
    });
    const page=await context.newPage(),cdp=await context.newCDPSession(page);
    const row={width,height,cases:[]};report.runs.push(row);
    page.on('pageerror',err=>report.errors.push(err.message));
    page.on('response',res=>{if(res.status()>=400)report.errors.push(res.url());});
    const shot=name=>page.screenshot({path:out+'/'+width+'-'+name+'.jpg',quality:90});
    const tap=name=>page.getByRole('button',{name,exact:true}).tap();
    const select=page.locator('select[name=controls]');
    const profile=value=>page.evaluate(async data=>{
      const db=await new Promise(resolve=>{
        const q=indexedDB.open('road-havoc');q.onsuccess=()=>resolve(q.result);
      });
      const tx=db.transaction('save',data?'readwrite':'readonly'),store=tx.objectStore('save');
      const q=data?store.put(data,'profile'):store.get('profile');
      await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
      db.close();return q.result;
    },value);
    async function checkSettings(expected,tag){
      await tap('설정');
      assert.equal(await select.inputValue(),expected);
      assert.equal(await select.locator('[value=buttons]').textContent(),'Tap to Steer · 화면 양끝 (기본)');
      for(const el of [select,page.getByRole('button',{name:'기본 조작 복원'})]){
        const b=await el.boundingBox();
        assert(b.x>=0&&b.y>=0&&b.x+b.width<=width&&b.y+b.height<=height&&b.height>=44);
      }
      row.cases.push([tag,expected]);
      if(tag==='fresh'||tag.startsWith('saved-'))await shot(tag);
    }
    async function save(){
      await tap('설정 저장');
      await page.locator('#settings-form').waitFor({state:'detached'});
      await page.reload();
    }
    await page.goto(base);await page.waitForSelector('.hero-cta');
    row.bundle=await page.locator('script[type=module]').getAttribute('src');
    assert.equal(await page.evaluate(()=>typeof window.__havoc),'undefined');
    assert.equal(await profile(),undefined);
    await checkSettings('buttons','fresh');await tap('닫기');
    await tap('빠른 경기');await tap('출발선으로');
    await page.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>80);
    const touch=async(type,x,expected)=>{
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{id:1,x,y:height*.48}]:[]});
      await page.waitForFunction(value=>(document.querySelector('.edge-steer.pressed')?.dataset.control??'neutral')===value,expected);
      row.cases.push([type,expected]);
    };
    await touch('touchStart',20,'left');await touch('touchMove',width/2,'neutral');
    await touch('touchMove',width-20,'right');await shot('race');await touch('touchEnd',0,'neutral');

    const data=defaults();
    data.credits=30200;data.upgrades.viper.engine=3;data.races=5;data.tour[0].best=34;
    Object.assign(data.settings,{volume:.35,music:false,shake:false,buttonSize:1.1,controlHeight:25,quality:'low',racers:10});
    for(const controls of [undefined,'invalid',['drag'],'drag','joystick']){
      data.settings.controls=controls;
      if(controls===undefined)delete data.settings.controls;
      await profile(data);await page.reload();
      const valid=controls==='drag'||controls==='joystick';
      await checkSettings(valid?controls:'buttons',valid?'saved-'+controls:'fallback-'+JSON.stringify(controls));
      if(!valid){await tap('닫기');continue;}
      await page.locator('[name=music]').check();
      await tap('기본 조작 복원');
      assert.equal(await select.inputValue(),'buttons');
      assert(await page.locator('[name=music]').isChecked());
      await tap('닫기');await page.reload();
      assert.deepEqual(await profile(),data);
      await checkSettings(controls,'cancel');
      await tap('기본 조작 복원');await save();
      assert.deepEqual(await profile(),{...data,settings:{...data.settings,controls:'buttons'}});
      await checkSettings('buttons','restored');
      await select.selectOption(controls);await save();
      assert.deepEqual(await profile(),data);
      await checkSettings(controls,'manual');await tap('닫기');
    }
    assert.deepEqual(report.errors,[]);
    row.passed=true;console.log('PASS',width,height,row.bundle,row.cases);
  }finally{
    await writeFile(out+'/browser.json',JSON.stringify(report,null,2));
    await browser.close();
  }
}
