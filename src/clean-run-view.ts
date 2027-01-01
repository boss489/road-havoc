import { CIRCUITS } from './circuits.ts';
import { project, sectorPoint } from './sector-geometry.ts';
import { courseArt } from './tour.ts';
import { faults, speedKmh, medal, medalGoal, nextSector, sectors, type CleanRun, type Sector, type SectorRecords } from './clean-run.ts';
import type { Race } from './race.ts';
import type { Track } from './track.ts';

const seconds=(t:number)=>t.toFixed(2)+'초';
function route(track:Track,s:Sector){
  const point=(d:number,full=false)=>{const p=full?track.at(d):sectorPoint(track,s,d);return [(p.x-1000)/47,(p.y-500)/47];};
  const line=(start:number,end:number,full=false)=>Array.from({length:101},(_,i)=>point(start+(end-start)*i/100,full).join(',')).join(' ');
  return `<svg viewBox="0 0 110 110" aria-label="${CIRCUITS[s.region].name} 도전 구간" role="img">
    <polyline fill="none" stroke="#587387" stroke-width="4" points="${line(0,track.length,true)}"/>
    <polyline fill="none" stroke="#62ffda" stroke-width="6" points="${line(s.start,s.end)}"/>
    ${[s.start,s.split,s.end].map((d,i)=>{const [x,y]=point(d);
      return `<circle cx="${x}" cy="${y}" r="5" fill="${['#ff874b',s.id==='ice'||s.id==='jump'?'#ffce41':'#36cdff','#fff'][i]}" stroke="#0b1a22" stroke-width="2"/>`;}).join('')}
    </svg>`;
}
const skill:Record<Sector['id'],string>={
  market:'버스에 양보하기',rail:'추월 후 우회전',canal:'신호에 맞춰 정차',ice:'노란 칸에 멈추기',
  shuttle:'셔틀보다 먼저 통과',gravel:'시속 280km 유지',jump:'점프 후 정밀 착지',slalom:'파란 문 3개 통과'
};
function goalText(s:Sector,records:SectorRecords){
  const best=records[s.id];
  if(!best)return '첫 완주 +'+s.reward+' CR';
  const target=medalGoal(s,best.time);
  return target?target.name+'까지 '+seconds(target.gap):'최고 '+seconds(best.time);
}

export function sectorShortcut(records:SectorRecords,retry?:string){
  const plan=nextSector(records,retry),s=plan.sector;
  return `<div class="sector-shortcut">
    <button data-action="sectors" aria-haspopup="dialog">
      <img src="${courseArt(s.region)}" alt="">
      <b>구간 도전 ${Object.keys(records).length}/${sectors.length}</b>
      <strong>${s.title}</strong>
      <small>${goalText(s,records)}</small>
    </button>
    ${plan.retry?`<button data-action="retry-drive" data-sector="${s.id}" aria-label="${s.title} 처음부터 재도전">재도전</button>`:''}
  </div>`;
}

export function sectorMenu(track:Track,records:SectorRecords,selected:Sector){
  const s=selected,best=records[s.id];
  return `<div class="sector-banner" style="--poster:url('${new URL(courseArt(s.region),document.baseURI).href}')">
      <p>${CIRCUITS[s.region].name} · ${Object.keys(records).length}/${sectors.length} 완주</p><h2>${s.title}</h2>
      <span>기본 VIPER GT · 무료 도전</span>
    </div>
    <div class="sector-body">
      <div class="sector-list" role="group" aria-label="구간 선택">${sectors.map((entry,i)=>{
        const record=records[entry.id];
        return `<button data-action="sector-select" data-sector="${entry.id}" aria-pressed="${entry===s}">
          <img src="${courseArt(entry.region)}" alt="">
          <strong><i>0${i+1}</i> ${entry.title}</strong>
          <small>${record?medal(entry,record.time)+' · '+seconds(record.time):entry.limit+'초 · +'+entry.reward+' CR'}</small>
        </button>`;
      }).join('')}</div>
      <div class="sector-route" aria-live="polite">${route(track,s)}
        <div><b>${best?goalText(s,records):skill[s.id]}</b><p>${s.hint}</p></div>
      </div>
      <div class="sector-targets"><span>GOLD <b>${s.gold}초</b></span><span>SILVER <b>${s.silver}초</b></span><span>제한 <b>${s.limit}초</b></span></div>
      <p class="sector-rules">차량·가드레일 접촉 시 실패 · BRAKE 또는 S로 정지</p>
      <button class="primary" data-action="sector-start" data-sector="${s.id}">${s.title} 출발  →  ${best?'최고 '+seconds(best.time):'+'+s.reward+' CR'}</button>
    </div>`;
}

// The pointer tracks distance on the approach and in flight, then the
// position of the car between the lane boundaries on exit and in slalom.
export function aim(guide:HTMLElement,value:number,min:number,max:number,from:number,to:number,color:string){
  const percent=(n:number)=>Math.max(0,Math.min(100,100*(n-min)/(max-min)))+'%';
  guide.classList.add('aim');
  guide.style.setProperty('--unit',String(Math.max(0,Math.min(1,(value-min)/(max-min)))));
  guide.style.setProperty('--from',percent(from));
  guide.style.setProperty('--to',percent(to));
  guide.style.setProperty('--target',color);
}
function sectorGuide(r:Race,wait:number,guide:HTMLElement){
  const run=r.cleanRun!,{sector:s}=run,{body,s:distance,input}=r.player;
  if(s.id==='jump'){
    const ramp=r.track.shortcut[14],{along,side}=project(ramp,body);
    if(run.touchdown){
      aim(guide,side,-ramp.width/2,ramp.width/2,-s.halfWidth,s.halfWidth,'#59ffb6');
      return '착지 '+(run.touchdown.distance/10).toFixed(1)+' m · 흰 선 안으로!';
    }
    if(run.takeoff!==undefined){
      aim(guide,along,0,700,s.split,s.zoneEnd,'#ffce41');
      return '체공 중 · '+Math.max(0,along/10).toFixed(1)+' m / 목표 56~62 m';
    }
    aim(guide,along,s.start,0,s.boostStart,s.boostEnd,'#37d9ff');
    const gap=Math.max(0,Math.ceil(-along/10));
    if(body.boosting)return 'NITRO 발동 · 점프대까지 '+gap+' m';
    if(along<s.boostStart-15)return '직진 · 파란 구간에서 NITRO';
    if(along<=s.boostEnd)return '지금 NITRO · 직진!';
    return '이륙 직후 NITRO · 점프대까지 '+gap+' m';
  }
  if(s.id==='slalom'){
    const gate=s.gates[run.gatesPassed];
    if(!gate){
      guide.classList.remove('aim');
      return '3/3 통과 · 오른쪽 커브!';
    }
    const road=r.track.at(distance),side=project(road,body).side;
    const target=gate.side<0?'◀ 왼쪽':'오른쪽 ▶';
    aim(guide,side,-road.width/2,road.width/2,gate.side<0?-s.outer:s.inner,gate.side<0?-s.inner:s.outer,'#37d9ff');
    const gap=Math.max(0,Math.ceil(-project(r.track.at(gate.s),body).along/10));
    return (run.gatesPassed+1)+'/3 · '+target+' '+gap+' m · 다음 '+(gate.side<0?'↗':'↖');
  }
  if(s.id==='ice'){
    if(run.split)return '정차 완료 · 출발!';
    if(run.stopped>0)return 'BRAKE 유지 · '+(Math.ceil((s.hold-run.stopped)*10)/10).toFixed(1)+'초';
    const gap=s.split-distance;
    if(input.brake||input.drift){
      if(body.forwardSpeed<2&&gap>0)return '조금 더 전진 · '+Math.ceil(gap/10)+' m';
      return 'BRAKE 유지 · 완전히 멈추세요';
    }
    // Stock ice deceleration plus drag. Cue once a stop near the front
    // of the box is possible, leaving the rest for reaction time.
    return gap<=body.forwardSpeed**2/520?'지금 BRAKE · 노란 칸에 정차':'빙판 · 정차 구역까지 '+Math.ceil(gap/10)+' m';
  }
  if(s.id==='shuttle')return run.split?'추월 성공 · 왼쪽 커브':
    '왼쪽으로 추월 · '+Math.max(0,run.passWindow(r)).toFixed(1)+'초 안에 파란 선 통과';
  if(s.id==='gravel'){
    if(run.split)return '속도 유지 · '+speedKmh(r)+' / '+s.minSpeed+' km/h';
    if(distance<5210)return '흙길 직진 · 오른쪽 커브 준비';
    if(distance<5740)return '오른쪽으로 · 자갈길 진입';
    return 'NITRO · 파란 선에서 '+s.minSpeed+' km/h 이상';
  }
  if(r.countdown>0)return s.title+' · 충돌 없이 완주';
  if(s.id==='rail')return run.split?'통과!  ↱ 오른쪽 커브':'직진 · 버스 왼쪽 파란 선';
  if(wait<=0)return run.split?'안전 통과 · 결승선까지!':'통행 가능 · 출발!';
  const speed=Math.max(0,body.forwardSpeed),remaining=run.stopLine(r)!-distance;
  // Approximate wet braking distance plus a reaction window and line clearance.
  const brake=remaining<speed*speed/660+speed*.7+100;
  const cue=input.brake||input.drift?'정지 유지':brake?'지금 BRAKE':s.id==='market'?'버스 먼저':'↱ 우회전 후 정지';
  return `${cue} · ${(Math.ceil(wait*10)/10).toFixed(1)}초 후 통행`;
}
export function sectorHUD(r:Race,records:SectorRecords){
  const run=r.cleanRun!,s=run.sector,best=records[s.id],wait=run.wait(r);
  const progress=s.id==='jump'?project(r.track.shortcut[14],r.player.body).along:r.player.progress;
  const distance=Math.max(0,Math.ceil((s.end-progress)/10));
  document.querySelector('#position')!.textContent=distance+' m';
  const guide=document.querySelector<HTMLElement>('#guide')!;
  const message=sectorGuide(r,wait,guide);
  if(guide.textContent!==message)guide.textContent=message;
  const hold=wait>0||s.id==='ice'&&!run.split||s.id==='jump'&&run.takeoff!==undefined&&!run.touchdown;
  const passed=s.id==='slalom'?run.gatesPassed===s.gates.length:!!run.split;
  guide.classList.toggle('hold',hold);
  guide.classList.toggle('go',!hold&&(passed||s.id==='market'||s.id==='canal'));
  const gap=run.split-(best?.split??0);
  document.querySelector('#best-lap')!.textContent=run.split?
    'SPLIT '+run.split.toFixed(2)+(best?'  '+(gap>0?'+':'')+gap.toFixed(2):''):
    'BEST '+(best?best.time.toFixed(2):'--.--');
}
function retryAdvice(run:CleanRun){
  const {sector:s,fault,gatesPassed,boostAt}=run;
  if(s.id==='slalom'&&fault==='gate'){
    const side=s.gates[gatesPassed].side<0?'왼쪽':'오른쪽';
    if(run.gateCorrection!==undefined){
      const correction=run.gateCorrection;
      const distance=Math.ceil(Math.abs(correction))/10;
      return (gatesPassed+1)+'번 문은 '+side+'에 있어요. 통과 지점에서 '+(correction<0?'왼쪽':'오른쪽')+'으로 '+distance.toFixed(1)+' m 더 움직이세요.';
    }
    return (gatesPassed+1)+'번 문은 '+side+'에 있어요. 차의 중심을 파란 선에 맞추세요.';
  }
  if(s.id==='jump'){
    if(fault==='exit')return '착지하면 핸들을 곧게 유지하세요. 결승선까지 흰 선 사이로 달려야 해요.';
    if(fault==='edge')return '점프대에 올라가기 전에 차를 중앙에 맞추고 곧게 뛰세요.';
    if(fault==='short'&&boostAt!==undefined&&boostAt<s.boostStart)return 'NITRO를 너무 일찍 켰어요. 파란 화살표에 닿을 때까지 기다리세요.';
    if(fault==='long'&&boostAt!==undefined&&boostAt>s.boostEnd&&boostAt<0)return '점프대 직전보다 조금 일찍, 파란 화살표에서 NITRO를 켜세요.';
  }
  return s.hint;
}
export function sectorResult(run:CleanRun,records:SectorRecords,previous:number,saved:boolean){
  const {sector:s,fault,split,time}=run,best=records[s.id];
  const next=nextSector(records).sector;
  const offerNext=saved&&!fault&&next!==s&&(!records[next.id]||medalGoal(next,records[next.id]!.time));
  const target=best?medalGoal(s,best.time):undefined;
  const speed=s.id==='gravel'&&Number.isFinite(run.slowest)?' · 최저 '+run.slowest+' km/h':'';
  const braking=fault==='overshoot'||fault==='yield'||fault==='signal'
    ?run.brakeAt===undefined?'브레이크를 누르지 않았어요.':run.brakeAt<=0?'정차 지점을 지나 제동했어요.':'첫 제동 · '+(run.brakeAt/10).toFixed(1)+' m 전':'';
  const stats=run.touchdown?'착지 '+(run.touchdown.distance/10).toFixed(1)+' m · 체공 '+seconds(run.touchdown.air):
    s.id==='slalom'?'파란 문 '+run.gatesPassed+' / '+s.gates.length+' 통과':braking;
  const landing=run.touchdown&&s.id==='jump'&&(fault==='short'||fault==='long')
    ?' · '+(Math.ceil(Math.abs(run.touchdown.distance-(fault==='short'?s.split:s.zoneEnd)))/10).toFixed(1)+' m '+(fault==='short'?'부족':'초과'):'';
  const reward=!saved?'저장 실패 · 기록과 보상을 다시 저장하세요.':
    !previous?'첫 완주 +'+s.reward+' CR':time<previous?'최고 기록 경신 · '+seconds(previous-time)+' 단축':'최고 기록 '+seconds(previous);
  return `<main class="results-card sector-result">
    <p class="eyebrow">${CIRCUITS[s.region].name} / ${s.name}</p>
    <h1>${fault?'다시 도전해 보세요':medal(s,time)+' · '+seconds(time)}</h1>
    <p class="sector-verdict" role="status">${fault?faults[fault]+speed:reward}</p>
    ${stats?`<p class="sector-stats">${stats}${landing}</p>`:''}
    <p class="sector-advice">${fault?retryAdvice(run):'중간 기록 '+seconds(split)+' · 최고 '+(best?seconds(best.time):'--')+speed+(target?' · '+target.name+'까지 '+seconds(target.gap):'')}</p>
    ${!saved?`<button class="primary" data-action="retry-sector-save">기록 다시 저장</button>`:''}
    <div class="result-actions">
      <button class="secondary" data-action="sectors">구간 선택</button>
      <button class="${offerNext?'secondary':'primary'}" data-action="restart">다시 도전</button>
      ${offerNext?`<button class="primary" data-action="sectors" data-sector="${next.id}">${records[next.id]?'메달 도전':'다음 구간'}</button>`:''}
    </div>
    <button class="text-button" data-action="home">홈으로</button>
  </main>`;
}
