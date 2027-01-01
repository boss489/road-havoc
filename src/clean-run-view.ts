import { CIRCUITS } from './circuits.ts';
import { project, sectorPoint } from './sector-geometry.ts';
import { rockAdvice, ROCK_WARNING } from './rockfall.ts';
import { courseArt } from './tour.ts';
import { faults, speedKmh, medal, medalGoal, nextSector, sectorProgress, sectors, type CleanRun, type Sector, type SectorRecords } from './clean-run.ts';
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
  shuttle:'셔틀보다 먼저 통과',gravel:'시속 280km 유지',jump:'점프 후 정밀 착지',slalom:'파란 문 3개 통과',magma:'낙석을 피하고 중앙 복귀',
  convoy:'오르막 연속 추월'
};
function goalText(s:Sector,records:SectorRecords){
  const best=records[s.id];
  if(!best)return '첫 완주 +'+s.reward+' CR';
  const target=medalGoal(s,best.time);
  return target?target.name+'까지 '+seconds(target.gap):'최고 '+seconds(best.time);
}

export function sectorShortcut(records:SectorRecords,retry?:string){
  const plan=nextSector(records,retry),s=plan.sector;
  const {cleared,gold,allGold}=sectorProgress(records);
  const finished=allGold&&!plan.retry;
  return `<div class="sector-shortcut">
    <button data-action="sectors" aria-haspopup="dialog">
      <img src="${courseArt(s.region)}" alt="">
      <b>구간 도전 ${cleared}/${sectors.length}${gold&&!finished?' · GOLD '+gold:''}</b>
      <strong>${finished?'전 구간 GOLD':s.title}</strong>
      ${finished||plan.retry?'':'<small>'+goalText(s,records)+'</small>'}
    </button>
    ${plan.retry?`<button data-action="retry-drive" data-sector="${s.id}" aria-label="${s.title} 처음부터 재도전">재도전</button>`:''}
  </div>`;
}

export function sectorMenu(track:Track,records:SectorRecords,selected:Sector,pace:boolean){
  const s=selected,best=records[s.id];
  const {medals,cleared,gold,allGold}=sectorProgress(records);
  // Keep the progression target visible while browsing or retrying another drive.
  const recommended=allGold?undefined:nextSector(records).sector;
  return `<div class="sector-banner" style="--poster:url('${new URL(courseArt(s.region),document.baseURI).href}')">
      <p>${CIRCUITS[s.region].name}<span>기본 VIPER GT · 무료</span></p><h2>${s.title}</h2>
      <div class="sector-options">
        <div class="sector-progress">
          완주 ${cleared}/${sectors.length} · <b>GOLD ${gold}</b>
          <div aria-hidden="true">${medals.map(m=>`<i class="${m??''}"></i>`).join('')}</div>
        </div>
        <button data-action="sector-pace" role="switch" aria-checked="${pace}" aria-label="최고 기록 비교">최고 기록 비교</button>
      </div>
    </div>
    <div class="sector-body">
      <div class="sector-list" role="group" aria-label="구간 선택">${sectors.map((entry,i)=>{
        const record=records[entry.id];
        return `<button data-action="sector-select" data-sector="${entry.id}" aria-pressed="${entry===s}">
          <img src="${courseArt(entry.region)}" alt="">
          ${entry===recommended?'<em>추천</em>':''}
          <strong><i>${String(i+1).padStart(2,'0')}</i> ${entry.title}</strong>
          <small>${record?medals[i]+' · '+seconds(record.time):entry.limit+'초 · +'+entry.reward+' CR'}</small>
        </button>`;
      }).join('')}</div>
      <div class="sector-route" aria-live="polite">${route(track,s)}
        <div><b>${best?goalText(s,records):skill[s.id]}</b><p>${s.hint}</p></div>
      </div>
      <div class="sector-targets"><span>GOLD <b>${s.gold}초</b></span><span>SILVER <b>${s.silver}초</b></span><span>제한 <b>${s.limit}초</b></span></div>
      <p class="sector-rules">${s.id==='magma'?'낙석·가드레일 접촉 시 실패 · 왼쪽 안전 차선 → 중앙 결승선':'차량·가드레일 접촉 시 실패 · BRAKE 또는 S로 정지'}</p>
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
  if(s.id==='convoy'){
    const road=r.track.at(distance),{side}=project(road,body),merge=run.trucksPassed===2;
    const min=merge?s.inner:-s.outer,max=merge?s.outer:-s.inner;
    aim(guide,side,-road.width/2,road.width/2,min,max,merge?'#71ffc8':'#37d9ff');
    if(merge)return '2/2 추월 · '+(side<min?'오른쪽 복귀 →':side>max?'← 안쪽으로':'초록 칸 유지');
    const cue=side>max?'← 왼쪽으로':side<min?'차선 복귀 →':'차선 유지';
    return run.trucksPassed+'/2 · '+cue+' · '+Math.max(0,run.passWindow(r)).toFixed(1)+'초';
  }
  if(s.id==='magma'){
    if(run.split){
      const side=project(r.track.at(distance),body).side;
      return side< -s.finishHalf?'회피 성공 · → 중앙 복귀':side>s.finishHalf?'회피 성공 · ← 중앙 복귀':'회피 성공 · 중앙 초록 결승선';
    }
    const site=r.rockfall!.sites[0];
    if(r.countdown>0)return '화산암 회피 · 왼쪽 차선 준비';
    if(site.remaining>ROCK_WARNING)return '직진 · 오른쪽 낙석까지 접근 중';
    const advice=rockAdvice(r.track,site,body,distance),side=project(r.track.at(distance),body).side;
    const safe=advice.clear&&side>=-s.safeOuter;
    guide.classList.toggle('rock-safe',safe);
    if(side< -s.safeOuter)return advice.text.replace(/ · .+$/,' · → 안전 차선');
    return advice.text;
  }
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
// Compare the two displayed clocks in hundredths, including when the
// second part cancels a lead at the split.
const gap=(value:number,reference:number)=>Math.round(value*100)-Math.round(reference*100);
function delta(cs:number,live=false){
  const sign=cs<0?'−':cs>0?'+':'±';
  const label=live?(cs<0?' 앞섬':cs>0?' 뒤짐':' 동일'):'';
  return `<strong class="pace-delta ${cs<0?'ahead':cs>0?'behind':''}">${sign}${seconds(Math.abs(cs)/100)}${label}</strong>`;
}
export function sectorHUD(r:Race,records:SectorRecords,pace:boolean){
  const run=r.cleanRun!,s=run.sector,best=records[s.id],wait=run.wait(r);
  const progress=s.id==='jump'?project(r.track.shortcut[14],r.player.body).along:r.player.progress;
  const distance=Math.max(0,Math.ceil((s.end-progress)/10));
  document.querySelector('#position')!.textContent=distance+' m';
  const guide=document.querySelector<HTMLElement>('#guide')!;
  const message=sectorGuide(r,wait,guide);
  if(guide.textContent!==message)guide.textContent=message;
  const hold=wait>0||s.id==='ice'&&!run.split||s.id==='jump'&&run.takeoff!==undefined&&!run.touchdown;
  const passed=s.id==='slalom'?run.gatesPassed===s.gates.length:s.id==='convoy'?run.trucksPassed===2:!!run.split;
  guide.classList.toggle('hold',hold);
  guide.classList.toggle('go',!hold&&(passed||s.id==='market'||s.id==='canal'));
  const clock=document.querySelector<HTMLElement>('#best-lap')!;
  // The HUD is rebuilt on start and resume. Only draw the target and the
  // measured split once each, without estimating pace between checkpoints.
  if(clock.dataset.split===String(run.split))return;
  clock.dataset.split=String(run.split);
  if(run.split){
    clock.innerHTML='SPLIT '+run.split.toFixed(2)+(pace&&best?' '+delta(gap(run.split,best.split),true):'');
  }else{
    clock.textContent=pace?(best?'중간 목표 '+seconds(best.split):'첫 기록 도전'):
      'BEST '+(best?best.time.toFixed(2):'--.--');
  }
}
function retryAdvice(run:CleanRun){
  const {sector:s,fault,gatesPassed,boostAt}=run;
  if(s.id==='convoy'){
    if(fault==='merge')return '두 대를 모두 앞질렀어요. 2/2가 뜨면 오른쪽을 짧게 눌러 흰 표시를 초록 칸에 맞추세요.';
    if(fault==='convoyLate')return '작업차가 파란 선에 닿기 전에 추월을 마치세요. 왼쪽 차선에서 NITRO를 써 보세요.';
    if(fault==='passLane'||fault==='truck')return '작업차와 나란히 달릴 때는 흰 표시를 왼쪽 파란 칸에 유지하세요.';
  }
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
const paceTips:Record<Sector['id'],[string,string]>={
  market:['초록불이 켜지면 바로 출발하세요.','교차로를 지난 뒤 곧게 달리세요.'],
  rail:['버스 왼쪽으로 곧게 달리세요.','우회전은 짧게 여러 번 나눠 보세요.'],
  canal:['초록불에 맞춰 브레이크를 떼세요.','오른쪽으로 살짝 돌고 바로 가속하세요.'],
  ice:['노란 칸 안에서 브레이크를 유지하세요.','정차가 끝나면 바로 니트로를 켜세요.'],
  shuttle:['왼쪽 커브 안쪽을 노리세요.','추월 뒤 왼쪽으로 짧게 조향하세요.'],
  gravel:['커브를 빠져나오며 니트로를 켜세요.','파란 선을 지나서도 가속하세요.'],
  jump:['파란 화살표에서 니트로를 켜세요.','착지 후 핸들을 곧게 유지하세요.'],
  slalom:['두 번째 문을 향해 미리 방향을 바꾸세요.','세 번째 문을 지나 니트로를 켜세요.'],
  magma:['낙하 전에 왼쪽 안전 차선으로 이동하세요.','낙석 직후 중앙 결승선으로 복귀하세요.'],
  convoy:['왼쪽 차선에 들어서면 니트로를 켜세요.','두 번째 작업차를 지나면 바로 오른쪽으로 돌아오세요.']
};
type SectorBest=SectorRecords[Sector['id']];
function paceSummary({sector,split,time}:CleanRun,previous:SectorBest){
  if(!previous)return '<p class="sector-advice">다시 도전하면 이번 기록과 비교해요.</p>';
  const first=gap(split,previous.split),finish=gap(time,previous.time),last=finish-first;
  let tip='전반과 후반 기록이 모두 같아요.';
  if(first>0||last>0){
    tip=first>=last?'전반 · '+paceTips[sector.id][0]:'후반 · '+paceTips[sector.id][1];
  }else if(finish<0){
    tip=first===last?'전반과 후반 모두 빨라졌어요.':
      (first<last?'전반':'후반')+'에서 '+seconds(-Math.min(first,last)/100)+' 줄였어요.';
  }
  return `<section class="sector-pace">
    <p>이전 최고 ${seconds(previous.time)} 대비　− 빠름 / + 느림</p>
    <div><span>중간 ${seconds(split)}${delta(first)}</span>
      <span>후반 ${seconds(time-split)}${delta(last)}</span>
      <span>결승 ${seconds(time)}${delta(finish)}</span></div>
    <p>${tip}</p>
  </section>`;
}
export function sectorResult(run:CleanRun,records:SectorRecords,previous:SectorBest,saved:boolean,pace:boolean){
  const {sector:s,fault,split,time}=run,best=records[s.id];
  const next=nextSector(records).sector;
  const offerNext=saved&&!fault&&next!==s&&(!records[next.id]||medalGoal(next,records[next.id]!.time));
  const target=best?medalGoal(s,best.time):undefined;
  const speed=s.id==='gravel'&&Number.isFinite(run.slowest)?'최저 '+run.slowest+' km/h':'';
  const braking=fault==='overshoot'||fault==='yield'||fault==='signal'
    ?run.brakeAt===undefined?'브레이크를 누르지 않았어요.':run.brakeAt<=0?'정차 지점을 지나 제동했어요.':'첫 제동 · '+(run.brakeAt/10).toFixed(1)+' m 전':'';
  const stats=s.id==='convoy'?'작업차 '+run.trucksPassed+' / 2 추월':run.touchdown?'착지 '+(run.touchdown.distance/10).toFixed(1)+' m · 체공 '+seconds(run.touchdown.air):
    s.id==='slalom'?'파란 문 '+run.gatesPassed+' / '+s.gates.length+' 통과':s.id==='magma'?(run.split?'낙석 회피 성공 · '+seconds(run.split):'낙석 미회피 · 기록 제외'):braking;
  const landing=run.touchdown&&s.id==='jump'&&(fault==='short'||fault==='long')
    ?' · '+(Math.ceil(Math.abs(run.touchdown.distance-(fault==='short'?s.split:s.zoneEnd)))/10).toFixed(1)+' m '+(fault==='short'?'부족':'초과'):'';
  const compare=pace&&saved&&!fault;
  const reward=!saved?'저장 실패 · 기록과 보상을 다시 저장하세요.':
    !previous?'첫 완주 +'+s.reward+' CR':
    time<previous.time?'최고 기록 경신 · '+seconds(previous.time-time)+' 단축':
    !compare?'최고 기록 '+seconds(previous.time):
    time===previous.time?'최고 기록과 동률':'최고 기록보다 '+seconds(time-previous.time)+' 느렸어요.';
  const advice=fault?retryAdvice(run):[
    compare&&previous?'':'중간 기록 '+seconds(split)+' · 최고 '+(best?seconds(best.time):'--'),
    speed,target?target.name+'까지 '+seconds(target.gap):''
  ].filter(Boolean).join(' · ');
  return `<main class="results-card sector-result${compare?' comparing':''}">
    <p class="eyebrow">${CIRCUITS[s.region].name} / ${s.name}</p>
    <h1>${fault?'다시 도전해 보세요':medal(s,time)+' · '+seconds(time)}</h1>
    <p class="sector-verdict" role="status">${fault?[faults[fault],speed].filter(Boolean).join(' · '):reward}</p>
    ${stats?`<p class="sector-stats">${stats}${landing}</p>`:''}
    ${advice?`<p class="sector-advice">${advice}</p>`:''}
    ${compare?paceSummary(run,previous):''}
    ${!saved?`<button class="primary" data-action="retry-sector-save">기록 다시 저장</button>`:''}
    <div class="result-actions">
      <button class="secondary" data-action="sectors">구간 선택</button>
      <button class="${offerNext?'secondary':'primary'}" data-action="restart">다시 도전</button>
      ${offerNext?`<button class="primary" data-action="sectors" data-sector="${next.id}">${records[next.id]?'메달 도전':'다음 구간'}</button>`:''}
    </div>
    <button class="text-button" data-action="home">홈으로</button>
  </main>`;
}
