// Only an explicit download registers a worker. Returning players keep their
// existing registration, including a version waiting for older tabs to close.
const scope = new URL('./', location.href).href;
const script = new URL('sw.js', scope).href;
const supported = import.meta.env.PROD && 'serviceWorker' in navigator && 'caches' in window;
type Status = {ready:boolean; music:number; total:number; version:string};
let registration:ServiceWorkerRegistration|undefined, status:Status|undefined;
let operation = '', notice = '', progress = '', confirming = false;
let safeToReload:()=>boolean;

export const offlineDialog = `
  <p class="eyebrow" id="network"></p><h2>오프라인 플레이</h2>
  <p id="download-status" role="status"></p>
  <p>모든 코스와 구간 도전, 랠리 컵, 기본 음악과 주행음을 저장합니다. 친구 대전은 인터넷에 연결해야 합니다.</p>
  <button class="primary" data-offline="prepare">게임 저장 · 약 13 MB</button>
  <button class="primary" data-offline="apply">업데이트 후 다시 열기</button>
  <button class="secondary" data-offline="check">업데이트 확인</button>
  <div id="themes">
    <b></b><p></p>
    <button class="secondary" data-offline="music">코스 음악 모두 저장 · 최대 7 MB</button>
  </div>
  <p id="download-notice" role="status"></p>
  <p>브라우저 메뉴에서 앱을 설치하거나 공유 메뉴에서 홈 화면에 추가하세요. 기록은 설정에서 따로 백업할 수 있습니다.</p>
  <button class="text-button" data-offline="clear">다운로드 삭제</button>`;

function render() {
  const online = navigator.onLine, waiting = !!registration?.waiting;
  const pending = !!registration?.installing, busy = !!operation || pending;
  const ready = !!status?.ready;
  const label = waiting ? '새 버전' : busy ? '준비 중' : ready ? online ? '저장 완료' : '오프라인' : online ? '오프라인' : '연결 끊김';
  const entry = document.querySelector<HTMLButtonElement>('[data-action=offline]');
  if (entry) {
    entry.dataset.state = waiting ? 'update' : ready ? 'ready' : 'default';
    entry.setAttribute('aria-label', label === '오프라인' ? '오프라인 플레이' : '오프라인 플레이 · '+label);
    entry.querySelector('b')!.textContent = label;
  }
  const friends = document.querySelector<HTMLButtonElement>('.home-main [data-action=online-menu]');
  if (friends) {
    friends.disabled = !online;
    friends.textContent = online ? '친구 대전 · 2–4인' : '친구 대전 · 연결 필요';
  }
  const panel = document.querySelector<HTMLElement>('.offline-dialog');
  if (!panel) return;
  const text = (selector:string, value:string) => {
    const el = panel.querySelector<HTMLElement>(selector)!;
    if (el.textContent !== value) el.textContent = value;
  };
  text('#network', (online ? 'ONLINE' : 'OFFLINE') + (status ? ' / '+status.version.slice(0,8) : ''));
  text('#download-status', !supported ? '이 브라우저에서는 오프라인 저장을 지원하지 않습니다.' :
    busy ? progress || '확인 중…' : waiting ? '새 버전이 준비됐습니다. 나중에 모든 탭을 닫아도 적용됩니다.' :
    ready ? '인터넷 없이 달릴 수 있습니다.' : status ? '일부 파일이 없습니다. 온라인에서 다시 저장하세요.' : '게임을 저장하면 인터넷 없이도 달릴 수 있습니다.');
  text('#download-notice', confirming ? '게임 파일과 음악만 삭제합니다. 기록과 설정은 그대로 남습니다.' : notice);
  const button = (action:string, visible:boolean, needsNetwork=true) => {
    const button = panel.querySelector<HTMLButtonElement>(`[data-offline=${action}]`)!;
    button.hidden = !supported || !visible;
    button.disabled = busy || needsNetwork && !online;
  };
  button('prepare', !ready && !waiting && (!registration?.active || !!status));
  button('check', !!registration?.active && !waiting);
  button('apply', waiting, false);
  button('clear', !!status && !waiting);
  text('[data-offline=clear]', confirming ? '다운로드 삭제 확인' : '다운로드 삭제');
  panel.querySelector<HTMLElement>('#themes')!.hidden = !ready || waiting;
  if (ready && status) {
    const all = status.music === status.total;
    text('#themes b', `코스 음악 · ${status.music} / ${status.total}곡`);
    text('#themes p', all ? '모든 코스에서 전용 음악을 들을 수 있습니다.' :
      '평소에는 최근 3곡을 보관합니다. 오프라인에서 빠진 곡은 기본 음악으로 대체됩니다.');
    button('music', !all && !waiting);
  }
  // Disabling a focused button during a download can move focus to the page.
  if (!panel.contains(document.activeElement)) panel.querySelector<HTMLButtonElement>('.modal-close')?.focus({preventScroll:true});
}

function ask(worker:ServiceWorker, action:string):Promise<Status> {
  return new Promise((resolve,reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {channel.port1.close();reject();}, action==='status'?3000:90000);
    channel.port1.onmessage = ({data}) => {
      clearTimeout(timer);
      channel.port1.close();
      if (data.error) reject(data.error);
      else resolve(data);
    };
    worker.postMessage(action, [channel.port2]);
  });
}

async function refresh() {
  render();
  const worker = registration?.active;
  if (!worker) return;
  if (worker.state === 'activating') {
    worker.addEventListener('statechange', () => void refresh(), {once:true});
    return;
  }
  if (worker.state !== 'activated') return;
  try {
    const info = await ask(worker,'status');
    if (worker === registration?.active) status = info;
  } catch {
    if (worker !== registration?.active || registration.waiting) return;
    status = undefined;
    notice = '저장 상태를 확인하지 못했습니다. 온라인 플레이는 가능합니다.';
  }
  render();
}

function observe(reg:ServiceWorkerRegistration) {
  if (reg === registration) return;
  registration = reg;
  let observed:ServiceWorker|undefined;
  const installing = () => {
    const worker = reg.installing;
    if (!worker || worker === observed) return;
    observed = worker;
    progress = '';
    worker.addEventListener('statechange', () => {
      if (worker !== observed) return;
      if (worker.state === 'redundant' && !reg.waiting) notice = failure;
      if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') {
        progress = '';
        void refresh();
      }
    });
    render();
  };
  reg.addEventListener('updatefound', installing);
  installing();
  void refresh();
}

const failure = '저장하지 못했습니다. 연결과 여유 공간을 확인하고 다시 시도하세요. 온라인 플레이는 가능합니다.';
export function setupOffline(canReload:()=>boolean) {
  safeToReload = canReload;
  if (!supported) return;
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.source && 'scriptURL' in event.source && event.source.scriptURL === script && event.data?.type === 'road-progress') {
      progress = `저장 중 · ${event.data.done} / ${event.data.total}`;
      render();
    }
  });
  const discover = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration(scope);
      if (reg?.scope === scope && reg !== registration) observe(reg);
      else await refresh();
    } catch { notice = failure;render(); }
  };
  navigator.serviceWorker.addEventListener('controllerchange', discover);
  void discover();
}

export function showOfflineStatus() {
  confirming = false;
  void refresh();
}

window.addEventListener('online', render);
window.addEventListener('offline', render);
window.addEventListener('pageshow', () => void refresh());

export async function offlineAction(action:string) {
  if (operation || !supported || !safeToReload()) return;
  if (action === 'clear' && !confirming) { confirming = true; render(); return; }
  confirming = false;
  operation = action;
  notice = progress = '';
  render();
  try {
    if (action === 'apply' && registration?.waiting) {
      const worker = registration.waiting;
      await ask(worker, 'apply');
      if (worker.state !== 'activated') await new Promise<void>((resolve,reject) => {
        const timer = setTimeout(reject, 12000);
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') {clearTimeout(timer);resolve();}
        });
      });
      // A player may have closed this dialog and started a race in the meantime.
      if (safeToReload()) location.reload();
    } else if (action === 'check' && registration?.active) {
      await registration.update();
      if (!registration.installing && !registration.waiting) notice = '최신 버전입니다.';
    } else if (action === 'prepare' && !registration?.active) {
      observe(await navigator.serviceWorker.register(script,{scope,updateViaCache:'none'}));
    } else if (registration?.active) {
      await ask(registration.active, action === 'prepare' ? 'repair' : action);
      if (action === 'clear') {
        registration = status = undefined;
        notice = '다운로드를 삭제했습니다. 기록과 설정은 그대로 남아 있습니다.';
      }
    }
  } catch (error) {
    notice = error === 'tabs' ? '다른 ROAD HAVOC 탭과 앱을 닫고 다시 시도하세요.' :
      error === 'busy' ? '다른 다운로드가 끝난 뒤 다시 시도하세요.' :
      action === 'check' ? '연결을 확인하고 다시 시도하세요.' : failure;
  } finally {
    operation = progress = '';
    await refresh();
  }
}
