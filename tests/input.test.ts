import test from 'node:test';
import assert from 'node:assert/strict';
import {Controls} from '../src/input.ts';
import {defaults} from '../src/storage.ts';

function setup(t:any){
  const previous={window:globalThis.window,document:globalThis.document},listeners=new Map<string,Function[]>();
  const listen=(name:string,fn:Function)=>listeners.set(name,[...(listeners.get(name)||[]),fn]);
  const buttons=new Map(['left','right','drift','boost','throttle','steer','item'].map(action=>{
    const classes=new Set<string>();const button={dataset:{control:action},classes,clientWidth:100,closest:()=>button,setPointerCapture(){},querySelector:()=>null,setAttribute(){},classList:{toggle:(name:string,on:boolean)=>on?classes.add(name):classes.delete(name),remove:(...names:string[])=>names.forEach(name=>classes.delete(name))}};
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

test('primary presses respond immediately and a long hold never arms a double tap',t=>{
  const {send,read}=setup(t);
  for(const [action,field] of [['boost','boost'],['drift','drift']]){
    send('pointerdown',action,1000);assert.equal(read()[field],true);
    send('pointerup',action,2000);send('pointerdown',action,2050);const input=read();assert.equal(input[field],true);assert(!input.item&&!input.brake);
    send('pointerup',action,2600);
  }
});
test('two short nitro taps emit one item pulse, with no boost on the second press',t=>{
  const {send,read,buttons,controls}=setup(t);
  for(const pointerType of ['touch','mouse']){
    controls.clear();send('pointerdown','boost',100,{pointerType});assert(read().boost);send('pointerup','boost',150,{pointerType});
    send('pointerdown','boost',250,{pointerId:2,pointerType});const input=read();assert(input.item&&!input.boost);assert(!read().item);
    assert(buttons.get('boost')!.classes.has('secondary-pressed'));
    send('pointermove','boost',270,{pointerId:2,pointerType});assert(!read().boost&&!read().item);
    send('pointerup','boost',280,{pointerId:2,pointerType});assert.equal(buttons.get('boost')!.classes.size,0);
  }
});
test('Dedicated item button keeps steering and excludes the double nitro gesture',t=>{
  const {controls,read,send}=setup(t);controls.itemButton=true;
  send('pointerdown','right',0,{pointerId:7});
  send('pointerdown','boost',10);send('pointerup','boost',30);send('pointerdown','boost',100);
  const nitro=read();assert(nitro.boost&&!nitro.item);
  send('pointerup','boost',130);send('pointerdown','item',140);
  const use=read();assert(use.item&&!use.boost&&use.steer===1);assert(!read().item);
});
test('second drift press brakes until released while another finger keeps steering',t=>{
  const {send,read}=setup(t);send('pointerdown','left',0,{pointerId:7});send('pointerdown','drift',10);send('pointerup','drift',60);
  send('pointerdown','drift',140,{pointerId:2});send('pointermove','drift',160,{pointerId:2,clientX:22});
  const input=read();assert(input.brake&&!input.drift);assert.equal(input.throttle,-1);assert.equal(input.steer,-1);
  send('pointerup','drift',900,{pointerId:2});assert(!read().brake);assert.equal(read().throttle,1);assert.equal(read().steer,-1);
});
test('slow taps, sliding, cancellation and switching buttons cannot fire a secondary action',t=>{
  const {send,read,controls}=setup(t);
  for(const mode of ['slow','slide','cancel','lost','switch','pointer-type']){
    controls.clear();send('pointerdown','boost',100);
    if(mode==='slide')send('pointermove','boost',120,{clientX:40});
    send(mode==='cancel'?'pointercancel':mode==='lost'?'lostpointercapture':'pointerup','boost',150);
    if(mode==='switch'){send('pointerdown','drift',170);send('pointerup','drift',190);}
    send('pointerdown','boost',mode==='slow'?431:250,{pointerType:mode==='pointer-type'?'mouse':'touch'});
    const input=read();assert(input.boost&&!input.item&&!input.brake,mode);
  }
});
test('two fingers on one button do not count as two taps or release each other',t=>{
  const {send,read}=setup(t);send('pointerdown','boost',100);send('pointerdown','boost',120,{pointerId:2});assert(read().boost&&!read().item);
  send('pointerup','boost',150);assert(read().boost);send('pointerup','boost',170,{pointerId:2});assert(!read().boost);
  send('pointerdown','boost',200);assert(read().boost&&!read().item);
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
