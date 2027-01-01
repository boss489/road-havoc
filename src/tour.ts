import { CIRCUITS, DIFFICULTY_LABELS, MAGMA_RIFT, TOUR_COUNT } from './circuits.ts';
import { CARS, clamp } from './data.ts';
import { bossUnlocked, regionUnlocked, tourPoints, type Profile } from './storage.ts';

export const courseArt=(i:number)=>`${import.meta.env.BASE_URL}assets/tour/${CIRCUITS[i].name.toLowerCase().replaceAll(' ','-')}.webp`;
const position=(index:number,dx=0)=>`translate3d(calc(${-index*100}% + ${dx}px),0,0)`;
const digits=(n:number)=>String(n).padStart(2,'0');

type Graphics={
  icon:(key:string)=>string;
  mapSVG:(cls:string,i:number)=>string;
  time:(t:number)=>string;
};

function coursePoster(i:number,mapSVG:Graphics['mapSVG'],state?:string){
  const c=CIRCUITS[i];
  return `<div class="course-poster">
    <img draggable="false" src="${courseArt(i)}" alt="${c.character}">
    ${state?`<div class="course-state">${state}</div>`:''}
    ${mapSVG('',i)}
    <div class="course-title">
      <h2>${c.name}</h2>
      <p class="route-character"><b>${DIFFICULTY_LABELS[c.difficulty]} ${c.difficulty}/5</b>${c.character}</p>
    </div>
  </div>`;
}

function courseArrow(step:-1|1,icon:Graphics['icon']){
  return `<button class="square" data-step="${step}" aria-label="${step<0?'이전':'다음'} 코스">${icon(step<0?'left':'right')}</button>`;
}

export function raceCourses(selected:number,{icon,mapSVG}:Pick<Graphics,'icon'|'mapSVG'>){
  return `<section class="race-course" tabindex="0" aria-keyshortcuts="ArrowLeft ArrowRight Home End" aria-label="주행 코스" aria-roledescription="캐러셀">
    <div class="regions" style="transform:${position(selected)}">${CIRCUITS.map((c,i)=>`
      <article data-region="${i}" aria-label="${digits(i+1)} ${c.name}" aria-roledescription="슬라이드"
        style="--accent:${c.accent}" ${selected===i?'':'inert'}>
        ${coursePoster(i,mapSVG)}
      </article>`).join('')}</div>
    ${courseArrow(-1,icon)}${courseArrow(1,icon)}
    <span class="tour-live" aria-live="polite"></span>
  </section>`;
}

export function tourView(profile:Profile,{icon,mapSVG,time}:Graphics){
  const cleared=profile.tour.slice(0,TOUR_COUNT).filter(r=>r.boss).length;
  const slides=CIRCUITS.map((c,i)=>{
    const open=regionUnlocked(profile,i), bonus=i===MAGMA_RIFT, boss=bossUnlocked(profile,i);
    const p=profile.tour[i], car=CARS.find(car=>car.id===c.boss.car)!;
    const state=bonus?'보너스 · 상시 개방':p.boss?'투어 완료':open?'투어 개방':'자유 주행';
    const unlock=bonus?'투어 점수와 첫 승 보상 제외':!open?`${CIRCUITS[i-1].boss.name} 격파 시 투어 개방`:
      p.boss?'보스 첫 승 보상 획득 완료':boss?'보스전 개방':`3종 완주 시 보스전 개방 · ${p.events.filter(Boolean).length}/3`;
    const reward=bonus?`${c.boss.name} · 1:1 연습 가능`:
      `${profile.owned.includes(car.id)?car.name+' 전용':car.name+' +'} 도색·장갑·범퍼 · ${(1500+i*500).toLocaleString('en-US')} CR`;
    const events=['CLASSIC','COMBAT','TIME ATTACK',bonus?'1:1 보스 연습':c.boss.name];
    return `<article class="region ${open?'available':''}" aria-label="${digits(i+1)} ${c.name}" aria-roledescription="슬라이드"
        style="--accent:${c.accent}" ${i===profile.selectedRegion?'':'inert'}>
      ${coursePoster(i,mapSVG,icon(bonus?'bolt':p.boss?'cup':open?'flag':'lock')+state)}
      <section class="briefing">
        <div class="lap-record"><span>BEST LAP</span><strong>${p.best?time(p.best):'--:--.--'}</strong>${p.previousBest?`<small>이전 루트 ${time(p.previousBest)}</small>`:''}</div>
        <p class="route-tip">${c.tip}</p>
        <div class="tour-progress"><b>${unlock}</b><span>${icon(bonus?'shield':'cup')}${reward}</span></div>
        <div class="event-stages">${events.map((label,j)=>{
          const disabled=!open||(j===3&&!bonus&&!boss);
          return `<button data-action="tour-event" data-region="${i}" data-mode="${['classic','combat','time','boss'][j]}" ${disabled?'disabled':''}>
            ${icon(['flag','target','bolt','shield'][j])}${label}
            ${p.events[j]?`<small>#${p.events[j]}</small>`:icon(disabled?'lock':j===3&&p.boss?'cup':'right')}
          </button>`;
        }).join('')}</div>
        <button class="primary region-drive" data-action="free-region" data-region="${i}">이 코스 자유 주행 ${icon('arrow')}</button>
      </section>
    </article>`;
  });
  return `<main class="championship-main" aria-label="월드 투어 코스" aria-roledescription="캐러셀">
    <div class="page-heading"><h1>WORLD <em>TOUR</em></h1>
      <p>${icon('cup')}${tourPoints(profile)} POINTS · ${cleared} / ${TOUR_COUNT}${cleared===TOUR_COUNT?'<span>월드 챔피언</span>':''}</p>
    </div>
    <div class="tour-window"><div class="regions">${slides.join('')}</div></div>
    <div class="tour-nav">
      ${courseArrow(-1,icon)}
      <div class="tour-pages">${CIRCUITS.map((c,i)=>`<button data-slide="${i}" aria-label="${digits(i+1)} ${c.name}">${i===MAGMA_RIFT?'★':digits(i+1)}</button>`).join('')}</div>
      ${courseArrow(1,icon)}
    </div>
    <span class="tour-live" aria-live="polite"></span>
  </main>`;
}

// Tour browsing stays local. Only the race setup supplies a selection handler.
export function mountCourses(root:HTMLElement,initial:number,onChange?:(index:number)=>void,swipeArea=root){
  const track=root.querySelector<HTMLElement>('.regions')!;
  const slides=[...track.children] as HTMLElement[];
  const pages=[...root.querySelectorAll<HTMLButtonElement>('[data-slide]')];
  const live=root.querySelector<HTMLElement>('.tour-live')!;
  let index=initial;
  let drag:{id:number;x:number;y:number;cancelled:boolean;canSwipe:boolean}|undefined;
  let moved=false;
  function place(dx=0){
    track.style.transform=position(index,dx);
  }
  function show(next:number){
    const previous=index;
    index=clamp(next,0,slides.length-1);
    track.classList.remove('dragging');
    if(index!==previous && slides[previous].contains(document.activeElement))pages[index]?.focus({preventScroll:true});
    if(previous!==index)slides[previous].inert=true;
    slides[index].inert=false;
    pages[previous]?.removeAttribute('aria-current');
    pages[index]?.setAttribute('aria-current','true');
    root.querySelector('[data-step="-1"]')!.setAttribute('aria-disabled',String(index===0));
    root.querySelector('[data-step="1"]')!.setAttribute('aria-disabled',String(index===slides.length-1));
    live.textContent=`${index+1} / ${slides.length} · ${CIRCUITS[index].name}`;
    place();
    if(previous!==index)onChange?.(index);
  }
  show(initial);
  root.addEventListener('pointerdown',e=>{
    if(drag){drag.cancelled=true;moved=true;return;}
    if(!e.isPrimary||e.button!==0)return;
    moved=false;
    const target=e.target as Element;
    const canSwipe=swipeArea.contains(target);
    if(!canSwipe&&!target.closest('button'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,cancelled:false,canSwipe};
    target.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id||drag.cancelled)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)<7&&!moved)return;
    moved=true;
    if(!drag.canSwipe)return;
    track.classList.add('dragging');
    if(Math.abs(dy)>Math.max(12,Math.abs(dx)*.8)){drag.cancelled=true;place();return;}
    const edge=index===0&&dx>0||index===slides.length-1&&dx<0;
    place(edge?dx*.16:dx);
  });
  function finish(e:PointerEvent){
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    const cancelled=drag.cancelled||e.type!=='pointerup';
    const canSwipe=drag.canSwipe;
    drag=undefined;
    moved ||= cancelled||Math.hypot(dx,dy)>=7;
    if(!moved||!canSwipe)return;
    const swipe=!cancelled&&Math.abs(dx)>Math.max(33,Math.abs(dy)*1.3);
    show(swipe?index-Math.sign(dx):index);
  }
  root.addEventListener('pointerup',finish);
  root.addEventListener('pointercancel',finish);
  root.addEventListener('lostpointercapture',finish);
  root.addEventListener('click',e=>{
    // Some browsers synthesize click even for a short diagonal drag over a CTA.
    if(e.detail && (moved||drag)){e.preventDefault();e.stopPropagation();return;}
    const button=(e.target as Element).closest('button');
    if(!button)return;
    if(button.dataset.slide!==undefined)show(Number(button.dataset.slide));
    if(button.dataset.step)show(index+Number(button.dataset.step));
  },true);
  function keydown(key:string){
    const keys:Record<string,number>={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:slides.length-1};
    if(!Object.hasOwn(keys,key)||drag)return false;
    show(keys[key]);
    if(pages.includes(document.activeElement as HTMLButtonElement))pages[index]?.focus({preventScroll:true});
    return true;
  }
  return {keydown,show};
}
