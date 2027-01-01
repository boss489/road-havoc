import test from 'node:test';
import assert from 'node:assert/strict';
import {Controls} from '../src/input.ts';
import {defaults,validateProfile} from '../src/storage.ts';

function setup(t:any){
  const previous={window:globalThis.window,document:globalThis.document},listeners=new Map<string,Function[]>();
  const listen=(name:string,fn:Function)=>listeners.set(name,[...(listeners.get(name)||[]),fn]);
  const buttons=new Map(['left','right','drift','boost','throttle','steer','item'].map(action=>{
    const classes=new Set<string>(),captured=new Set<number>();
    const button={dataset:{control:action},classes,clientWidth:100,closest:()=>button,
      setPointerCapture:(id:number)=>captured.add(id),hasPointerCapture:(id:number)=>captured.has(id),releasePointerCapture:(id:number)=>captured.delete(id),
      querySelector:()=>null,setAttribute(){},classList:{toggle:(name:string,on:boolean)=>on?classes.add(name):classes.delete(name),remove:(...names:string[])=>names.forEach(name=>classes.delete(name))}};
    return [action,button];
  }));let hit:any;
  Object.assign(globalThis,{window:{addEventListener:listen},document:{addEventListener:listen,querySelectorAll:()=>[...buttons.values()],querySelector:()=>null,elementFromPoint:()=>hit}});
  t.after(()=>Object.assign(globalThis,previous));
  const controls=new Controls();controls.enabled=true;
  const send=(type:string,action:string,timeStamp:number,extra={})=>{
    hit=buttons.get(action);const event={type,target:hit,timeStamp,pointerId:1,pointerType:'touch',clientX:20,clientY:20,preventDefault(){},...extra};
    for(const fn of listeners.get(type)||[])fn(event);
  };
  return {controls,buttons,send,read:()=>controls.read(defaults().settings)};
}

test('Nitro toggles only on a new press, not on movement, repeated reads or release',t=>{
  const {send,read,controls}=setup(t);
  for(const pointerType of ['touch','mouse','pen']){
    controls.clear();
    send('pointerdown','boost',100,{pointerType});
    for(let frame=0;frame<240;frame++){
      send('pointermove','boost',101+frame,{pointerType});
      assert(read().boost);
    }
    send('pointerup','boost',1000,{pointerType});
    send('lostpointercapture','boost',1001,{pointerType});
    assert(read().boost);
    send('pointerdown','boost',1500,{pointerType});
    send('pointermove','boost',1501,{pointerType});
    assert(!read().boost);send('pointerup','boost',2000,{pointerType});assert(!read().boost);
  }
});
test('Fast taps switch ON then OFF without item use, including two taps within one frame',t=>{
  const {send,read,buttons}=setup(t);
  for(const gap of [1,100,280,500]){
    send('pointerdown','boost',0);send('pointerup','boost',30);
    if(gap!==1)assert(read().boost);
    send('pointerdown','boost',30+gap,{pointerId:2});
    const input=read();assert(!input.item&&!input.boost);
    assert(!buttons.get('boost')!.classes.has('secondary-pressed'));
    send('pointerup','boost',50+gap,{pointerId:2});assert(!read().boost&&!read().item);
  }
});
test('The dedicated item button replaces either legacy setting without changing the other controls',()=>{
  for(const legacy of [{},{itemButton:false},{itemButton:true}]){
    const settings={...defaults().settings,controls:'joystick',buttonSize:1.25,controlHeight:85,autoThrottle:false};
    const {itemButton,...saved}=settings;
    const profile=validateProfile({settings:{...saved,...legacy}});
    assert.deepEqual(profile.settings,{...settings,itemButton:true});
  }
});
test('Dedicated item is a single pulse while steering and using nitro',t=>{
  const {controls,read,send}=setup(t);
  send('pointerdown','right',0,{pointerId:7});
  send('pointerdown','boost',10);send('pointerup','boost',30);
  send('pointerdown','item',140);
  const use=read();assert(use.item&&use.boost&&use.steer===1);assert(!read().item);
  send('pointerup','item',150);
  controls.itemsEnabled=false;send('keydown','',160,{code:'KeyE'});assert(!read().item);
  send('pointerdown','item',170);assert(!read().item);
});
test('second drift press brakes until released while another finger keeps steering',t=>{
  const {send,read}=setup(t);send('pointerdown','left',0,{pointerId:7});send('pointerdown','drift',10);send('pointerup','drift',60);
  send('pointerdown','drift',140,{pointerId:2});send('pointermove','drift',160,{pointerId:2,clientX:22});
  const input=read();assert(input.brake&&!input.drift);assert.equal(input.throttle,-1);assert.equal(input.steer,-1);
  send('pointerup','drift',900,{pointerId:2});assert(!read().brake);assert.equal(read().throttle,1);assert.equal(read().steer,-1);
});
test('Long drift, sliding off or canceling drift never arms braking',t=>{
  const {send,read,controls}=setup(t);
  for(const mode of ['hold','slow','slide','cancel','lost','switch','pointer-type']){
    controls.clear();send('pointerdown','drift',100);assert(read().drift);
    if(mode==='slide')send('pointermove','drift',120,{clientX:40});
    send(mode==='cancel'?'pointercancel':mode==='lost'?'lostpointercapture':'pointerup','drift',mode==='hold'?900:150);
    if(mode==='switch'){send('pointerdown','boost',170);send('pointerup','boost',190);}
    send('pointerdown','drift',mode==='hold'?950:mode==='slow'?431:250,{pointerType:mode==='pointer-type'?'mouse':'touch'});
    const input=read();assert(input.drift&&!input.item&&!input.brake,mode);
  }
});
test('Shared touches toggle once, sliding into nitro only boosts until release',t=>{
  const {send,read}=setup(t);send('pointerdown','boost',100);send('pointerdown','boost',120,{pointerId:2});
  send('pointerup','boost',150);assert(read().boost);send('pointerup','boost',170,{pointerId:2});assert(read().boost);
  send('pointerdown','boost',200);send('pointerup','boost',210);assert(!read().boost);
  send('pointerdown','drift',300);send('pointermove','boost',340);assert(read().boost);
  send('pointerup','boost',370);assert(!read().boost);
});
test('Cancellation, interruption and exhaustion require a new press',t=>{
  const {send,read,controls}=setup(t);
  for(const reset of ['pointercancel','lostpointercapture','blur','resize','clear','empty']){
    send('pointerdown','boost',0);assert(read().boost);
    if(reset==='empty')controls.syncNitro(false,false);
    else if(reset==='clear')controls.clear();
    else send(reset,'boost',1);
    controls.syncNitro(true,false);
    send('pointermove','boost',2);assert(!read().boost,reset);
    send('pointerup','boost',3);assert(!read().boost);
  }
});
test('interruption releases the original capture owners and ignores late moves and releases',t=>{
  const {send,read,buttons}=setup(t);
  send('pointerdown','steer',0);
  send('pointermove','steer',10,{clientX:70});
  send('pointerdown','drift',20,{pointerId:2});
  send('pointermove','boost',30,{pointerId:2});
  assert.equal(read().steer,1);assert(read().boost);
  assert(buttons.get('steer')!.hasPointerCapture(1));
  assert(buttons.get('drift')!.hasPointerCapture(2));
  send('blur','',40);
  for(const [id,action] of [[1,'steer'],[2,'drift']] as const){
    assert(!buttons.get(action)!.hasPointerCapture(id));
    send('pointermove','boost',50,{pointerId:id});
    send('pointerup',action,60,{pointerId:id});
  }
  assert.equal(read().steer,0);assert(!read().boost);
  send('pointerdown','boost',70);assert(read().boost);
});
test('blur, resize and explicit clear remove pending taps and held brakes',t=>{
  const {send,read,controls,buttons}=setup(t);
  for(const reset of ['blur','resize','clear']){
    send('pointerdown','drift',100);send('pointerup','drift',150);
    if(reset==='clear')controls.clear();else send(reset,'',160);
    send('pointerdown','drift',200);assert(read().drift&&!read().brake);send('pointerup','drift',240);send('pointerdown','drift',280);assert(read().brake);
    if(reset==='clear')controls.clear();else send(reset,'',300);
    assert(!read().brake);assert.equal(buttons.get('drift')!.classes.size,0);
  }
});
test('keyboard item, brake, nitro and drift bindings remain independent of tapping',t=>{
  const {send,read,controls}=setup(t);
  for(const [code,field] of [['KeyE','item'],['KeyS','brake'],['ShiftLeft','boost'],['Space','drift']]){
    send('keydown','',0,{code,repeat:false});assert.equal(read()[field],true);if(code==='KeyE')assert(!read().item);
    send('keyup','',1,{code});assert.equal(read()[field],false);
  }
  controls.enabled=false;send('pointerdown','boost',100);assert.equal(controls.pointers.size,0);
});
test('Held Shift cannot restart on refill or re-arm after blur via a repeated keydown',t=>{
  const {send,read,controls}=setup(t);
  for(const code of ['ShiftLeft','ShiftRight']){
    send('keydown','',0,{code});assert(read().boost);
    controls.syncNitro(false,false);controls.syncNitro(true,false);
    send('keydown','',50,{code,repeat:true});assert(!read().boost);
    send('keyup','',80,{code});send('keydown','',90,{code});assert(read().boost);
    send('blur','',100);send('keydown','',110,{code,repeat:true});assert(!read().boost);
  }
});
