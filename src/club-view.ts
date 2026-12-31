import {CARS} from './data.ts';
import {CIRCUITS} from './circuits.ts';
import {CONTRACTS,STYLE_PACKS,availableContracts,progress,tokens,ownsStyle,appearance,type StylePack} from './club.ts';
import type {Profile} from './storage.ts';
export type ClubTab='contracts'|'styles';
const modeLabel={classic:'일반 경기',combat:'전투 경기',time:'타임 어택'} as const;
const chips=(n:number)=>`<span class="club-token"><span aria-hidden="true">◆</span> ${n} ST</span>`;
function stylePreview(pack:StylePack){
  return `<svg class="style-car" viewBox="0 0 180 120" role="img" aria-label="${pack.label} 색상과 장식 도안">
    <ellipse cx="90" cy="108" rx="55" ry="7" fill="#050b11" opacity=".65"/>
    ${pack.parts.some(p=>p==='glow')?'<ellipse cx="90" cy="65" rx="57" ry="46" fill="#70ffe0" opacity=".32"/>':''}
    <g fill="#070e16" stroke="#839da4" stroke-width="1.5"><rect x="46" y="30" width="13" height="25" rx="3"/><rect x="121" y="30" width="13" height="25" rx="3"/><rect x="46" y="82" width="13" height="23" rx="3"/><rect x="121" y="82" width="13" height="23" rx="3"/></g>
    <path d="M78 9h24l12 10 9 22 4 49-8 19H61l-8-19 4-49 9-22Z" fill="${pack.color}" stroke="${pack.accent}" stroke-width="2"/>
    <path d="m72 35 6-12h24l6 12 5 13H67Z" fill="#132b38" stroke="#e2f0f0" stroke-opacity=".35" stroke-width="1.5"/>
    <path d="M66 54h48l-4 27H70Z" fill="#13222f" opacity=".9"/><path d="M67 87h46l-3 12H70Z" fill="#233d49"/>
    <g stroke="#f5f9e7" stroke-width="3"><path d="M64 20h9M107 20h9"/></g><g stroke="#ff654f" stroke-width="3"><path d="M63 104h12M105 104h12"/></g>
    ${pack.parts.some(p=>p==='stripe')?'<path d="M85 9v14M95 9v14M85 99v10M95 99v10" stroke="#fff1ce" stroke-width="3"/>':''}
    ${pack.parts.some(p=>p==='decal')?'<path d="m90 12 5 7-5 7-5-7Z" stroke="#fff5d9" stroke-width="1.5" fill="none"/>':''}
    ${pack.parts.some(p=>p==='wing')?'<path d="M55 101h70v5H55Z" fill="#172c35" stroke="#71888d"/>':''}
    ${pack.parts.some(p=>p==='exhaust')?'<g fill="#bacdcc"><rect x="75" y="108" width="5" height="6" rx="1"/><rect x="100" y="108" width="5" height="6" rx="1"/></g>':''}
    ${pack.parts.some(p=>p==='wheels')?'<g fill="#e4c47e"><path d="M47 39h6v11h-6zM127 39h6v11h-6zM47 88h6v11h-6zM127 88h6v11h-6z"/></g>':''}
  </svg>`;
}
export function clubTeaser(profile:Profile){
  const claimable=availableContracts(profile).length;
  return `<button class="club-teaser" data-action="club"><span><small>ROAD HAVOC / DRIVER CLUB</small><strong>도전 과제 & 스타일 상점</strong><span>완주와 기술로 스타일 토큰을 모으세요. ${claimable?claimable+'개 보상 수령 가능':'과제는 언제든 도전할 수 있어요.'}</span></span><span class="club-teaser-balance">${chips(tokens(profile.club))}<b aria-hidden="true">→</b></span></button>`;
}
export function renderClubContent(profile:Profile,tab:ClubTab){
  const count=profile.club.claimed.length,ready=availableContracts(profile).length,car=CARS.find(c=>c.id===profile.selected)!;
  const equipped=appearance(profile,car.id).pack;
  return `<main class="club-main"><section class="club-heading"><div><p class="eyebrow">ROAD HAVOC / DRIVER CLUB</p><h1>DRIVE. EARN. <span>STYLE.</span></h1><p>상시 도전 과제와 수집형 외형. 결제 없이 모든 스타일에 도전할 수 있습니다.</p></div><div class="club-wallet"><small>STYLE TOKENS</small>${chips(tokens(profile.club))}<span>외형 해금 전용 · 성능과 무관</span></div></section>
    <div class="club-tabs" aria-label="드라이버 클럽 메뉴"><button data-action="club" aria-pressed="${tab==='contracts'}">도전 과제 <small>${ready?ready+' 수령 가능':count+' / '+CONTRACTS.length}</small></button><button data-action="club-styles" aria-pressed="${tab==='styles'}">스타일 상점 <small>${STYLE_PACKS.filter(p=>ownsStyle(profile.club,p.id)).length} / ${STYLE_PACKS.length}</small></button></div>
    ${tab==='contracts'?`<section class="club-intro"><h2>DRIVER CONTRACTS</h2><p>기간 제한 없이 싱글 완주 기록이 쌓입니다. 각 보상은 한 번만 받을 수 있어요. 온라인 대전은 제외됩니다.</p><div class="club-progress-summary"><span>${count} / ${CONTRACTS.length} 수령 완료</span><progress value="${count}" max="${CONTRACTS.length}" aria-label="과제 보상 수령 진행률"></progress></div></section>
       <div class="contract-grid">${CONTRACTS.map((c,i)=>{
         const value=progress(profile,c),claimed=profile.club.claimed.includes(c.id),done=value>=c.target,status=claimed?'수령 완료':done?'보상 수령 가능':'진행 중';
         return `<article class="contract-card ${claimed?'claimed':done?'claimable':''}"><div class="contract-head"><span class="eyebrow">CONTRACT ${String(i+1).padStart(2,'0')}</span>${chips(c.reward)}</div><h3>${c.name}</h3><p>${c.description}</p>
           ${'region' in c?`<span class="contract-route">${CIRCUITS[c.region].name} · ${modeLabel[c.mode]}</span>`:'<span class="contract-route">모든 싱글 기록</span>'}
           <div class="contract-progress"><progress value="${value}" max="${c.target}" aria-label="${c.name} 진행률"></progress><strong>${value} / ${c.target}</strong></div><div class="contract-action"><span>${status}</span>${claimed?'<span class="club-done" aria-hidden="true">✓</span>':done?`<button class="primary" data-action="claim-contract" data-contract="${c.id}">보상 받기</button>`:'region' in c?`<button class="secondary" data-action="start-contract" data-contract="${c.id}">도전 시작 →</button>`:'<button class="secondary" data-action="race-menu">빠른 경기 →</button>'}</div></article>`;
       }).join('')}</div>`:`<section class="club-intro"><h2>GARAGE STYLES</h2><p>컬러와 장식 도안을 확인해 보세요. ST를 모아 해금하거나 모의 인앱 결제로 시험할 수 있습니다. 모든 테마는 성능에 영향을 주지 않습니다.</p><div class="club-car"><span>현재 차량 <strong>${car.name}</strong><small>${equipped?'적용 중 · '+equipped.label:'기본 외형 사용 중'}</small></span>${equipped?'<button class="secondary" data-action="style-clear">테마 해제</button>':'<button class="secondary" data-action="garage">차량 변경</button>'}</div></section>
       <div class="style-grid">${STYLE_PACKS.map((pack,i)=>{
         const owned=ownsStyle(profile.club,pack.id),active=equipped?.id===pack.id,canRedeem=tokens(profile.club)>=pack.cost;
         return `<article class="style-card ${active?'equipped':''}" style="--pack-color:${pack.color};--pack-accent:${pack.accent}"><div class="style-visual"><span class="eyebrow">STYLE / ${String(i+1).padStart(2,'0')}</span>${stylePreview(pack)}<div class="style-samples"><i style="background:${pack.color}"></i><i style="background:${pack.accent}"></i><small>컬러 · 장식 도안</small></div></div><div class="style-info"><span class="style-state">${active?'장착 중':owned?'보유':'외형 전용'}</span><h3>${pack.name}</h3><b>${pack.label}</b><p>${pack.description}</p><div class="style-actions">${owned?`<button class="${active?'secondary':'primary'}" data-action="${active?'style-clear':'style-equip'}" data-style="${pack.id}">${active?'테마 해제':'현재 차량에 장착'}</button>`:`<button class="primary" data-action="style-redeem" data-style="${pack.id}" ${canRedeem?'':'disabled'}>${pack.cost} ST 해금</button><button class="secondary" data-action="style-buy" data-style="${pack.id}">모의 구매</button>`}</div></div></article>`;
       }).join('')}</div><aside class="club-disclaimer"><strong>모의 상점 · 실제 결제 없음</strong><p>한 번 해금한 테마는 보유한 모든 차량에 무료로 다시 장착할 수 있으며, 기본 도색과 기존 부품은 그대로 보존됩니다. 싱글 경기에서만 테마가 표시되고 온라인 차량 성능은 동일합니다. 광고, 현금 결제, 확률형 상품 및 유료 크레딧은 연결하지 않았습니다.</p></aside>`}</main>`;
}
