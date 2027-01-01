import { CIRCUITS } from './circuits.ts';
import { faults, speedKmh } from './clean-run.ts';
import { aim } from './clean-run-view.ts';
import { project } from './sector-geometry.ts';
import { courseArt } from './tour.ts';
import { cupReward, legPoints, nextDouble, onTarget, stages, total, type Cup, type Leg, type RallyRun, type Stage } from './rally.ts';
import type { Race } from './race.ts';

const seconds=(t:number)=>t.toFixed(2)+'초';
function difference(time:number,previous:number){
  const delta=Math.round(time*100)-Math.round(previous*100);
  return delta?(delta>0?'+':'−')+seconds(Math.abs(delta)/100):'';
}
const score=(legs:Leg[])=>{
  const {points,time}=total(legs);
  return points+'점 · '+seconds(time);
};
const reading=(s:Stage,n:number)=>s.id==='apex'?
  (n<0?'왼쪽 ':n>0?'오른쪽 ':'중앙 ')+(Math.abs(n)/10).toFixed(1)+' m':n+' km/h';

function standings(legs:Leg[],best:Leg[]){
  return `<ol class="cup-board">${stages.map((s,i)=>{
    const l=legs[i],next=i===legs.length;
    const gap=l&&best[i]?difference(l.time,best[i].time):'';
    return `<li ${next?'aria-current="step"':''}>
      <img src="${courseArt(s.region)}" alt="">
      <div><b>0${i+1}　${s.title}</b>
        <small>${l?'중간 '+seconds(l.split)+' · '+seconds(l.time)+(gap?' · '+gap:''):s.target+' · '+s.pace+'초'}</small></div>
      <strong>${l?(l.double?'×2　':'')+legPoints(l)+'점':next?'NEXT':best[i]?'기준 '+legPoints(best[i])+'점':'—'}</strong>
    </li>`;
  }).join('')}</ol>`;
}

function startOptions(cup:Cup){
  const i=cup.current.length,s=stages[i],double=nextDouble(cup.current);
  const prompt=double==='choice'?'한 경기만 점수가 2배예요.':double==='forced'?'마지막 경기는 자동으로 2배예요.':'2배 점수를 이미 받았어요.';
  return `<div class="cup-plan">
    <b>${i+1}차전 · ${CIRCUITS[s.region].name} · 제한 ${s.limit}초</b>
    <p>${s.hint}</p><p>완주 10점 · ${s.target} +6점 · ${s.pace}초 이내 +4점</p>
    <p>${prompt} 완주할 때마다 저장해요.</p>
    <div class="cup-actions">
      ${double==='forced'?'':`<button class="primary" data-action="cup-start">${i+1}차전 출발</button>`}
      ${double==='used'?'':`<button class="secondary" data-action="cup-double">${i+1}차전 2배 출발</button>`}
    </div>
  </div>`;
}

interface Recap {run:RallyRun;before:Cup;saved:boolean}
function verdict({run,saved}:Recap){
  const {sector:s,fault,split,time}=run;
  if(!saved)return '저장 실패 · 다시 저장하면 이번 기록이 반영됩니다.';
  if(fault)return fault==='radar'?'속도 조건 실패 · '+reading(s,run.reading):faults[fault];
  const bonus=onTarget(s,run.reading);
  return `${s.title} ${seconds(time)} · ${reading(s,run.reading)} ${bonus?'+6점':''}
    ${time<=s.pace?' · 시간 +4점':''} ${run.double?' · 2배':''} <br>중간 ${seconds(split)} · 이번 경기 +${legPoints(run.result!)}점`;
}

export function cupCard(cup:Cup,recap?:Recap){
  const run=recap?.run;
  const complete=recap?.saved&&run?.result&&cup.current.length===0;
  const legs=complete?[...recap.before.current,run.result!]:cup.current;
  const prior=recap?.before.best??cup.best;
  const reward=!prior.length?`첫 3연전 완주 +${cupReward} CR`:'최고 '+score(cup.best);
  const heading=complete?'랠리 컵 완주':recap&&!recap.saved?'기록 저장 실패':run?.fault?'다시 도전하세요':recap?.saved?'다음 경기로':cup.current.length?'랠리 컵 이어하기':'랠리 컵';
  const banner=stages[Math.min(legs.length,stages.length-1)];
  const retry=recap&&(!recap.saved||run?.fault);
  const record=!prior.length?'첫 완주 보상을 받았어요.':score(prior)!==score(cup.best)?'최고 기록을 경신했어요.':'';
  return `<div class="cup-card">
    <div class="cup-top" style="--poster:url('${new URL(courseArt(banner.region),document.baseURI).href}')">
      <small>SPRINT CUP　/　무료 3연전 · 기본 VIPER GT</small>
      <h2>${heading}</h2>
      <strong>합계 ${score(legs)}</strong> <span>${reward}</span>
    </div>
    <div class="cup-body">
      ${recap?`<div class="cup-recap" role="status">${verdict(recap)}</div>`:''}
      ${standings(legs,prior)}
      ${complete?`<p>${record} 동점이면 합계 시간이 짧을수록 유리해요.</p>
        <button class="primary" data-action="cup">새 3연전 도전</button>`:
        retry?`<p>${run!.sector.hint} 이전 경기 기록은 그대로예요.</p>
        <button class="primary" data-action="${recap!.saved?'restart':'cup-save'}">${recap!.saved?run!.sector.title+(run!.double?' 2배':'')+' 재도전':'기록 다시 저장'}</button>`:startOptions(cup)}
      ${recap?'<button class="text-button" data-action="home">홈으로</button>':''}
    </div>
  </div>`;
}

export function rallyHUD(r:Race,cup:Cup){
  const run=r.rally!,s=run.sector,p=r.player;
  const guide=document.querySelector<HTMLElement>('#guide')!;
  const remaining=Math.max(0,Math.ceil((s.split-p.s)/10));
  const speed=speedKmh(r),best=cup.best[cup.current.length];
  const gap=run.split&&best?difference(run.split,best.split):'';
  document.querySelector('#position')!.textContent=Math.max(0,Math.ceil((s.end-p.s)/10))+' m';
  document.querySelector('#best-lap')!.textContent=run.split?'SPLIT '+run.split.toFixed(2)+' '+gap:
    'CUP '+(cup.current.length+1)+'/3'+(run.double?' ×2':'')+' · '+total(cup.current).points+' PT';
  if(run.split){
    guide.classList.remove('aim','hold');
    guide.classList.add('go');
    guide.textContent=reading(s,run.reading)+(onTarget(s,run.reading)?' +6점':'')+' · '+(s.id==='apex'?'커브 탈출!':'결승까지 가속!');
    return;
  }
  let cue:string;
  if(s.id==='apex'){
    // Show where the current velocity would cross the gate, so a player
    // can release steering before reaching the painted rectangle.
    const gate=r.track.at(s.split),{side,along}=project(gate,p.body);
    const {vx,vy}=p.body,c=Math.cos(gate.heading),sin=Math.sin(gate.heading);
    const lateral=vy*c-vx*sin,forward=vx*c+vy*sin;
    const projected=forward>1?side-along*lateral/forward:side;
    aim(guide,projected,-gate.width/2,gate.width/2,s.min,s.max,'#67ffca');
    cue=remaining>65?'우회전 준비':projected<s.min?'오른쪽 ▶':projected>s.max?'◀ 왼쪽':'조향 풀기';
  }else{
    aim(guide,speed,0,450,s.min,s.max,s.id==='dock'?'#ffbf41':'#37d9ff');
    const brake=s.id==='dock'&&remaining<=47&&speed>155;
    guide.classList.toggle('hold',brake);
    cue=s.id==='dock'?(brake?'지금 BRAKE':p.input.brake?'브레이크 떼기':'200 이하'):
      p.body.boosting?'가속 중':remaining<=82?'지금 NITRO':'280 이상';
  }
  guide.textContent=cue+' · '+remaining+' m · '+s.target;
}
