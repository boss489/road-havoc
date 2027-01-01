import { CIRCUITS } from './circuits.ts';
import { courseArt } from './tour.ts';
import { faults, speedKmh, medal, sectors, type CleanRun, type Sector, type SectorRecords } from './clean-run.ts';
import type { Race } from './race.ts';
import type { Track } from './track.ts';

const seconds=(t:number)=>t.toFixed(2)+'초';
function route(track:Track,s:Sector){
  const point=(d:number)=>{const p=track.at(d);return [(p.x-1000)/47,(p.y-500)/47];};
  const line=(start:number,end:number)=>Array.from({length:101},(_,i)=>point(start+(end-start)*i/100).join(',')).join(' ');
  return `<svg viewBox="0 0 110 110" aria-label="${CIRCUITS[s.region].name} 도전 구간" role="img">
    <polyline fill="none" stroke="#587387" stroke-width="4" points="${line(0,track.length)}"/>
    <polyline fill="none" stroke="#62ffda" stroke-width="6" points="${line(s.start,s.end)}"/>
    ${[s.start,s.split,s.end].map((d,i)=>{const [x,y]=point(d);
      return `<circle cx="${x}" cy="${y}" r="5" fill="${['#ff874b',s.id==='ice'?'#ffce41':'#36cdff','#fff'][i]}" stroke="#0b1a22" stroke-width="2"/>`;}).join('')}
    </svg>`;
}
export function sectorMenu(track:Track,records:SectorRecords,selected:Sector){
  const s=selected,best=records[s.id];
  return `<div class="sector-banner" style="--poster:url('${new URL(courseArt(s.region),document.baseURI).href}')">
      <p>${CIRCUITS[s.region].name} / ${Object.keys(records).length} OF ${sectors.length}</p><h2>CLEAN RUN</h2>
      <span>기본 VIPER GT · 무료 도전</span>
    </div>
    <div class="sector-body">
      <div class="sector-list">${sectors.map((entry,i)=>{
        const record=records[entry.id];
        return `<button data-action="sector-select" data-sector="${entry.id}" aria-pressed="${entry===s}">
          <small>0${i+1} / ${record?medal(entry,record.time):entry.limit+'초'}</small>
          <strong>${entry.title}</strong><span>${record?seconds(record.time):'첫 완주 +'+entry.reward+' CR'}</span></button>`;
      }).join('')}</div>
      <div class="sector-route">${route(track,s)}
        <div><b>${s.name}</b><p>${s.hint}</p></div>
      </div>
      <div class="sector-targets"><span>GOLD <b>${s.gold}초</b></span><span>SILVER <b>${s.silver}초</b></span><span>제한 <b>${s.limit}초</b></span></div>
      <p class="sector-rules">차량·가드레일 접촉 시 실패 · BRAKE 또는 S로 정지</p>
      <button class="primary" data-action="sector-start" data-sector="${s.id}">${s.title} 출발  →  ${best?'최고 '+seconds(best.time):'+'+s.reward+' CR'}</button>
    </div>`;
}

function sectorGuide(r:Race,wait:number){
  const run=r.cleanRun!,{sector:s}=run,{body,s:distance,input}=r.player;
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
  const distance=Math.max(0,Math.ceil((s.end-r.player.progress)/10));
  document.querySelector('#position')!.textContent=distance+' m';
  const guide=document.querySelector<HTMLElement>('#guide')!;
  const message=sectorGuide(r,wait);
  if(guide.textContent!==message)guide.textContent=message;
  const hold=wait>0||s.id==='ice'&&!run.split;
  guide.classList.toggle('hold',hold);
  guide.classList.toggle('go',!hold&&(!!run.split||s.id==='market'||s.id==='canal'));
  const gap=run.split-(best?.split??0);
  document.querySelector('#best-lap')!.textContent=run.split?
    'SPLIT '+run.split.toFixed(2)+(best?'  '+(gap>0?'+':'')+gap.toFixed(2):''):
    'BEST '+(best?best.time.toFixed(2):'--.--');
}
export function sectorResult(run:CleanRun,records:SectorRecords,previous:number,saved:boolean){
  const {sector:s,fault,split,time}=run,best=records[s.id];
  const next=sectors[sectors.indexOf(s)+1];
  const speed=s.id==='gravel'&&Number.isFinite(run.slowest)?' · 최저 '+run.slowest+' km/h':'';
  const reward=!saved?'저장 실패 · 기록과 보상을 다시 저장하세요.':
    !previous?'첫 완주 +'+s.reward+' CR':time<previous?'최고 기록 경신 · '+seconds(previous-time)+' 단축':'최고 기록 '+seconds(previous);
  return `<main class="results-card sector-result">
    <p class="eyebrow">${CIRCUITS[s.region].name} / ${s.name}</p>
    <h1>${fault?'다시 도전해 보세요':medal(s,time)+' · '+seconds(time)}</h1>
    <p class="sector-verdict" role="status">${fault?faults[fault]+speed:reward}</p>
    <p class="sector-advice">${fault?s.hint:'중간 기록 '+seconds(split)+' · 최고 '+(best?seconds(best.time):'--')+speed}</p>
    ${!saved?`<button class="primary" data-action="retry-sector-save">기록 다시 저장</button>`:''}
    <div class="result-actions">
      <button class="secondary" data-action="sectors">구간 선택</button>
      <button class="${fault||!next?'primary':'secondary'}" data-action="restart">다시 도전</button>
      ${!fault&&next?`<button class="primary" data-action="sectors" data-sector="${next.id}">다음 구간</button>`:''}
    </div>
    <button class="text-button" data-action="home">홈으로</button>
  </main>`;
}
