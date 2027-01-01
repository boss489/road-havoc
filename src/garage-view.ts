import { CIRCUITS } from './circuits.ts';
import { CARS, type Mode } from './data.ts';
import { comparison, metrics, type Metric } from './driving-test.ts';
import type { Profile } from './storage.ts';
import { surfaces } from './terrain.ts';
import { courseArt } from './tour.ts';

type Graphics={icon:(key:string)=>string;carImage:(id:string)=>string;number:(n:number)=>string};

export function collection(profile:Profile,id:string,{icon,carImage,number}:Graphics){
  const car=CARS.find(c=>c.id===id)!;
  return `<div class="collection">
    <section class="car-stage" style="--car-color:${car.color}">
      <div class="stage-ring"></div><div class="stage-lines"></div>
      <p class="eyebrow">${car.tag}</p><h2>${car.name}</h2>
      <img class="showcase-car" src="${carImage(id)}" alt="${car.name}"/>
      <span class="car-number">${String(CARS.indexOf(car)+1).padStart(2,'0')}</span>
      <div class="stage-bottom"><span>${profile.selected===id?'현재 차량':profile.owned.includes(id)?'보유 차량':'구매 전 비교'}</span><span>${profile.owned.length} / ${CARS.length} 보유</span></div>
    </section>
    <div class="car-roster" role="group" aria-label="옆으로 밀어 차량 비교">
      ${CARS.map(item=>`<button class="car-tile ${item.id===id?'selected':''}" aria-pressed="${item.id===id}" data-action="view-car" data-car="${item.id}">
        <img src="${carImage(item.id)}" alt=""><span><strong>${item.name}</strong>
        <small>${profile.selected===item.id?'현재 차량':profile.owned.includes(item.id)?'보유':number(item.price)+' CR'}</small></span>
        ${profile.owned.includes(item.id)?'':icon('lock')}</button>`).join('')}
    </div>
  </div>`;
}

function readings(test:ReturnType<typeof comparison>){
  const {preview,reference,baseline,compare,priority}=test;
  const heading=test.basis==='surface'?surfaces[test.kind].label:test.basis==='tuning'&&compare?'튜닝 후':preview.car.name;
  const rows=(Object.keys(metrics) as Metric[]).map(key=>{
    const {digits,lower,label,unit}=metrics[key];
    const a=reference[key],b=preview.values[key],delta=b-a;
    const direction=delta===0?'same':(delta<0)===lower?'gain':'loss';
    return `<tr class="${key===priority?'priority':''}">
      <th scope="row">${label} <small>${unit}</small></th>
      ${compare?`<td>${a.toFixed(digits)}</td>`:''}
      <td class="reading">${b.toFixed(digits)}</td>
      ${compare?`<td class="${direction}">${delta===0?'—':(delta>0?'+':'−')+Math.abs(delta).toFixed(digits)+(key==='recovery'?'%p':'')}</td>`:''}
    </tr>`;
  });
  return `<table class="readings">
    <caption>${surfaces[test.kind].label}에서 측정한 ${preview.car.name} 성능${compare?' · '+baseline+' 대비 차이':''}</caption>
    <thead><tr><th scope="col">평지 · 니트로 끔</th>
      ${compare?`<th scope="col">${baseline}</th>`:''}
      <th scope="col" class="reading">${heading}</th>
      ${compare?'<th scope="col">차이</th>':''}</tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>
  <p class="conditions">가속 0→100 · 제동 100→0 km/h · 옆미끄럼 0.2초</p>`;
}

export function comparisonView(profile:Profile,id:string,mode:Mode,returning:boolean,style:string|undefined,{icon,number}:Graphics){
  const region=profile.selectedRegion,owned=profile.owned.includes(id);
  const test=comparison(profile,id,region,mode);
  const {preview:{car},pick,priority,kind}=test;
  const tip=`<img alt="" src="${courseArt(region)}">
    <span><small>${CIRCUITS[region].name} · ${surfaces[kind].label}</small>
      <strong>${metrics[priority].reason} 추천 · ${pick.name}</strong></span>`;
  const current=profile.selected===id;
  return `<div class="test-bench" aria-live="polite">
    ${pick.id===id?`<div class="car-pick">${tip}${icon('check')}</div>`:
      `<button class="car-pick" data-action="preview-pick" data-car="${pick.id}" aria-label="${CIRCUITS[region].name} ${surfaces[kind].label} · ${metrics[priority].reason} 추천 차량 ${pick.name} 비교">${tip}${icon('right')}</button>`}
    ${readings(test)}
    <div class="purchase-panel">
      ${owned?`
        <button class="primary" data-action="${current?'garage-race':'select-car'}" data-car="${id}">
          ${current?'경기 설정':returning?'선택 후 복귀':'차량 선택'} ${icon('arrow')}</button>
        <button class="secondary" data-action="tuning" data-car="${id}">${icon('tune')} 성능 · 외형 튜닝</button>`:`
        <div class="price">${number(car.price)} <small>CR</small></div>
        <button class="primary" data-action="buy-car" data-car="${id}" ${profile.credits<car.price?'disabled':''}>차량 구매 ${icon('arrow')}</button>`}
    </div>
    ${id===CIRCUITS[0].boss.car?`<p class="tour-hint">${number(car.price)} CR · ${CIRCUITS[0].boss.name} 첫 우승 ${profile.tour[0].boss?'보상 획득 완료':owned?'시 전용 도색 · 장갑 · 범퍼':'시 차량 획득'}</p>`:''}
    ${!owned&&car.price>profile.credits?`<p class="tour-hint">${number(car.price-profile.credits)} CR 부족 · 경기나 구간 도전으로 모으세요.</p>`:''}
    ${style?`<p class="tour-hint">테마 · ${style}</p>`:''}
    <p class="muted">${car.description}</p>
  </div>`;
}
