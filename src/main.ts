import './style.css';
import './menu.css';
import './clean-run.css';
import './garage.css';
import './rally.css';
import { cupCard, rallyHUD } from './rally-view.ts';
import { stages, nextDouble, recordLeg, total } from './rally.ts';
import { collection, comparisonView } from './garage-view.ts';
import {offlineDialog, offlineAction, setupOffline, showOfflineStatus} from './offline.ts';
import { speedKmh, sectors, recordSector, nextSector } from './clean-run.ts';
import { sectorPoint } from './sector-geometry.ts';
import { sectorMenu, sectorShortcut, sectorHUD, sectorResult } from './clean-run-view.ts';
import { mountCourses, raceCourses, tourView } from './tour.ts';
import {surfaces,slopeAt,surfaceList,elevation} from './terrain.ts';
import {roadCue} from './road-feedback.ts';
import { CARS, ITEMS, ITEM_LABELS, PARTS, PART_LABELS, clamp, emptyUpgrades, upgradeCost, type Mode, type Part } from './data.ts';
import { OnlineRoom } from './multiplayer.ts';
import { Controls } from './input.ts';
import { neutralInput } from './physics.ts';
import { Race, type Result } from './race.ts';
import { rivalHUD, rivalSummary } from './rival-view.ts';
import { RoadScene } from './scene.ts';
import { prepareCars } from './models.ts';
import { defaults, loadProfile, saveProfile, loadGhost, saveGhost, storageWarning, storageBackend, recoveryProfile, awardRace, bossPrize, nextTour, regionUnlocked, bossUnlocked, tourPoints, type Profile } from './storage.ts';
import { Track } from './track.ts';
import { hasCrosswalk } from './patrol.ts';
import { hasRoadJunctions,hasTraffic,junctions } from './traffic.ts';
import {laneAdvice,crossingAdvice} from './traffic-advice.ts';
import { ROCK_WARNING, rockAdvice } from './rockfall.ts';
import { CIRCUITS, DIFFICULTY_LABELS, MAGMA_RIFT, TOUR_COUNT } from './circuits.ts';
import { goals, harborEntry, harborExit } from './sunset.ts';
import { sound } from './audio.ts';
import { itemColor, itemIcon } from './item-art.ts';
import { availableContracts, appearance, claimContract, CONTRACTS, contractById, equipStyle, grantMockPurchase, MockStyleBilling, regionContracts, redeemStyle, styleById, progress as clubProgress } from './club.ts';
import { renderClubContent, type ClubTab } from './club-view.ts';
import {exportBackup,parseBackup,BACKUP_LIMIT,type SaveBackup} from './save-backup.ts';

const ui=document.querySelector<HTMLDivElement>('#ui')!;
const icons:Record<string,string>={download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',flag:'M4 21V3m0 1c5-5 10 5 16 0v10c-6 5-11-5-16 0',bolt:'M13 2 4 14h7l-1 8 10-13h-7l1-7Z',garage:'m2 10 10-7 10 7M4 9v12h16V9M8 21v-8h8v8m-8-4h8',tune:'M5 3v18m7-18v18m7-18v18M2 8h6m1 8h6m1-10h6',gear:'m9 3-1 3-3 1-2 3 2 3 1 3 3 1 1 3h4l1-3 3-1 1-3 2-3-2-3-3-1-1-3h-4ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',cup:'M7 3h10v7a5 5 0 0 1-10 0V3Zm0 2H3v4a4 4 0 0 0 4 4m10-8h4v4a4 4 0 0 1-4 4m-5 2v6m-5 0h10',arrow:'M4 12h16m-6-6 6 6-6 6',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',back:'m10 5-7 7 7 7m-7-7h18',lock:'M6 10h12v11H6V10Zm2 0V6a4 4 0 0 1 8 0v4',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z',cross:'m5 5 14 14M5 19 19 5',pause:'M8 4v16M16 4v16',play:'m7 3 14 9-14 9V3Z',sound:'M3 9h4l5-5v16l-5-5H3V9Zm13-3a9 9 0 0 1 0 12m-1-9a4 4 0 0 1 0 6',drift:'m5 17 3-10h8l3 10M7 13h10M8 7l1-4h5l2 4M4 21l3-2m6 2 3-2',target:'M12 2v5m0 10v5M2 12h5m10 0h5M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14',coin:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m3 6h-5v6h5',check:'m4 12 5 5L20 6',brake:'M6 5h12v14H6V5Zm3 3v8m6-8v8',map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16'};
const icon=(name:string,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]??icons.target}"/></svg>`;
const number=(v:number)=>Math.floor(v).toLocaleString('en-US');
const time=(t:number)=>`${Math.floor(t/60).toString().padStart(2,'0')}:${(t%60).toFixed(2).padStart(5,'0')}`;
const carImage=(id:string)=>`${import.meta.env.BASE_URL}assets/cars/${id}.png`;
const previews=CIRCUITS.map((_,i)=>new Track(i));
const mapSVG=(cls='',region=profile.selectedRegion)=>{const track=previews[region],route=[...track.samples.filter((_,i)=>i%8===0),track.samples[0]].map(p=>`${(p.x-1000)/47},${(p.y-500)/47}`).join(' ');return `<svg class="track-map ${cls}" viewBox="0 0 110 110" aria-label="${CIRCUITS[region].name} 서킷 지도"><polyline points="${route}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>${junctions(track).map(j=>`<path stroke="#ffce65" stroke-width="2" d="M${(j.x-1000)/47-5} ${(j.y-500)/47}h10"/>`).join('')}<circle cx="${(track.samples[0].x-1000)/47}" cy="${(track.samples[0].y-500)/47}" r="4" fill="#ff793c"/></svg>`;};
const regionOptions=(selected:number)=>CIRCUITS.map((c,i)=>`<option value="${i}" ${i===selected?'selected':''}>${String(i+1).padStart(2,'0')} · ${c.name} / ${DIFFICULTY_LABELS[c.difficulty]} · ${c.character}</option>`).join('');
let profile:Profile=defaults(),page='home',garageSelection='viper',mode:Mode='classic',busy=false,race:Race|undefined,scene:RoadScene|undefined,result:Result|undefined,toastTimer=0,notificationTimer=0;
let clubTab:ClubTab='contracts';
let resultSaved=false,pendingBackup:SaveBackup|undefined;
const controls=new Controls();
let room:OnlineRoom|undefined;
function toast(message:string){document.querySelector('.toast')?.remove();const el=document.createElement('div');el.className='toast';el.setAttribute('role','status');el.textContent=message;document.body.append(el);clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>el.remove(),3500);}
async function commit(mutator:(next:Profile)=>void){if(busy)return false;busy=true;const next=structuredClone(profile);mutator(next);try{await saveProfile(next);profile=next;return true;}catch{toast(storageWarning||'저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.');return false;}finally{busy=false;}}
function header(active='home'){return `<header class="topbar"><button class="brand" data-action="home" aria-label="ROAD HAVOC 홈"><span class="brand-stripes">///</span><span>ROAD<span class="brand-light">HAVOC</span><small>ARCADE RACING DIVISION</small></span></button><nav aria-label="메인 메뉴"><button class="${active==='home'?'active':''}" data-action="home" aria-label="OVERVIEW"><span class="wide-nav-label">OVERVIEW</span><span class="compact-nav-label" aria-hidden="true">HOME</span></button><button class="${active==='garage'?'active':''}" data-action="garage" aria-label="GARAGE">GARAGE</button><button class="${active==='championship'?'active':''}" data-action="championship" aria-label="CHAMPIONSHIP"><span class="wide-nav-label">CHAMPIONSHIP</span><span class="compact-nav-label" aria-hidden="true">TOUR</span></button><button class="${active==='club'?'active':''}" data-action="club">CLUB${availableContracts(profile).length?'<i class="club-nav-dot" aria-label="수령할 보상 있음"></i>':''}</button></nav><div class="profile-bar"><span class="credits">${icon('coin')}<strong>${number(profile.credits)}</strong><small>CR</small></span><button class="square" data-action="settings" aria-label="설정">${icon('gear')}</button><span class="avatar">07</span></div></header>`;}
function prizeText(prize:NonNullable<ReturnType<typeof bossPrize>>){
  return `${prize.car.name}${prize.owned?' 보유 ·':' 차량 ·'} 전용 도색 · 장갑 · 범퍼 + ${number(prize.credits)} CR`;
}
const modeNames={classic:'일반 경기',combat:'전투 경기',time:'타임 어택',boss:'보스전'};
function tourPlan(){
  const plan=nextTour(profile),{region,mode}=plan,circuit=CIRCUITS[region];
  const name=modeNames[mode];
  let title='투어 계속하기',hint=`${name} · ${circuit.boss.name}까지 ${plan.remaining}경기`;
  if(plan.intro){title='첫 레이스 시작';hint='VIPER GT로 항구 코너 연습 후 일반 경기';}
  else if(plan.trial){title='다음 지역 달리기';hint=`${CARS.find(car=>car.id===CIRCUITS[0].boss.car)!.name}로 ${circuit.name} 시승`;}
  else if(plan.complete){title='기록 도전';hint=`월드 챔피언 · ${name} / ${goals[mode as keyof typeof goals]}`;}
  else if(mode==='boss'){title=circuit.boss.name+' · 1:1 보스전';hint='첫 우승 · '+prizeText(bossPrize(profile,region)!);}
  return {...plan,title,hint};
}
function renderHome(){
  const plan=tourPlan(),legs=profile.cup.current;
  const c=CARS.find(c=>c.id===profile.selected)!;
  page='home';
  returnToSetup=false;
  controls.enabled=false;
  ui.className='menu';
  document.body.classList.remove('racing');
  sound.garage();
  ui.innerHTML=`${header()}
    <main class="home-main">
      <section class="grid-hero" style="--car-color:${c.color}">
        <div class="grid-machine ${c.id==='viper'?'':'custom-machine'}">
          ${c.id==='viper'?'':`<img src="${carImage(c.id)}" alt="${c.name}">`}
          <button data-action="garage" aria-label="차량 변경">${icon('garage')}${c.name} ${icon('right')}</button>
        </div>
        <div class="grid-plan hero-copy">
          <p class="grid-kicker">${icon('flag')} WORLD TOUR <span>/ ${String(plan.region+1).padStart(2,'0')} · ${plan.complete?'투어 완료':plan.mode==='boss'?'보스전 개방':'3종 완주 → 보스전'}</span></p>
          <h1 class="${CIRCUITS[plan.region].name.length>14?'long-name':''}">${CIRCUITS[plan.region].name}</h1>
          <p class="hero-description">${plan.hint}</p>
          <button class="primary hero-cta" data-action="continue">${plan.title} ${icon('arrow')}</button>
          <div class="grid-options">
            ${plan.mode==='boss'?`<button class="secondary" data-action="classic">일반 경기 · ${profile.settings.racers}대</button>`:''}
            <button class="secondary" data-action="race-menu" aria-label="빠른 경기" aria-description="코스와 종목 선택">${icon('bolt')}<span>빠른 경기<small>코스·종목 선택</small></span></button>
            <button class="secondary" data-action="online-menu">친구 대전 · 2–4인</button>
          </div>
        </div>
      </section>
      <footer class="home-footer">
        <button data-action="offline" aria-haspopup="dialog">${icon('download')}<b>오프라인</b></button>
        <span>${storageBackend==='unavailable'?'저장 불가':'<i class="live-dot"></i>LOCAL SAVE'}</span>
        <div class="home-challenges">
          ${sectorShortcut(profile.sectors,retrySector)}
          <button data-action="cup" aria-haspopup="dialog">
            <b>${icon('flag')}랠리 컵${legs.length?` ${legs.length+1}/${stages.length}`:''}</b>
            <small>${legs.length?`누적 ${total(legs).points}점`:`${stages.length}연전 점수 합산`}</small>
          </button>
        </div>
        <button data-action="achievements">${icon('cup')}업적</button>
        <button data-action="help">${icon('map')}운전 가이드</button>
      </footer>
    </main>`;
  showOfflineStatus();
  window.scrollTo(0,0);
}
let returnToSetup=false;
function renderGarage(id=profile.selected,tuning=false){
  sound.garage();
  const switching=page==='garage'||page==='tuning';
  page=tuning?'tuning':'garage';
  garageSelection=id;
  const c=CARS.find(c=>c.id===id)!,u=profile.upgrades[id]??emptyUpgrades();
  const cosmetics=profile.cosmetics[id]??[],style=appearance(profile,id).pack;
  const graphics={icon,carImage,number};
  ui.className='menu';
  ui.innerHTML=`${header('garage')}
    <main class="garage-main ${tuning?'tuning':'compare'}">
      <div class="page-heading">
        <h1>${tuning?'PERFORMANCE LAB':'차량 비교'}</h1>
        <button class="secondary" data-action="${tuning?'garage-back':returnToSetup?'garage-race':'home'}">
          ${icon('back')} ${tuning?'차고':returnToSetup?'경기 설정':'홈으로'}
        </button>
      </div>
      <div class="garage-layout">
        ${collection(profile,id,graphics)}
        <section class="car-details">
          ${tuning?`<h2>부품 업그레이드</h2><div class="upgrade-list">${PARTS.map(p=>`<div class="upgrade-row"><span>${PART_LABELS[p]}<small>LEVEL ${u[p]} / 10</small></span><div class="level-ticks">${Array.from({length:10},(_,i)=>`<i class="${i<u[p]?'filled':''}"></i>`).join('')}</div><button data-action="upgrade" data-part="${p}" ${u[p]===10||profile.credits<upgradeCost(u[p])?'disabled':''}>${u[p]===10?'MAX':number(upgradeCost(u[p]))+' CR'}</button></div>`).join('')}</div><div class="appearance">${style?`<div class="style-equipped-banner"><span>테마 장착 · ${style.label}<small>테마 해제 시 기존 도색과 부품을 복원합니다.</small></span><button class="secondary" data-action="style-clear" data-car="${id}">해제</button></div>`:''}<button class="secondary garage-club-link" data-action="club-styles">스타일 테마 상점 →</button><span class="eyebrow">PAINT / 300 CR · 보스 보상 무료</span><div class="swatches">${['original','#ffffff','#ffc994','#8ffff2','#b8b1ff',...CIRCUITS.filter((c,i)=>profile.tour[i].boss&&c.boss.car===id).map(c=>c.boss.color)].map(color=>`<button class="swatch" style="--swatch:${color==='original'?c.color:color}" data-action="paint" data-color="${color}" aria-label="${color==='original'?'기본':color} 도색" title="${color==='original'?'기본 도색':CIRCUITS.some(circuit=>circuit.boss.car===id&&circuit.boss.color===color)?'보스 전용 도색 · 무료':'도색 구매 300 CR'}"></button>`).join('')}</div><div class="cosmetic-list">${[['glow','언더글로우'],['stripe','스트라이프'],['wing','윙'],['decal','데칼'],['armor','측면 장갑'],['wheels','휠'],['exhaust','배기구'],['bumper','범퍼']].map(([key,label])=>`<button class="chip-button ${cosmetics.includes(key)?'selected':''}" data-action="cosmetic" data-cosmetic="${key}" ${style?.parts.some(part=>part===key)&&!cosmetics.includes(key)?'disabled':''}>${cosmetics.includes(key)?icon('check'):''}${label} <small>${cosmetics.includes(key)?'장착됨':style?.parts.some(part=>part===key)?'테마 포함':'500'}</small></button>`).join('')}</div></div>`:comparisonView(profile,id,mode,returnToSetup,style?.label,graphics)}
        </section>
      </div>
    </main>`;
  if(!switching)window.scrollTo(0,0);
  const roster=ui.querySelector<HTMLElement>('.car-roster')!;
  const selected=roster.querySelector<HTMLElement>('.selected')!;
  if(switching)selected.focus({preventScroll:true});
  if(roster.scrollWidth>roster.clientWidth){
    roster.scrollLeft=selected.getBoundingClientRect().left-roster.getBoundingClientRect().left-(roster.clientWidth-selected.clientWidth)/2;
  }
}
function renderClub(tab:ClubTab=clubTab){
  const resetScroll=page!=='club'||tab!==clubTab;
  page='club';clubTab=tab;controls.enabled=false;ui.className='menu';document.body.classList.remove('racing');sound.garage();
  ui.innerHTML=header('club')+renderClubContent(profile,tab);
  if(resetScroll)window.scrollTo(0,0);
}
function mockStyleDialog(id:string){
  const pack=styleById(id);if(!pack)return;
  modal(`<p class="eyebrow">STORE SANDBOX / 실제 결제 없음</p><h2>${pack.label}</h2><p class="muted">${pack.description}. 성능 및 게임 재화는 변경되지 않습니다.</p><p class="club-disclaimer">앱 출시를 준비하는 모의 구매입니다. 실제 결제, 카드 정보, 광고를 요청하지 않습니다.</p><div class="pause-options"><button class="primary" data-action="style-outcome" data-style="${id}" data-outcome="success">성공 테스트 · 외형 해금</button><button class="secondary" data-action="style-outcome" data-style="${id}" data-outcome="pending">보류 테스트 · 미지급</button><button class="secondary" data-action="style-outcome" data-style="${id}" data-outcome="failure">실패 테스트 · 미지급</button><button class="text-button" data-action="style-outcome" data-style="${id}" data-outcome="cancel">구매 취소</button></div>`);
}
function modal(content:string,cls=''){document.querySelector('.modal-backdrop')?.remove();const el=document.createElement('div');el.className=`modal-backdrop ${cls}`;el.innerHTML=`<section class="modal" role="dialog" aria-modal="true" aria-label="게임 메뉴"><button class="modal-close square" data-action="close-modal" aria-label="닫기">${icon('cross')}</button>${content}</section>`;ui.append(el);el.querySelector<HTMLButtonElement>('button')?.focus();return el;}
function stageProfile(region:number){
  const track=previews[region];
  const bars=Array.from({length:80},(_,i)=>{
    const p=track.at(track.length*i/80),height=3+elevation(region,p.x,p.y)/16;
    return `<rect x="${i*3}" y="${27-height}" width="2.7" height="${height}" fill="${surfaces[track.material(p.s)].color}"/>`;
  });
  return `<svg width="100%" height="25" viewBox="0 0 240 28" preserveAspectRatio="none" aria-label="출발선부터 한 바퀴의 고도와 노면">${bars.join('')}</svg>`;
}
// Only a navigation hint. Never save position, balances or results here.
const retryKey='road-havoc-retry-sector';
let retrySector:string|undefined;
try{retrySector=localStorage.getItem(retryKey)??undefined;}catch{/* private storage */}
function rememberAttempt(id?:string){
  retrySector=id;
  try{
    if(id)localStorage.setItem(retryKey,id);
    else localStorage.removeItem(retryKey);
  }catch{/* The in-memory shortcut still works. */}
}
const paceKey='road-havoc-sector-pace';
let sectorPace=false;
try{sectorPace=localStorage.getItem(paceKey)==='1';}catch{/* off by default */}
function showSectors(selected=nextSector(profile.sectors,retrySector).sector){
  const dialog=ui.querySelector('.sector-dialog')??modal('<div class="sector-content"></div>','sector-dialog');
  dialog.querySelector('.sector-content')!.innerHTML=sectorMenu(previews[selected.region],profile.sectors,selected,sectorPace);
  dialog.querySelector('.modal')!.setAttribute('aria-label','구간 도전 · '+selected.title);
  dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});
}
function tourHint(region:number){
  if(region===MAGMA_RIFT)return '상시 개방 · 보너스 도전은 투어 점수와 보스 첫 승 보상에서 제외됩니다.';
  if(mode==='boss'&&!bossUnlocked(profile,region))return '1:1 보스 연습 · 완주 상금만 지급됩니다. 첫 우승 보상과 다음 지역 해금은 제외됩니다.';
  if(!regionUnlocked(profile,region))return `자유 주행 · ${CIRCUITS[region-1].boss.name} 격파 후 투어에 기록됩니다.`;
  const entry=profile.tour[region],boss=CIRCUITS[region].boss.name;
  if(entry.boss)return `투어 완료 · ${boss} 격파`;
  if(bossUnlocked(profile,region))return `보스전 개방 · ${boss} 격파 시 ${region+1<TOUR_COUNT?CIRCUITS[region+1].name+' 해금':'월드 챔피언'}`;
  const missing=[modeNames.classic,modeNames.combat,modeNames.time].filter((_,i)=>!entry.events[i]);
  return `투어 ${3-missing.length}/3 · ${missing.length===3?'세 종목을 완주하면 보스전이 열려요.':missing.join(' · ')+' 완주 시 보스전 개방'}`;
}
function raceMenu(){
  let region=profile.selectedRegion;
  const dialog=modal(`<div class="race-heading">
      <strong>QUICK RACE</strong>
      <div class="course-ticks" aria-hidden="true">${CIRCUITS.map(()=>'<i></i>').join('')}</div>
      <b class="course-number"></b>
    </div>
    <div class="race-scroll">
      <div class="track-preview">${raceCourses(region,{icon,mapSVG})}<div class="race-details"></div></div>
      <div class="race-choices"></div>
    </div>
    <div class="race-ready">
      <button class="setup-car" data-action="compare-cars"><img src="${carImage(profile.selected)}" alt=""><span></span>${icon('right')}</button>
      <button class="primary" data-action="start">출발선으로 ${icon('arrow')}</button>
    </div>`,'race-dialog');
  const choices=dialog.querySelector<HTMLElement>('.race-choices')!;
  const start=dialog.querySelector<HTMLButtonElement>('[data-action=start]')!;
  const compare=dialog.querySelector<HTMLButtonElement>('[data-action=compare-cars]')!;
  const carousel=dialog.querySelector<HTMLElement>('.race-course')!;
  const courses=mountCourses(dialog,region,select,carousel);
  function update(){
    const c=CIRCUITS[region],prize=bossPrize(profile,region);
    const practice=!bossUnlocked(profile,region),contracts=regionContracts(profile,region,mode);
    const bossLabel=practice?'1:1 보스 연습':'1:1 보스전';
    const selectedMode=mode==='boss'?bossLabel:modeNames[mode]+' · '+(mode==='time'?1:profile.settings.racers)+'대';
    const options=[
      ['classic','flag',modeNames.classic,profile.settings.racers+'대 순위 경쟁'],
      ['combat','target',modeNames.combat,'무기 피해·파괴 보상 증가'],
      ['time','bolt',modeNames.time,'고스트와 기록 경쟁'],
      ['boss','shield',bossLabel,c.boss.name+' · '+c.boss.move]
    ];
    dialog.style.setProperty('--accent',c.accent);
    dialog.querySelector('.course-number')!.textContent=`${String(region+1).padStart(2,'0')} / ${CIRCUITS.length}`;
    dialog.querySelectorAll('.course-ticks i').forEach((tick,i)=>tick.classList.toggle('active',i===region));
    dialog.querySelector('.race-details')!.innerHTML=`<p class="route-tip">${c.tip}</p>
        ${hasTraffic(region)?`<p class="traffic-tip">${mode==='classic'||mode==='combat'?trafficTip(region):'도로 통제 · 일반 차량 없음'}</p>`:''}
        ${region?stageProfile(region):''}
        <div class="chips"><span>3 LAPS</span>${surfaceList(region).map(k=>`<span style="border-bottom:2px solid ${surfaces[k].color}">${surfaces[k].label}</span>`).join('')}</div>`;
    const focused=choices.querySelector<HTMLButtonElement>(':focus')?.dataset.mode;
    choices.innerHTML=`<div class="mode-options">${options.map(([id,symbol,title,desc],i)=>`
          <button class="mode-card ${mode===id?'selected':''}" aria-pressed="${mode===id}" data-action="mode" data-mode="${id}">
            ${icon(symbol)}<span><strong>${title}${region!==MAGMA_RIFT&&profile.tour[region].events[i]?` <em>최고 ${profile.tour[region].events[i]}위</em>`:''}</strong><small>${desc}</small></span>${mode===id?icon('check'):''}
          </button>`).join('')}
        </div>
        <p class="tour-hint" aria-live="polite">${tourHint(region)}</p>${mode==='boss'?(practice?'':`<p class="tour-hint">${prize?'첫 우승 · '+prizeText(prize):profile.tour[region].boss?'첫 보상 획득 완료 · 완주 상금만 지급':''}</p>`):!region?`<p class="tour-hint">선택 목표 · ${goals[mode]}${mode==='time'&&!profile.harbor.best?' (첫 유효 주행은 기준 기록)':''}</p>`:''}${contracts.length?`<div class="club-race-hint">◆ 클럽 도전<br>${contracts.map(c=>`<span>${c.description} (+${c.reward} ST)</span>`).join('<br>')}</div>`:''}`;
    if(focused)choices.querySelector<HTMLButtonElement>(`[data-mode="${focused}"]`)?.focus({preventScroll:true});
    const car=CARS.find(c=>c.id===profile.selected)!;
    compare.setAttribute('aria-label',`${selectedMode} · ${car.name} · 차량 비교 및 변경`);
    compare.querySelector('span')!.innerHTML=`${selectedMode}<strong>${car.name} <small>비교</small></strong>`;
  }
  // Keep navigation responsive while IndexedDB writes the previous selection.
  async function select(next:number){
    region=next;
    update();
    if(start.disabled)return;
    if(document.activeElement===start)carousel.querySelector<HTMLButtonElement>('[aria-disabled=false]')?.focus();
    start.disabled=compare.disabled=true;
    while(profile.selectedRegion!==region){
      const target=region;
      if(!await commit(p=>{p.selectedRegion=target;})){
        courses.show(profile.selectedRegion);
        break;
      }
    }
    start.disabled=compare.disabled=false;
  }
  choices.addEventListener('click',e=>{
    const button=(e.target as Element).closest<HTMLButtonElement>('[data-mode]');
    if(!button)return;
    mode=button.dataset.mode as Mode;
    update();
  });
  dialog.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(courses.keydown(e.key)){
      e.preventDefault();
      carousel.scrollIntoView({block:'nearest'});
    }
  });
  update();
}
function settings(){const s=profile.settings;modal(`<p class="eyebrow">DRIVER PREFERENCES</p><h2>SETTINGS</h2><form id="settings-form" class="settings-form">
  <div class="steering-setting">
    <label for="steering-mode">터치 조향</label>
    <button type="button" class="text-button" data-action="restore-steering">기본 조작 복원</button>
    <select id="steering-mode" name="controls">${[['buttons','Tap to Steer · 화면 양끝 (기본)'],['drag','터치 드래그'],['joystick','가상 조이스틱']].map(([v,label])=>`<option value="${v}" ${v===s.controls?'selected':''}>${label}</option>`).join('')}</select>
    <small>Tap to Steer는 화면 양끝을 누르는 동안 조향합니다. 가운데로 옮기거나 손을 떼면 중립이 됩니다. 주행 버튼이 조향보다 우선합니다.</small>
    <small>니트로는 한 번 탭하면 켜지고 다시 탭하면 꺼집니다. 아이템은 ITEM 버튼이나 E로 사용합니다. 드리프트를 빠르게 두 번 누르고 두 번째 터치를 유지하면 제동하며, 정지 후 0.4초 더 유지하면 후진합니다.</small>
  </div>
  <fieldset class="audio-settings"><legend>사운드 믹스</legend>${([['volume','전체 볼륨'],['musicVolume','음악'],['engineVolume','엔진 · 환경'],['effectsVolume','효과음']] as const).map(([name,label])=>`<label><span>${label}</span><output>${Math.round(s[name]*100)}%</output><input name="${name}" aria-label="${label}" type="range" min="0" max="1" step=".05" value="${s[name]}"></label>`).join('')}<label class="music-toggle"><span>배경음악 재생</span><input name="music" type="checkbox" ${s.music?'checked':''}></label></fieldset><label>카메라 회전 추종<input name="rotation" type="range" min="0" max="1" step=".1" value="${s.rotation}"><small>0: 고정 시점 · 1: 빠른 추종</small></label><label>화면 진동<input name="shake" type="checkbox" ${s.shake?'checked':''}></label><label>그래픽<select name="quality">${['auto','low','medium','high'].map(q=>`<option value="${q}" ${q===s.quality?'selected':''}>${q.toUpperCase()}</option>`).join('')}</select><small>AUTO: 고해상도 · LOW: 가벼운 그래픽 · HIGH: 최대 선명도</small></label><label>자동 가속<input name="autoThrottle" type="checkbox" ${s.autoThrottle?'checked':''}></label><label>조작부 크기<input name="buttonSize" type="range" min=".75" max="1.3" step=".05" value="${s.buttonSize}"><small>조이스틱과 버튼 크기를 함께 조절합니다.</small></label><label>버튼 높이<input name="controlHeight" type="range" min="0" max="100" step="5" value="${s.controlHeight}"></label><label>참가 차량<select name="racers">${[8,10,12].map(n=>`<option ${n===s.racers?'selected':''}>${n}</option>`).join('')}</select></label>${page!=='race'?`<fieldset class="save-tools"><legend>저장 데이터</legend><p class="muted">${storageBackend==='indexeddb'?'이 기기에 저장 중':storageBackend==='local'?'보조 저장소에 저장 중':'저장 공간 확인 필요'}. 브라우저 삭제·기기 변경에 대비해 진행을 파일로 보관할 수 있습니다. 고스트 주행 영상 기록은 제외됩니다.</p><div><button type="button" class="secondary" data-action="backup-export">백업 내보내기</button><button type="button" class="secondary" data-action="backup-import">백업 복원</button>${recoveryProfile?'<button type="button" class="secondary" data-action="backup-recovery">별도 복구 백업 내보내기</button>':''}<input type="file" accept=".json,application/json" id="backup-file" hidden></div><small>현재 진행 데이터를 백업하는 모의 게임 데이터입니다. 실제 결제 영수증은 포함하지 않습니다.</small></fieldset>`:''}<button class="primary" type="submit">설정 저장 ${icon('check')}</button></form>`);}
function downloadBackup(source=profile){
  const backup=exportBackup(source),url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download=`road-havoc-save-${backup.exportedAt.slice(0,10)}.json`;document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);toast('백업 파일을 다운로드했습니다.');
}
async function offerRestore(file:File){
  if(page==='race'||busy)return;
  try{if(file.size>BACKUP_LIMIT)throw Error('백업 파일이 너무 큽니다.');const b=parseBackup(await file.text());pendingBackup=b;
    modal(`<p class="eyebrow">SAVE RECOVERY</p><h2>진행 데이터 복원</h2><p class="muted">백업을 복원하면 현재 차고, 상금, 투어·랠리 컵·구간 기록, 클럽 보상과 설정을 덮어씁니다. 실제 결제 데이터는 없으며 기존 고스트는 이 기기에 그대로 남습니다.</p><dl class="backup-summary"><dt>현재</dt><dd>${number(profile.credits)} CR · 완주 ${number(profile.races)}회 · 차량 ${profile.owned.length}대</dd><dt>복원할 백업</dt><dd>${number(b.profile.credits)} CR · 완주 ${number(b.profile.races)}회 · 차량 ${b.profile.owned.length}대</dd><dt>백업 날짜</dt><dd>${new Date(b.exportedAt).toLocaleDateString('ko-KR')}</dd></dl><div class="pause-options"><button class="secondary" data-action="backup-export">현재 진행 먼저 백업</button><button class="primary" data-action="backup-confirm">복원 확인</button><button class="text-button" data-action="backup-cancel">취소</button></div>`,'backup-dialog');
  }catch(e){pendingBackup=undefined;toast(e instanceof Error?e.message:'백업을 열지 못했습니다.');}
}
async function restoreBackup(){
  if(!pendingBackup||page==='race'||busy)return;const incoming=pendingBackup.profile;
  const saved=await commit(next=>Object.assign(next,structuredClone(incoming)));
  if(!saved)return;rememberAttempt();pendingBackup=undefined;sound.settings(profile.settings);if(scene){scene.profile=profile;scene.resize();}renderHome();toast('백업 진행 데이터를 복원했습니다.');
}
function achievements(){const a=[['FIRST FINISH','첫 레이스 완주',profile.races,1],['PODIUM HUNTER','우승 10회',profile.wins,10],['SIDEWAYS','누적 드리프트 1 km',profile.drift/10,1000],['DEMOLITION','상대 차량 25대 파괴',profile.kills,25],['COLLECTOR','차량 8종 수집',profile.owned.length,8],['IRON WILL','JACK IRON에게 승리',Number(profile.bossWon),1]];modal(`<p class="eyebrow">DRIVER LEGACY</p><h2>ACHIEVEMENTS</h2><p class="muted">완주 ${number(profile.races)}회 · 우승 ${number(profile.wins)}회</p><div class="achievement-list">${a.map(([name,desc,value,max])=>`<article>${icon(Number(value)>=Number(max)?'cup':'lock')}<span><strong>${name}</strong><small>${desc}</small><i><b style="width:${Math.min(100,Number(value)/Number(max)*100)}%"></b></i></span><em>${Math.min(Number(max),Math.floor(Number(value)))} / ${max}</em></article>`).join('')}</div>`);}
let tourKey:ReturnType<typeof mountCourses>['keydown']|undefined;
function championship(){
  sound.garage();
  page='championship';
  ui.className='menu tour-menu';
  ui.innerHTML=header('championship')+tourView(profile,{icon,mapSVG,time});
  tourKey=mountCourses(ui.querySelector('.championship-main')!,profile.selectedRegion).keydown;
}
window.addEventListener('keydown',e=>{
  if(page!=='championship'||e.altKey||e.metaKey||e.ctrlKey||ui.querySelector('.modal'))return;
  if(tourKey?.(e.key))e.preventDefault();
});
function help(){modal(`<p class="eyebrow">DRIVER HANDBOOK</p><h2>MASTER THE ROAD.</h2><div class="handbook"><p>자동 가속이 기본입니다. 코너 진입 전에 조향하며 <b>드리프트</b>를 누르고, 탈출할 때 놓아 미니 부스터를 얻으세요.</p><div class="drift-tiers"><span>BLUE</span><span>ORANGE</span><span>PURPLE</span></div><p>실제 코너에서 속도와 각도를 유지해야 충전됩니다. 벽에 부딪히면 드리프트 보너스를 잃습니다.</p><dl><dt>A / D · ← / →</dt><dd>좌우 조향</dd><dt>SPACE</dt><dd>드리프트</dd><dt>SHIFT</dt><dd>누르는 동안 니트로 사용</dd><dt>E</dt><dd>아이템 사용</dd><dt>S / ↓</dt><dd>브레이크 · 정지 후 길게 누르면 후진</dd><dt>W / ↑</dt><dd>수동 가속</dd><dt>R</dt><dd>검증된 진행 위치로 복귀</dd><dt>ESC</dt><dd>일시정지</dd></dl><p>모바일은 Tap to Steer가 기본입니다. 화면 왼쪽 영역을 누르면 좌회전, 오른쪽 영역을 누르면 우회전합니다. 가운데로 옮기거나 놓으면 조향이 풀립니다. 아래쪽 주행 버튼은 조향 영역보다 우선하며, 다른 손가락으로 조향과 함께 사용할 수 있습니다. 니트로는 한 번 탭하면 켜지고 다시 탭하면 꺼집니다. 아이템은 ITEM 버튼이나 E로 사용합니다. 니트로를 다 쓰거나 일시정지하면 자동으로 꺼집니다. 드리프트를 빠르게 두 번 누르고 두 번째 터치를 유지하면 브레이크, 정지 후 0.4초 더 유지하면 후진합니다. 드리프트는 한 번 누르고 유지하세요. 자동 가속에서는 브레이크를 놓으면 다시 전진합니다. 설정에서 드래그·조이스틱, 조작부 크기와 높이를 바꿀 수 있습니다.</p><p>3바퀴 완주 후 크레딧으로 차량을 구매하고 8개 부품을 강화하세요. 차량이 파괴되면 짧은 무적과 함께 복귀합니다.</p></div>`);}
let updateRival:ReturnType<typeof rivalHUD>;
function hud(){
  const s=profile.settings,lesson=race!.practice,sector=race!.sprint?.sector;
  controls.itemsEnabled=race!.mode!=='time'&&!lesson&&!sector;
  ui.className=sector?'race-ui regional sector-ui'+(race!.rally?' cup-ui':''):lesson?'race-ui lesson':race!.track.region?'race-ui regional':'race-ui';
  ui.style.setProperty('--button-scale',String(s.buttonSize));ui.style.setProperty('--control-height',`${s.controlHeight}px`);ui.innerHTML=`<div class="race-vignette"></div><div class="speed-lines"></div>${s.controls==='buttons'?`<div class="tap-zones"><button class="edge-steer" data-control="left" aria-label="화면 왼쪽 영역 · 좌회전">${icon('left')}</button><button class="edge-steer" data-control="right" aria-label="화면 오른쪽 영역 · 우회전">${icon('right')}</button></div>`:''}<header class="race-top"><div class="position"><small>${sector?'FINISH':'POSITION'}</small><strong id="position">01<em>/ ${race!.racers.length}</em></strong><span id="race-mode">${sector?sector.title:lesson?'연습 · 기록 제외':mode==='boss'?(bossUnlocked(profile,race!.track.region)?'1:1 보스전':'1:1 보스 연습'):(room?'ONLINE':mode.toUpperCase())+' RACE'}</span></div><div class="lap-panel"><small>${sector?'LIMIT '+sector.limit+' s':'LAP <b id="lap">1</b> / 3'}</small><strong id="timer">00:00.00</strong><span id="best-lap">BEST --:--.--</span><div class="item-status" ${controls.itemsEnabled?'':'hidden'} role="status" aria-live="polite" aria-label="보유 아이템 없음">${icon('target')}<span id="item-name">EMPTY</span><small>ITEM · E</small></div><div class="coach"><span id="guide"></span>${lesson?'<button class="secondary" data-action="skip">연습 건너뛰기</button>':''}</div><div id="online-status" role="status"></div></div><div class="minimap-panel"><button class="square" data-action="pause" aria-label="일시정지">${icon('pause')}</button><canvas id="minimap" width="220" height="220" aria-label="실시간 미니맵"></canvas></div></header><div id="race-notice" role="status"></div><div id="countdown"></div><div id="section-name"><span class="road-title">${CIRCUITS[race!.track.region].name}</span><strong class="road-surface"></strong><small class="road-detail"></small></div><div class="speedometer"><div><strong id="speed">000</strong><span id="drive-direction">KM/H</span></div><div class="nitro-meter"><b id="nitro-fill" style="width:${race!.player.body.nitro/race!.player.body.spec.nitro*100}%"></b></div><span class="meter-label">${icon('bolt')} NITRO <b id="nitro-value">${Math.round(race!.player.body.nitro)}</b></span><div class="health-meter"><b id="health-fill"></b></div><div id="drift-meter"><b></b><span>DRIFT CHARGE</span></div></div><div class="touch-controls ${s.controls==='buttons'?'edge-mode':''}"><div class="steering">${s.controls==='buttons'?'':`<div data-control="steer" class="steer-pad ${s.controls}" role="slider" tabindex="0" aria-label="터치 조향" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="0"><span class="stick-thumb">${icon(s.controls==='joystick'?'target':'drift')}</span><small>${s.controls==='joystick'?'STEER':'DRAG TO STEER'}</small></div>`}${!s.autoThrottle?`<button class="throttle-button" data-control="throttle" aria-label="가속">${icon('arrow')}<small>GAS</small></button>`:''}</div><div class="actions">${controls.itemsEnabled?`<button class="item-button" data-control="item" aria-label="아이템 사용">${icon('target')}<span>ITEM</span></button>`:''}${sector?`<button class="drift-button" data-control="brake" aria-label="브레이크 · 누르고 있으면 정지">${icon('brake')}<span>BRAKE</span></button>`:`<button class="drift-button" data-control="drift" aria-label="드리프트 · 빠르게 두 번 누른 뒤 유지하면 브레이크">${icon('drift')}<span id="drift-action">DRIFT</span><small class="gesture-hint">2× 브레이크</small></button>`}<button class="boost-button" data-control="boost" aria-label="니트로" aria-pressed="false">${icon('bolt')}<span>NITRO</span><small class="nitro-state">OFF</small></button></div></div><div class="race-footer"><span>ROAD<span>HAVOC</span></span>${sector?'':'<button class="text-button" data-action="reset">R · 트랙 복귀</button>'}</div>`;
  updateRival=rivalHUD(ui,race!,scene!,icon('bolt'));
}
function trafficTip(region:number){
  const lanes=region===0||region===9?'↑ 오른쪽 저속차':'↑ 오른쪽 저속차 · ↓ 왼쪽 대향차';
  return lanes+(hasRoadJunctions(region)?' · ← → 교차 차량':'')+
    (hasCrosswalk(region)?'<br>횡단보도에서 감속하세요. 보행자와 접촉하면 경찰이 추격합니다.':'');
}
function guidance(race:Race){
  const state=race.sunset,body=race.player.body;
  if(!state||room)return '';
  if(race.practice){
    if(body.miniBoost>0||!body.drifting&&body.driftDistance>0&&body.driftCharge>.4)return '미니 부스터 발동! 코너를 빠져나가세요';
    if(body.drifting&&body.driftCharge>.4)return '파란 부스터 준비 · 지금 DRIFT 놓기!';
    if(body.drifting)return 'DRIFT 유지 · 파란 부스터 충전 중';
    return race.player.s<harborEntry-45?'항구 우회전 준비 · 오른쪽 조향 + DRIFT':'오른쪽 조향 + DRIFT 유지 · D + SPACE';
  }
  const charge=state.charge;
  if(charge){
    if(charge.phase==='warning')return `${charge.attacker.name} · 돌진 ${charge.remaining.toFixed(1)}초 / 사선 밖으로!`;
    if(charge.phase==='rush')return '돌진 중 · 경로 고정';
    if(charge.phase==='hit')return '돌진 피격!';
    if(race.mode==='boss')return `회피 성공 · 미니 부스터로 추월! ${charge.remaining.toFixed(1)}초`;
  }
  if(race.mode==='boss')return race.countdown>0?'붉은 돌진 경로가 보이면 옆으로 피하세요':'';
  if(race.countdown>0)return '';
  if(state.achieved)return state.prompt('achieved',race.time,'선택 목표 달성 · '+goals[race.mode]);
  if(race.mode==='classic'&&race.player.s>=harborExit&&race.player.s<race.track.shortcutStart&&race.player.destroyed<=0&&body.invincible<=0)
    return state.prompt('pass',race.time,'지금 추월! · 지름길 입구까지 한 대');
  if(race.mode==='combat'&&state.counterTarget)return state.prompt('counter',race.time,`회피 성공 · ${state.counterTarget.name}에 충돌 또는 아이템으로 반격!`);
  if(race.mode==='time'){
    const earlier=state.entered?state.best:state.previousBest;
    const best=earlier&&(!profile.harbor.best||earlier<profile.harbor.best)?earlier:profile.harbor.best;
    if(state.entered)return state.prompt('sector',race.time,`항구 ${(race.time-state.entered).toFixed(2)}초 · ${best?'최고 '+best.toFixed(2)+'초':'기준 기록 측정 중'}`);
    if(state.invalid)return state.prompt('invalid',race.time,'구간 무효 · 다음 랩에서 다시 도전');
    if(state.last)return state.prompt('result',race.time,`항구 ${state.last.toFixed(2)}초 · ${compareSector(state.last,best)}`);
  }
  const intro=race.mode==='time'&&!profile.harbor.best?'항구 코너 · 첫 유효 주행으로 기준 기록 만들기':'선택 목표 · '+goals[race.mode];
  return state.prompt('start',race.time,intro);
}
function compareSector(value:number,best:number){
  if(!best)return '기준 기록 수립';
  const gap=value-best;
  return `이전 ${best.toFixed(2)}초 / ${gap<0?'달성 · 경신 −':'미달성 +'}${Math.abs(gap).toFixed(2)}초`;
}
function releaseNitro(r:Race){
  const {input,body}=r.player;
  input.boost=false;
  if(body.boostTime<=0&&body.miniBoost<=0)body.boosting=false;
  document.querySelector('.speed-lines')?.classList.toggle('boosting',body.boosting);
}
controls.onClear=()=>{
  if(!race)return;
  race.player.input=neutralInput();
  releaseNitro(race);
};
function frame(r:Race,fps:number,full=true){
  if(page!=='race')return;
  const {body:b,input,finished,destroyed}=r.player;
  const available=!finished&&!r.result&&!r.matchOver&&destroyed<=0&&b.nitro>0&&!b.nitroExhausted;
  if(!available&&input.boost)releaseNitro(r);
  controls.syncNitro(available,input.boost&&b.boosting&&b.empTime===0);
  document.querySelector('.speed-lines')!.classList.toggle('boosting',b.boosting);
  const meter=document.querySelector('#nitro-value')!,value=String(Math.round(b.nitro));
  if(meter.textContent!==value)meter.textContent=value;
  (document.querySelector('#nitro-fill') as HTMLElement).style.width=`${b.nitro/b.spec.nitro*100}%`;
  let dangerKey='',dangerPan=0;
  if(r.rockfall){
    const active=!finished&&destroyed<=0&&!r.matchOver?r.rockfall.alert(r.player.s,b.forwardSpeed):undefined;
    const el=document.querySelector<HTMLElement>('#guide')!;
    const advice=active?rockAdvice(r.track,active,b,r.player.s):undefined;
    const text=advice?.text??'';
    if(el.textContent!==text)el.textContent=text;
    el.classList.toggle('rock-alert',!!active);
    el.classList.toggle('rock-safe',!!advice?.clear);
    el.classList.toggle('rock-urgent',!!advice?.urgent);
    if(active){el.style.setProperty('--until',String(active.remaining/ROCK_WARNING));dangerKey='rock-'+active.s;dangerPan=active.lane>0?.68:-.68;}
  }
  if(r.traffic){
    const driving=!finished&&destroyed<=0&&!r.matchOver;
    const crossing=driving?r.traffic.ahead(r.player.s):undefined;
    const lane=driving?r.traffic.laneAhead(r.player.s,b.forwardSpeed):undefined;
    const car=crossing&&(!lane||crossing.point.s<lane.s)?crossing:undefined;
    const el=document.querySelector<HTMLElement>('#guide')!;
    const direction=car&&car.speed*car.point.side>0?'→':'←';
    const patrol=r.patrol,walk=driving&&patrol?.approaching(r.player.s);
    if(walk&&patrol){dangerKey='crosswalk-'+patrol.site.s;dangerPan=0;}
    else if(car){dangerKey='crossing-'+car.point.s+'-'+car.pass;dangerPan=direction==='→'?-.65:.65;}
    else if(lane){dangerKey='lane-'+lane.route.start+'-'+lane.pass;dangerPan=lane.speed<0?-.68:.68;}
    const advice=!walk?(car?crossingAdvice(r.track,car,b,r.player.s):lane?laneAdvice(r.track,lane,b,r.player.s):undefined):undefined;
    const message=r.cleanRun?'':walk?'⚠ 보행자 횡단 · 감속':advice?.text??patrol?.message??'';
    if((message||el.classList.contains('rock-alert'))&&el.textContent!==message)el.textContent=message;
    el.classList.toggle('rock-alert',!!message);
    el.classList.toggle('traffic-alert',!!message);
    el.classList.toggle('rock-safe',!!message&&!!advice?.clear);
    el.classList.toggle('rock-urgent',!!message&&!!advice?.urgent);
    if(patrol)el.classList.toggle('pursuit',!!patrol.message&&!walk&&!car&&!lane);
    if(walk&&patrol)el.style.setProperty('--until',String(clamp((patrol.site.s-r.player.s)/1480,0,1)));
    else if(advice)el.style.setProperty('--until',String(advice.until));
    else if(patrol?.message)el.style.setProperty('--until',String(patrol.heat));
  }
  sound.danger(dangerKey,dangerPan);
  // Timed gates, split deltas and the speedometer must agree on the same step.
  if(full||r.sprint){
    document.querySelector('#timer')!.textContent=time(r.time);
    document.querySelector('#speed')!.textContent=String(speedKmh(r)).padStart(3,'0');
  }
  if(r.rally)rallyHUD(r,profile.cup);
  else if(r.cleanRun)sectorHUD(r,profile.sectors,sectorPace);
  if(!full){updateRival?.();return;}
  const guide=document.querySelector<HTMLElement>('#guide')!;
  const message=guidance(r);
  if(!r.sprint&&!guide.classList.contains('rock-alert')&&guide.textContent!==message)guide.textContent=message;
  guide.classList.toggle('ready',!!message&&(r.practice&&r.player.body.driftCharge>.4||!!r.sunset?.achieved));
  guide.classList.toggle('danger',!!r.sunset?.charge&&r.sunset.charge.phase!=='recovery');
  if(r.practice&&(r.player.s>=harborExit||r.time>5)){void endLesson();return;}
  if(!r.sprint){
    const rank=r.standings.indexOf(r.player)+1;
    document.querySelector('#position')!.innerHTML=`${String(rank).padStart(2,'0')}<em>/ ${r.racers.length}</em>`;document.querySelector('#lap')!.textContent=String(r.player.lap);
    const reversing=b.reverseTime>=.4||b.forwardSpeed< -5;document.querySelector('#drive-direction')!.textContent=reversing?'R · KM/H':'KM/H';document.querySelector('.drift-button')!.classList.toggle('reversing',reversing);document.querySelector('#drift-action')!.textContent=reversing?'REVERSE':r.player.input.brake?'BRAKE':'DRIFT';
    document.querySelector('#best-lap')!.textContent='BEST '+(r.player.laps.length?time(Math.min(...r.player.laps)):'--:--.--');
  }
  (document.querySelector('#health-fill') as HTMLElement).style.width=`${b.hp/b.maxHp*100}%`;document.querySelector('#health-fill')!.classList.toggle('critical',b.hp/b.maxHp<.25);const grade=slopeAt(r.track.region,b.x,b.y,b.heading),section=document.querySelector<HTMLElement>('#section-name')!;
  const live=r.countdown<=0&&destroyed<=0,cue=live?roadCue(r.track,b,r.player.hint):undefined;
  const title=r.countdown>0?CIRCUITS[r.track.region].name+' / START GRID':r.track.section(r.player.s);
  const subtitle=cue?cue.label+(Math.abs(grade)>.045&&b.z===0?(grade>0?' ▲':' ▼')+Math.round(Math.abs(grade)*100)+'%':''):'';
  const roadTitle=section.querySelector('.road-title')!,roadSurface=section.querySelector('.road-surface')!,roadDetail=section.querySelector('.road-detail')!;
  if(roadTitle.textContent!==title)roadTitle.textContent=title;
  if(roadSurface.textContent!==subtitle)roadSurface.textContent=subtitle;
  if(roadDetail.textContent!==(cue?.detail??''))roadDetail.textContent=cue?.detail??'';
  section.dataset.tone=cue?.tone??'dry';section.dataset.grip=cue?.grip!=null?String(cue.grip):'';const itemStatus=document.querySelector<HTMLElement>('.item-status')!,item=r.player.item;
  if(itemStatus.dataset.item!==(item??'')){itemStatus.dataset.item=item??'';itemStatus.innerHTML=`${item?itemIcon(item):icon('target')}<span id="item-name">${item?ITEM_LABELS[item]:'EMPTY'}</span><small>ITEM · E</small>`;itemStatus.style.setProperty('--item-color',item?itemColor(item):'#8caa9a');itemStatus.setAttribute('aria-label',item?'보유 아이템: '+ITEM_LABELS[item]+' · ITEM 버튼 또는 E로 사용':'보유 아이템 없음');}
  document.querySelector('.item-button')?.classList.toggle('loaded',!!item&&r.player.itemCooldown<=0);
  itemStatus.classList.toggle('loaded',!!item);itemStatus.classList.toggle('charging',!!item&&r.player.itemCooldown>0);itemStatus.style.setProperty('--item-ready',`${Math.max(0,1-r.player.itemCooldown)*84}%`);const drift=document.querySelector<HTMLElement>('#drift-meter')!;drift.classList.toggle('active',b.drifting);drift.style.setProperty('--drift-color',b.driftCharge>2.4?'#bc8bff':b.driftCharge>1.25?'#ffb052':'#64d8ff');drift.querySelector<HTMLElement>('b')!.style.width=`${b.driftCharge/3.2*100}%`;const count=document.querySelector('#countdown')!;count.textContent=r.countdown>0?String(Math.ceil(r.countdown)):r.time<.7&&!r.practice?'GO!':r.player.destroyed>0?'RESPAWNING':'';count.classList.toggle('go',r.countdown<=0&&r.player.destroyed<=0);const map=document.querySelector<HTMLCanvasElement>('#minimap')!,ctx=map.getContext('2d')!;ctx.clearRect(0,0,220,220);ctx.strokeStyle=r.track.region?'#091c2acc':'#b5c6ba66';ctx.lineWidth=r.track.region?11:5;ctx.beginPath();r.track.samples.forEach((p,i)=>{const x=(p.x-1000)/23.5,y=(p.y-500)/23.5;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.stroke();
  if(r.track.region){
    const road=r.track;
    ctx.lineCap='round';ctx.lineWidth=6;
    for(let i=0,j;i<road.samples.length;i=j){
      const kind=road.material(road.samples[i].s);
      ctx.strokeStyle=surfaces[kind].color;ctx.beginPath();
      for(j=i;j<road.samples.length&&road.material(road.samples[j].s)===kind;j++){
        const p=road.samples[j];ctx.lineTo((p.x-1000)/23.5,(p.y-500)/23.5);
      }
      const last=road.samples[j%road.samples.length];ctx.lineTo((last.x-1000)/23.5,(last.y-500)/23.5);ctx.stroke();
    }
    ctx.strokeStyle='#ffca65';ctx.lineWidth=3;ctx.setLineDash([5,4]);ctx.beginPath();
    for(const p of road.shortcut)ctx.lineTo((p.x-1000)/23.5,(p.y-500)/23.5);
    ctx.stroke();ctx.setLineDash([]);
    if(r.sprint){
      const sector=r.sprint.sector,{start,end}=sector;
      ctx.strokeStyle='#72ffdc';ctx.lineWidth=10;ctx.beginPath();
      const finish=sectorPoint(road,sector,end);
      if(sector.id==='jump'){
        const from=sectorPoint(road,sector,start);
        ctx.moveTo((from.x-1000)/23.5,(from.y-500)/23.5);
        ctx.lineTo((finish.x-1000)/23.5,(finish.y-500)/23.5);
      }else for(const p of road.samples)if(p.s>=start&&p.s<=end)ctx.lineTo((p.x-1000)/23.5,(p.y-500)/23.5);
      ctx.stroke();
      ctx.fillStyle='#fff';ctx.fillRect((finish.x-1000)/23.5-6,(finish.y-500)/23.5-6,12,12);
    }
    for(const car of r.traffic?.cars??[])if(car.visible&&Math.abs(car.seconds)<2.65){
      ctx.fillStyle='#ffcd4c';ctx.strokeStyle='#172535';ctx.lineWidth=2;
      ctx.beginPath();ctx.rect((car.x-1000)/23.5-7,(car.y-500)/23.5-4,14,8);ctx.fill();ctx.stroke();
    }
    if(r.patrol){
      const {site,unit,signal}=r.patrol;
      ctx.fillStyle=signal?'#ffdd44':'#fff';
      ctx.fillRect((site.x-1000)/23.5-4,(site.y-500)/23.5-4,8,8);
      if(unit.opacity>0){
        const x=(unit.x-1000)/23.5,y=(unit.y-500)/23.5;
        ctx.fillStyle='#ff354e';ctx.fillRect(x-8,y-6,8,12);
        ctx.fillStyle='#30bfff';ctx.fillRect(x,y-6,8,12);
      }
    }
  }
  for(const c of r.traffic?.lanes??[])if(c.visible){
    ctx.save();ctx.translate((c.x-1000)/23.5,(c.y-500)/23.5);ctx.rotate(c.heading);
    ctx.fillStyle=c.speed<0?'#ff9551':'#67ffde';ctx.strokeStyle='#172535';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-7,-7);ctx.lineTo(-7,7);ctx.closePath();
    ctx.fill();ctx.stroke();ctx.restore();
  }
  if(r.rockfall){
    for(const mark of r.rockfall.sites)if(mark.remaining>0&&mark.remaining<=ROCK_WARNING){
      ctx.fillStyle='#ff4731';ctx.strokeStyle='#fff290';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc((mark.x-1000)/23.5,(mark.y-500)/23.5,8,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
  }
  for(const car of r.racers){ctx.fillStyle=car.id===r.localId?'#ff874b':'#b6d8cf';ctx.beginPath();ctx.arc((car.body.x-1000)/23.5,(car.body.y-500)/23.5,car.id===r.localId?6:3,0,Math.PI*2);ctx.fill();}
  if(room){const status=document.querySelector('#online-status');if(status)status.textContent=room.message||(r.player.finished?'완주! 다른 드라이버를 기다립니다.':`ONLINE · ${room.ping} ms · DRIVER ${r.localId+1}`);}
  updateRival?.();
  if(import.meta.env.DEV)(window as any).__havocFPS=fps;
}
async function continueTour(choice?:'trial'|'own'|'classic'){
  const plan=tourPlan(),reward=CIRCUITS[0].boss.car;
  if(plan.trial&&!choice){
    modal(`<p class="eyebrow">${CIRCUITS[plan.region].name} / CLASSIC</p><h2>다음 지역 달리기</h2><p class="muted">한 경기만 시승합니다. 기존 차량과 튜닝은 그대로 유지됩니다.</p><div class="pause-options"><button class="primary" data-action="trial">${CARS.find(car=>car.id===reward)!.name} 시승</button><button class="secondary" data-action="own">내 차량으로 출발</button><button class="text-button" data-action="close-modal">취소</button></div>`);
    return;
  }
  if(plan.region!==profile.selectedRegion&&!await commit(next=>{next.selectedRegion=plan.region;}))return;
  mode=choice==='classic'?'classic':plan.mode;
  await startRace(undefined,plan.intro,choice==='trial'?reward:profile.selected);
}
async function endLesson(){
  if(!race?.practice||page!=='race')return;
  race.paused=true;page='loading';controls.clear();controls.enabled=false;
  await commit(next=>{next.harbor.intro=true;});
  await startRace();
}
async function startRace(prepared?:Race,practice=false,car=profile.selected){
  if(race)race.paused=true;
  result=undefined;resultSaved=false;page='loading';
  sound.pauseRace();sound.settings(profile.settings);sound.unlock();ui.className='loading-ui';ui.innerHTML=`<div class="loading-screen"><span class="brand-stripes">///</span><h1>ROAD HAVOC</h1><p>PREPARING ${CIRCUITS[prepared?.track.region??profile.selectedRegion].name}</p><div class="load-bar"><b></b></div><small>노면을 읽고, 코너를 지배하세요.</small></div>`;
  document.body.classList.add('racing');
  if(!scene){try{scene=new RoadScene();scene.profile=profile;scene.controls=controls;scene.onFrame=frame;scene.onFinish=finishRace;scene.onEvent=e=>{if(e.racer===race?.localId&&e.text&&!(e.type==='jump'&&(race.cleanRun?.sector.id==='jump'||race.traffic?.ahead(race.player.s)))&&!(race?.sunset?.charge&&e.text==='IRON CHARGE · DODGE')){const el=document.querySelector('#race-notice');if(el){el.textContent=e.text;el.classList.toggle('rock-safe-notice',e.text==='화산암 회피 성공'||e.text==='보호막으로 낙석 방어'||e.text==='대향차 회피 성공'||e.text.endsWith(' 추월 성공'));el.classList.add('show');clearTimeout(notificationTimer);notificationTimer=window.setTimeout(()=>el.classList.remove('show'),1800);}}};scene.mount();}catch{scene?.renderer?.dispose();scene=undefined;document.querySelector('#game')!.replaceChildren();if(prepared?.networked)throw Error('WebGL');renderHome();toast('게임 화면을 시작하지 못했습니다. WebGL2를 지원하는 브라우저에서 하드웨어 가속을 켜주세요.');return;}}
  scene!.ghost=!prepared&&mode==='time'?await loadGhost(profile.selectedRegion):undefined;
  const next=prepared??(practice?Race.lesson():new Race(car,profile.upgrades[car]??emptyUpgrades(),mode,Date.now(),profile.settings.racers,profile.selectedRegion));
  await prepareCars(next.racers.map(driver=>driver.body.spec));
  if(page!=='loading'||prepared?.networked&&room?.race!==prepared)return;
  race=next;
  if(next.cleanRun)rememberAttempt(next.cleanRun.sector.id);
  sound.beginRace(next.mode,next.track.region);scene!.startRace(race,profile);page='race';hud();controls.clear();controls.enabled=true;
  // Visibility may have changed while the cars or ghost were loading.
  if(document.hidden)interruptRace();
}
function pause(){if(!race||page!=='race')return;if(room){controls.clear();controls.enabled=false;modal(`<p class="eyebrow">ONLINE RACE</p><h2>경기는 계속됩니다.</h2><p class="muted">다른 참가자를 위해 경기를 멈추지 않습니다.</p><div class="pause-options"><button class="primary" data-action="resume">계속 달리기</button><button class="secondary" data-action="online-leave">방 나가기</button></div>`);return;}race.paused=true;controls.clear();controls.enabled=false;sound.pauseRace();modal(`<p class="eyebrow">TAKE A BREATHER</p><h2>RACE PAUSED</h2><p class="muted">${CIRCUITS[race.track.region].name} · ${race.sprint?.sector.title??'LAP '+race.player.lap+' / 3'}</p><div class="pause-options"><button class="primary" data-action="resume">계속 달리기 ${icon('play')}</button><button class="secondary" data-action="settings">${icon('gear')} 설정</button><button class="secondary" data-action="restart">${icon('flag')} 다시 시작</button>${race.rally?'<button class="text-button" data-action="cup">랠리 컵으로</button>':race.cleanRun?'<button class="text-button" data-action="sectors">구간 선택</button>':'<button class="text-button" data-action="quit">차고로 돌아가기</button>'}</div>`,'pause-dialog');}
function resume(){if(!race)return;document.querySelector('.modal-backdrop')?.remove();if(!room){race.paused=false;scene!.lastTime=0;}controls.clear();controls.enabled=true;sound.resumeRace();hud();}
async function finishSector(r:Race){
  const run=r.cleanRun;
  if(!run?.done||r!==race||resultSaved||room)return;
  page='saving';controls.enabled=false;controls.clear();sound.result();
  // commit replaces the profile. Keep the old finish and its matching split together.
  const previous=profile.sectors[run.sector.id];
  const improved=run.time>0&&(!previous||run.time<previous.time);
  const saved=!improved||await commit(next=>recordSector(next,run));
  resultSaved=saved;
  if(saved&&!run.fault)rememberAttempt();
  if(saved&&improved)sound.ui('reward');
  page='result';ui.className='results-ui';
  ui.innerHTML=sectorResult(run,profile.sectors,previous,saved,sectorPace);
}
async function finishRally(r:Race){
  const run=r.rally;
  if(!run?.done||r!==race||resultSaved||room)return;
  page='saving';controls.enabled=false;controls.clear();sound.result();
  const before=profile.cup;
  const saved=!!run.fault||await commit(next=>recordLeg(next,run));
  resultSaved=saved;
  if(saved&&!run.fault){
    document.querySelector('.toast')?.remove();
    sound.ui('reward');
  }
  page='result';ui.className='results-ui cup-results';
  ui.innerHTML=cupCard(profile.cup,{run,before,saved});
}
async function finishRace(r:Race){
  if(r.rally)return finishRally(r);
  if(r.cleanRun)return finishSector(r);
  if(!r.result||r.practice||r!==race||result===r.result)return;
  result=r.result;sound.result();controls.enabled=false;controls.clear();
  if(room){renderOnlineResult();return;}
  await settleResult(r);
}
async function settleResult(r:Race){
  if(!r.result||r!==race||result!==r.result||resultSaved||room)return;
  page='saving';
  const region=r.track.region,entry=profile.tour[region],best=profile.harbor.best;
  const record=!entry.best||result.bestLap<entry.best;
  const prize=result.mode==='boss'&&result.position===1?bossPrize(profile,region):undefined;
  const before=new Set(availableContracts(profile).map(c=>c.id));
  const clubBefore=new Map(CONTRACTS.map(c=>[c.id,clubProgress(profile,c)]));
  const saved=await commit(next=>awardRace(next,region,r.result!));
  if(saved)resultSaved=true;
  const clubReady=saved?availableContracts(profile).filter(c=>!before.has(c.id)).map(c=>c.name):[];
  const clubImproved=saved?CONTRACTS.filter(c=>clubProgress(profile,c)>(clubBefore.get(c.id)??0)&&clubProgress(profile,c)<c.target).map(c=>c.name+' '+clubProgress(profile,c)+'/'+c.target):[];
  if(saved&&r.mode==='time'){
    try{await saveGhost({region,time:result.time,car:r.player.body.spec.id,frames:r.ghostFrames});}
    catch{toast('고스트 기록은 저장되지 않았습니다.');}
  }
  renderResult(saved,record,best,prize,clubReady,clubImproved);
}
function renderResult(saved:boolean,record:boolean,best:number,prize:ReturnType<typeof bossPrize>,clubReady:string[]=[],clubImproved:string[]=[]){
  if(!result)return;
  const r=result,plan=tourPlan(),bossReward=prize?.credits??0;
  const goal=r.mode==='boss'?'':race!.track.region!==0?'이 지역은 선택 목표 없음':
    r.mode==='time'?(r.sector?`항구 ${r.sector.toFixed(2)}초 · ${compareSector(r.sector,best)}`:'미달성 · 유효 구간 기록 없음'):
    `${r.goal?'달성':'미달성'} · ${goals[r.mode]}`;
  const next=plan.complete?plan.hint:plan.trial?plan.hint+' · 3종 완주 시 보스 해금':plan.mode==='boss'?`${CIRCUITS[plan.region].boss.name} 우승 → ${plan.region+1<TOUR_COUNT?CIRCUITS[plan.region+1].name:'월드 챔피언'} · ${plan.hint}`:
    `${CIRCUITS[plan.region].name} / ${plan.mode==='time'?'TIME ATTACK':plan.mode.toUpperCase()} · ${CIRCUITS[plan.region].boss.name}까지 ${plan.remaining}경기`;
  page='result';ui.className='results-ui';ui.innerHTML=`<main class="results-card"><p class="eyebrow">${CIRCUITS[race!.track.region].name} / ${r.mode==='boss'&&!bossUnlocked(profile,race!.track.region)?'1:1 보스 연습':r.mode.toUpperCase()}</p><span class="result-rank">${String(r.position).padStart(2,'0')}<small>${r.position===1?'WINNER':'FINISH'}</small></span><h1>${r.position===1?'YOU OWN THE ROAD.':'EVERY RACE COUNTS.'}</h1><p class="muted">${!saved?'상금과 기록을 저장하지 못했습니다. 아래 버튼으로 같은 경기 결과를 다시 저장할 수 있습니다.':record?'새로운 베스트 랩 기록을 세웠습니다.':'튜닝하고, 다시 도전하고, 한계를 넘으세요.'}</p><div class="result-timing"><span>RACE TIME<strong>${time(r.time)}</strong></span><span>BEST LAP<strong>${time(r.bestLap)}</strong></span></div><details><summary>${rivalSummary(r)}</summary><div class="result-stats">${[['최고 속도',Math.round(r.speed*.48)+' KM/H'],['드리프트',Math.round(r.drift/10)+' M'],['니트로 사용',r.boosts],['차량 파괴',r.kills],['근접 추월',r.near],['체공 시간',r.air.toFixed(1)+' S']].map(([label,value])=>`<span>${label}<strong>${value}</strong></span>`).join('')}</div></details><div class="result-badges">${r.clean?'<span>CLEAN RACE</span>':''}${r.noRespawn?'<span>NO RESPAWN</span>':''}${saved&&record?'<span>NEW RECORD</span>':''}${r.comeback?'<span>VICTORY</span>':''}</div>${goal?`<p class="goal-result">선택 목표 · ${goal}</p>`:''}${saved&&prize?`<p class="goal-result">첫 우승 · ${prizeText(prize)}</p>`:''}<div class="reward"><span>기본 상금 <b>${number(r.base)}</b><br>실력 보너스 <b>+ ${number(r.bonus)}</b>${bossReward?`<br>보스 첫 격파 <b>+ ${number(bossReward)}</b>`:''}</span><strong>${saved?' + '+number(r.total+bossReward)+' CR':'저장 실패 · 미지급'}</strong></div>${saved&&(availableContracts(profile).length||clubImproved.length)?`<div class="club-result"><span>${clubReady.length?'새 과제 달성 · '+clubReady.join(' / '):availableContracts(profile).length?'클럽 과제 보상 대기':'클럽 과제 진행'}</span>${clubImproved.length?`<small>${clubImproved.join(' · ')}</small>`:''}<button class="secondary" data-action="club">${availableContracts(profile).length?'보상 '+availableContracts(profile).length+'개 받기':'도전 과제 확인'} →</button></div>`:''}${!saved?`<button class="primary retry-save" data-action="retry-result">상금 · 기록 다시 저장 ${icon('check')}</button>`:''}<p class="next-hint">${next}</p><div class="result-actions"><button class="secondary" data-action="quit">차고</button><button class="secondary" data-action="restart">다시 도전</button><button class="primary" data-action="continue">다음 경기</button></div><div><button class="text-button" data-action="championship">월드 투어</button> · <button class="text-button" data-action="home">홈</button></div></main>`;}

function onlineMenu(){
  modal(`<p class="eyebrow">FRIENDS / ONLINE</p><h2>함께 달릴 시간.</h2><p class="muted">2–4명이 방 코드로 참가합니다. 빈자리는 AI가 채워 총 8대가 경주합니다.</p><div class="online-form"><label>경기 차량<select id="online-car">${CARS.map(c=>`<option value="${c.id}" ${c.id===profile.selected?'selected':''}>${c.name}</option>`).join('')}</select></label><button class="primary" data-action="online-host">새 방 만들기 ${icon('flag')}</button><div class="online-divider">또는 친구의 방에 참가</div><label>8자리 방 코드<input id="online-code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="예: AB3D7K9M" aria-describedby="online-help"></label><button class="secondary" data-action="online-join">방 참가하기 ${icon('arrow')}</button><p class="muted" id="online-help">온라인에서는 모든 차량을 기본 성능으로 사용할 수 있습니다. 개인 상금·기록에는 반영되지 않습니다. 인터넷 연결이 필요하며, 일부 회사·학교 네트워크에서는 접속이 제한될 수 있습니다.</p></div>`);
}
function connectOnline(join=false){
  const code=document.querySelector<HTMLInputElement>('#online-code')?.value.trim().toUpperCase(),car=document.querySelector<HTMLSelectElement>('#online-car')?.value??profile.selected;
  if(join&&!/^[A-HJ-NP-Z2-9]{8}$/.test(code??'')){toast('방 코드 8자리를 확인해 주세요.');document.querySelector<HTMLInputElement>('#online-code')?.focus();return;}
  leaveOnline();mode='classic';const current=room=new OnlineRoom(car,join?code:undefined,profile.selectedRegion);
  current.onChange=()=>{if(room!==current)return;if(current.race?.paused)controls.clear();if(current.status==='lobby'||current.status==='connecting')renderLobby();else{const el=document.querySelector('#online-status');if(el)el.textContent=current.message;}};
  current.onStart=async r=>{await startRace(r);if(current.closed)r.paused=true;};
  current.onError=message=>{if(room!==current)return;leaveOnline();renderHome();modal(`<p class="eyebrow">ONLINE CONNECTION</p><h2>연결이 종료되었습니다.</h2><p id="connection-error" class="muted"></p><button class="primary" data-action="online-menu">다시 연결</button>`);document.querySelector('#connection-error')!.textContent=message;};
  renderLobby();
}
function renderLobby(){
  if(!room)return;page='online';controls.enabled=false;controls.clear();if(race)race.paused=true;document.body.classList.remove('racing');sound.garage();ui.className='menu';
  const own=room.members.find(m=>m.peer===room!.peer.id),ready=room.status==='lobby',canStart=room.host&&room.members.length>=2&&room.members.every(m=>m.ready);
  ui.innerHTML=`<main class="online-lobby"><p class="eyebrow">ROAD HAVOC / PRIVATE ROOM</p><h1>THE STARTING GRID.</h1><label class="circuit-picker">온라인 주행 코스<select id="online-region" ${room.host&&ready?'':'disabled'}>${regionOptions(room.region)}</select></label><p class="muted" role="status">${room.message}</p><div class="room-code"><span>ROOM CODE</span><strong>${ready?room.code:'CONNECTING…'}</strong><button class="secondary" data-action="online-copy" ${ready?'':'disabled'}>코드 복사</button></div><div class="online-roster">${Array.from({length:4},(_,i)=>{const member=room!.members[i],car=CARS.find(c=>c.id===member?.car);return `<article class="online-driver ${member?'joined':''}"><span class="eyebrow">DRIVER ${i+1}${i===0?' · HOST':''}${member?.peer===room!.peer.id?' · YOU':''}</span>${car?`<img src="${carImage(car.id)}" alt="${car.name}"><strong>${car.name}</strong><span class="${member?.ready?'orange':'muted'}">${member?.ready?'준비 완료':'준비 중'}</span>`:'<div class="empty-driver">+</div><strong>친구를 기다리는 중</strong><span class="muted">빈자리는 AI가 참가합니다.</span>'}</article>`;}).join('')}</div><div class="online-actions">${ready&&!room.host?`<button class="primary" data-action="online-ready">${own?.ready?'준비 취소':'준비 완료'}</button>`:''}${room.host?`<button class="primary" data-action="online-start" ${canStart?'':'disabled'}>경기 시작 ${icon('flag')}</button>`:''}<button class="secondary" data-action="online-leave">방 나가기</button></div><p class="muted">3 LAPS · 8 DRIVERS · 기본 성능 · 첫 참가자 완주 후 최대 45초<br>호스트는 경기 중 이 화면을 열어 두세요.</p></main>`;
}
function leaveOnline(){room?.close();room=undefined;if(race?.networked)race.paused=true;controls.clear();controls.enabled=false;}
function resetPlayer(){if(room)room.reset();else if(race)race.reset(race.player);}
function renderOnlineResult(){
  if(!race||!room)return;page='result';ui.className='results-ui';const standings=race.standings;
  ui.innerHTML=`<main class="results-card"><p class="eyebrow">${CIRCUITS[race.track.region].name} / ONLINE</p><span class="result-rank">${String(standings.indexOf(race.player)+1).padStart(2,'0')}<small>${race.player.finished?'FINISH':'DNF'}</small></span><h1>RACE COMPLETE.</h1><div class="online-results">${standings.map((r,i)=>`<div class="${r.id===race!.localId?'orange':''}"><b>${i+1}</b><span>${r.id===race!.localId?'YOU':r.name}${race!.humanIds.has(r.id)?' · ONLINE':' · AI'}</span><strong>${r.finished?time(r.finished):'DNF'}</strong></div>`).join('')}</div><p class="muted">친구 경기의 결과입니다. 개인 크레딧과 기록은 유지됩니다.</p><div class="result-actions"><button class="secondary" data-action="online-leave">방 나가기</button>${room.host?'<button class="primary" data-action="online-again">같은 방에서 재경기</button>':'<span class="muted">호스트의 재경기를 기다리는 중</span>'}</div></main>`;
}

ui.addEventListener('pointerdown',()=>sound.unlock(),{passive:true});
ui.addEventListener('input',event=>{const target=event.target as HTMLInputElement;if(target.type==='range'&&target.closest('.audio-settings')){const output=target.parentElement?.querySelector('output');if(output)output.textContent=Math.round(Number(target.value)*100)+'%';}});
ui.addEventListener('click',async event=>{
  const download=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-offline]');
  if(download && !download.disabled)return offlineAction(download.dataset.offline!);
  const el=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');if(!el||el.disabled||page==='loading'||page==='saving')return;const action=el.dataset.action;
  if(page!=='race'&&!(['style-outcome','claim-contract','style-equip','style-clear','style-redeem'].includes(action??'')))sound.ui();
  if(['home','garage','tuning','championship','club','club-styles'].includes(action!)){tourKey=undefined;leaveOnline();if(race)race.paused=true;controls.enabled=false;document.body.classList.remove('racing');}
  if(action==='offline'&&page==='home'){
    const dialog=modal(offlineDialog,'offline-dialog');
    dialog.querySelector('.modal')!.setAttribute('aria-label','오프라인 플레이');
    showOfflineStatus();
  }
  if(action==='home')renderHome();
  if(action==='garage'||action==='compare-cars'){
    returnToSetup=action==='compare-cars';
    tourKey=undefined;
    renderGarage();
  }
  if(action==='garage-race'){renderHome();raceMenu();}
  if(action==='garage-back'){renderGarage(garageSelection);window.scrollTo(0,0);}
  if(action==='tuning')renderGarage(el.dataset.car??profile.selected,true);
  if(action==='view-car'||action==='preview-pick')renderGarage(el.dataset.car!,page==='tuning'&&profile.owned.includes(el.dataset.car!));
  if(action==='online-menu')onlineMenu();if(action==='online-host')connectOnline();if(action==='online-join')connectOnline(true);if(action==='online-ready')room?.ready();if(action==='online-start')room?.start();if(action==='online-again')room?.rematch();if(action==='online-copy'&&room){try{await navigator.clipboard.writeText(room.code);toast('방 코드를 복사했습니다.');}catch{toast('화면의 방 코드를 친구에게 보내주세요.');}}if(action==='online-leave'){leaveOnline();renderHome();}if(action==='race-menu'){if(mode==='boss')mode='classic';raceMenu();}if(action==='start'){tourKey=undefined;await startRace();}
  if(action==='cup'){
    if(page!=='home'){if(race)race.paused=true;renderHome();}
    const dialog=modal(cupCard(profile.cup),'cup-dialog');
    dialog.querySelector('.modal')!.setAttribute('aria-label','랠리 컵');
  }
  if(action==='cup-start'||action==='cup-double'){
    const legs=profile.cup.current,policy=nextDouble(legs);
    const double=policy==='forced'||policy==='choice'&&action==='cup-double';
    await startRace(Race.rallyStage(stages[legs.length],double));
  }
  if(action==='cup-save'&&race&&page==='result')await finishRally(race);
  if(action==='sectors'||action==='sector-select'){
    if(page!=='home'){if(race)race.paused=true;renderHome();}
    showSectors(sectors.find(s=>s.id===el.dataset.sector));
  }
  if(action==='sector-pace'){
    sectorPace=!sectorPace;
    el.setAttribute('aria-checked',String(sectorPace));
    try{localStorage.setItem(paceKey,sectorPace?'1':'0');}catch{/* keep the choice for this session */}
  }
  if(action==='sector-start'||action==='retry-drive'){
    const selected=sectors.find(s=>s.id===el.dataset.sector);
    if(selected){tourKey=undefined;await startRace(Race.sector(selected));}
  }
  if(action==='retry-sector-save'&&race&&page==='result')await finishSector(race);
  if(action==='restart'&&race){
    if(race.rally)await startRace(Race.rallyStage(race.rally.sector,race.rally.double));
    else if(race.cleanRun)await startRace(Race.sector(race.cleanRun.sector));
    else await startRace(undefined,race.practice,race.practice?profile.selected:race.player.body.spec.id);
  }
  if(action==='continue')await continueTour();
  if(action==='trial'||action==='own'||action==='classic')await continueTour(action);
  if(action==='skip')await endLesson();
  if(action==='restore-steering'){
    const select=ui.querySelector<HTMLSelectElement>('#steering-mode')!;
    select.value=defaults().settings.controls;
    select.focus({preventScroll:true});
    toast('Tap to Steer를 선택했습니다. 설정 저장을 눌러 적용하세요.');
  }
  if(action==='club')renderClub('contracts');if(action==='club-styles')renderClub('styles');
  if(action==='claim-contract'){
    let claimed=false;const id=el.dataset.contract!;
    const saved=await commit(p=>{claimed=claimContract(p,id);});
    if(saved){renderClub('contracts');if(claimed){sound.ui('reward');toast('스타일 토큰 +'+contractById(id)!.reward+' ST');}}
  }
  if(action==='start-contract'){
    const c=contractById(el.dataset.contract!);
    if(c&&'region' in c&&await commit(p=>{p.selectedRegion=c.region;})){mode=c.mode;raceMenu();}
  }
  if(action==='style-redeem'){
    const id=el.dataset.style!;let unlocked=false;
    const saved=await commit(p=>{unlocked=redeemStyle(p.club,id);});
    if(saved){renderClub('styles');if(unlocked){sound.ui('reward');toast(styleById(id)!.label+' 해금 · 차량에 장착할 수 있습니다.');}}
  }
  if(action==='style-buy')mockStyleDialog(el.dataset.style!);
  if(action==='style-outcome'){
    const pack=styleById(el.dataset.style!),outcome=el.dataset.outcome;
    if(!pack||!['success','failure','cancel','pending'].includes(outcome??'')||busy)return;
    const purchase=await new MockStyleBilling(outcome as 'success'|'failure'|'cancel'|'pending').purchase(pack.sku);
    if(purchase.status!=='success'){renderClub('styles');toast(purchase.status==='pending'?'보류 상태 · 지급 없음':purchase.status==='failure'?'실패 상태 · 지급 없음':'구매 취소 · 지급 없음');return;}
    let granted=false;
    const saved=await commit(p=>{granted=grantMockPurchase(p.club,purchase);});
    if(saved){renderClub('styles');if(granted)sound.ui('reward');toast(granted?'모의 구매 성공 · 외형 해금 완료':'이미 보유한 테마입니다.');}
  }
  if(action==='style-equip'||action==='style-clear'){
    const id=el.dataset.car??profile.selected,styleId=action==='style-equip'?el.dataset.style!:null;
    let equipped=false;
    const saved=await commit(p=>{equipped=equipStyle(p,id,styleId);});
    if(saved){if(page==='tuning')renderGarage(id,true);else renderClub('styles');if(equipped){sound.ui('equip');toast(styleId?'다음 싱글 경기부터 테마가 적용됩니다.':'기존 외형으로 복원했습니다.');}}
  }
  if(action==='backup-export')downloadBackup();if(action==='backup-recovery'&&recoveryProfile)downloadBackup(recoveryProfile);if(action==='backup-import'&&page!=='race')document.querySelector<HTMLInputElement>('#backup-file')?.click();if(action==='backup-confirm')await restoreBackup();if(action==='backup-cancel'){pendingBackup=undefined;settings();}if(action==='retry-result'&&race&&page==='result')await settleResult(race);if(action==='settings')settings();if(action==='achievements')achievements();if(action==='championship')championship();if(action==='help')help();
  if(action==='tour-event'||action==='free-region'){const region=Number(el.dataset.region);if(await commit(p=>{p.selectedRegion=region;})){mode=action==='tour-event'?el.dataset.mode as Mode:'classic';raceMenu();}}
  if(action==='close-modal'){
    if(el.closest('.cup-dialog'))ui.querySelector<HTMLButtonElement>('[data-action=cup]')?.focus({preventScroll:true});
    if(el.closest('.sector-dialog'))ui.querySelector<HTMLButtonElement>('[data-action=sectors]')?.focus({preventScroll:true});
    if(el.closest('.race-dialog'))ui.querySelector<HTMLButtonElement>('[data-action=race-menu]')?.focus({preventScroll:true});
    if(el.closest('.offline-dialog'))ui.querySelector<HTMLButtonElement>('[data-action=offline]')?.focus();
    pendingBackup=undefined;document.querySelector('.modal-backdrop')?.remove();if(page==='race'&&(race?.paused||room))room?resume():pause();}
  if(action==='select-car'&&profile.owned.includes(el.dataset.car!)){
    const saved=await commit(p=>{p.selected=el.dataset.car!;});
    if(saved&&returnToSetup){renderHome();raceMenu();}
    else renderGarage(el.dataset.car!);
  }
  if(action==='buy-car'){const car=CARS.find(c=>c.id===el.dataset.car)!;if(await commit(p=>{if(p.credits>=car.price&&!p.owned.includes(car.id)){p.credits-=car.price;p.owned.push(car.id);p.upgrades[car.id]=emptyUpgrades();p.selected=car.id;}})){toast(`${car.name} 차고에 추가됨`);renderGarage(car.id);}}
  if(action==='upgrade'){const part=el.dataset.part as Part,id=garageSelection;await commit(p=>{const u=p.upgrades[id],cost=upgradeCost(u[part]);if(u[part]<10&&p.credits>=cost){p.credits-=cost;u[part]++;}});renderGarage(id,true);}
  if(action==='paint'){const id=garageSelection,color=el.dataset.color!;await commit(p=>{if(color==='original'){delete p.paints[id];equipStyle(p,id,null);}else {const reward=CIRCUITS.some((c,i)=>p.tour[i].boss&&c.boss.car===id&&c.boss.color===color),cost=reward?0:300;if(p.credits>=cost&&p.paints[id]!==color){p.credits-=cost;p.paints[id]=color;equipStyle(p,id,null);}}});renderGarage(id,true);toast(appearance(profile,id).pack?'테마 적용 중 · 테마 해제 후 기존 도색이 표시됩니다.':'다음 레이스에 도색이 적용됩니다.');}
  if(action==='cosmetic'){const id=garageSelection,key=el.dataset.cosmetic!;await commit(p=>{const list=p.cosmetics[id]??=[];if(!list.includes(key)&&p.credits>=500){p.credits-=500;list.push(key);}});renderGarage(id,true);}
  if(action==='pause')pause();if(action==='resume')resume();if(action==='reset')resetPlayer();if(action==='quit'){race!.paused=true;sound.garage();renderGarage();document.body.classList.remove('racing');}
});
ui.addEventListener('change',async event=>{const target=event.target as HTMLSelectElement;if(target.id==='online-region')room?.setRegion(Number(target.value));if(target.id==='backup-file'){const input=target as unknown as HTMLInputElement,file=input.files?.[0];if(file){input.value='';await offerRestore(file);}}});
ui.addEventListener('submit',async event=>{if((event.target as HTMLFormElement).id!=='settings-form')return;event.preventDefault();const data=new FormData(event.target as HTMLFormElement);const saved=await commit(p=>{for(const key of ['volume','musicVolume','engineVolume','effectsVolume','rotation','buttonSize','controlHeight','racers'] as const)p.settings[key]=Number(data.get(key));for(const key of ['music','autoThrottle','shake'] as const)p.settings[key]=data.get(key)==='on';p.settings.quality=data.get('quality') as Profile['settings']['quality'];p.settings.controls=data.get('controls') as Profile['settings']['controls'];});if(!saved)return;sound.settings(profile.settings);document.querySelector('.modal-backdrop')?.remove();if(scene){scene.profile=profile;scene.resize();}if(page==='race')pause();else if(page==='garage'||page==='tuning')renderGarage(garageSelection,page==='tuning');else if(page==='club')renderClub();else renderHome();toast('설정을 저장했습니다.');});
window.addEventListener('keydown',event=>{if(!event.repeat)sound.unlock();},{passive:true});
ui.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&page!=='race'&&!event.repeat)ui.querySelector<HTMLButtonElement>('.modal-close')?.click();
  if(event.key==='Tab'){const modal=document.querySelector('.modal');if(modal){const elements=Array.from(modal.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')).filter(el=>el.getClientRects().length&&!el.closest('[inert]'));const first=elements[0],last=elements.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}}if((event.key==='Enter'||event.key===' ')&&(event.target as HTMLElement).getAttribute('role')==='button'){event.preventDefault();(event.target as HTMLElement).click();}});
controls.onPause=()=>{if(page==='race')(room?document.querySelector('.modal-backdrop'):race?.paused)?resume():pause();};controls.onReset=()=>resetPlayer();
function interruptRace(){
  if(room)controls.clear();
  else if(page==='race'&&race&&!race.paused)pause();
}
document.addEventListener('visibilitychange',()=>{
  sound.setHidden(document.hidden);
  room?.hold(document.hidden);
  if(document.hidden)interruptRace();
});
window.addEventListener('blur',interruptRace);
// A mobile browser can resize for its toolbar. Only a device turn warrants a pause.
if('onorientationchange' in window)window.addEventListener('orientationchange',interruptRace);
else screen.orientation?.addEventListener('change',interruptRace);
window.addEventListener('pagehide',event=>{
  sound.setHidden(true);
  if(event.persisted)interruptRace();
  controls.clear();room?.close();
});
window.addEventListener('pageshow',()=>sound.setHidden(document.hidden));
window.addEventListener('contextmenu',e=>{if(page==='race')e.preventDefault();});
ui.innerHTML='<div class="loading-screen"><h1>ROAD HAVOC</h1><p>IGNITION ON</p></div>';
profile=await loadProfile();sound.settings(profile.settings);renderHome();if(storageWarning)toast(storageWarning);
setupOffline(()=>page==='home'&&!busy&&!room&&!!ui.querySelector('.offline-dialog'));
// Development-only hooks exercise the real simulation and renderer in repeatable browser tests.
if(import.meta.env.DEV)(window as any).__havoc={get race(){return race;},get profile(){return profile;},get scene(){return scene;},get room(){return room;},get audio(){return sound.debug();},start:startRace,home:renderHome,garage:renderGarage,items:ITEMS,autopilot(value=true){if(race)race.playerAutopilot=value;},setItem(item:string){if(race&&ITEMS.includes(item as any)){race.player.item=item as any;race.player.itemCooldown=0;}},async save(){await saveProfile(profile);},step(seconds:number){if(race){for(let i=0;i<seconds*120;i++)race.update();}},goto(fraction:number){if(!race)return;const track=race.track,p=track.at(track.length*fraction),r=race.player,b=r.body;b.x=b.px=p.x;b.y=b.py=p.y;b.heading=b.previousHeading=p.heading;b.vx=Math.cos(p.heading)*400;b.vy=Math.sin(p.heading)*400;r.s=r.previousS=p.s;r.progress=p.s;r.gate=Math.floor(fraction*track.gates)+1;r.hint=-1;},pause(){pause();},resume(){resume();}};
