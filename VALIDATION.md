# 실행 및 검증 결과

## 2026-12-23 아이템 디자인 및 사용 효과

- 랜덤 보급 캡슐: 입체 테두리, 순환 아이콘, 부유 움직임, 바닥 고리와 공전 입자. 획득 시 보상 아이템의 색상으로 퍼지는 효과와 이름 표시.
- 14종 HUD 아이콘·색상과 준비 진행 표시. 아이콘은 도로 캡슐과 같은 도형을 사용하며 사용 버튼의 접근성 이름에도 실제 아이템 이름을 반영합니다.
- 기관총 탄피·예광탄, 날개가 있는 미사일·추적 표시, 지뢰 점멸등, 오일 반사광, EMP 전기 고리, 충격파, 회전 실드, 수리 십자, 교란 파동, 장갑판, 니트로·충각 방향 표시, 공습 예고·낙하·폭발 및 아이템별 효과음.
- `npm test`: **17 / 17 통과**. 획득 이벤트의 아이템 정보, 사용당 한 번만 발생하는 효과, 쿨다운·EMP·파괴 중 사용 차단을 포함합니다.
- `npm run build`: TypeScript·Vite 및 오프라인 캐시 생성 통과.
- DevTools MCP의 실제 Chrome에서 390×844 화면으로 14종 획득 표시·사용 효과·정리를 검사했습니다. 지속 입력은 DOM 이벤트를 사용했고, 별도로 MCP의 E 키로 실드 사용도 확인했습니다. 콘솔 오류·경고는 0개였습니다.
- `node tests/items.mjs`: Chromium 161에서 실제 키 입력으로 **14 / 14종 사용**, 서로 다른 아이콘, 실제 보급 획득·준비 표시, 공습 **3회 폭발**, 효과 정리, LOW 효과 큐 **20개 제한**, 재시작 시 효과·기존 캡슐 스프라이트 제거, 모바일 가로 넘침 없음, 브라우저 예외 **0개**를 확인했습니다.

기록: `artifacts/items/browser-report.json`, `playwright-report.json`, 아이템별 PNG, **`artifacts/items/items-demo.webm`**. 이 검사는 개발용 훅으로 아이템·차량 위치를 배치한 뒤 실제 입력·물리·렌더링을 실행한 것입니다. Playwright 영상은 headless Chromium의 모바일 뷰포트이며 실제 휴대폰 검사를 대신하지 않습니다. 휴대폰 실기기 성능·음질 및 공개 배포는 이번 작업에서 확인하지 않았습니다.

## 2026-12-23 주행 움직임 수정

- Chrome DevTools MCP로 열린 실제 Chrome의 주행 상태를 읽었습니다. 사용자가 직접 조작하는 동안 입력·속도·차체 방향·회전 속도를 표본화해 조향 해제 후 회전이 계속되는 현상을 확인했습니다.
- 조향 해제 및 반대 방향 조향의 응답을 높이고, 브레이크가 자동 가속과 니트로보다 우선하도록 수정했습니다. 저속 감속이 0을 넘어 역방향으로 바뀌는 문제도 수정했습니다.
- 차량의 위치·회전·부착 효과와 카메라 목표를 같은 물리 스텝 사이에서 보간하고, 차체에 추가하던 인위적인 좌우 흔들림을 제거했습니다. 복귀 시 이전 회전 상태도 초기화합니다.
- `npm test`: **15 / 15 통과**. 새 회귀 검사 3개는 수정 전 실패, 수정 후 통과했습니다.
- `npm run test:simulation`: Classic / Combat 10경기, **100 / 100대가 각각 3바퀴 완주**, 정체로 인한 강제 복귀 **0회**.
- `npm run build`: TypeScript·Vite 빌드 및 오프라인 캐시 생성 통과.

VIPER GT를 0.5초간 오른쪽으로 조향한 뒤 0.5초간 놓는 동일한 물리 시뮬레이션에서 추가 회전이 아래와 같이 줄었습니다. 속도는 내부 단위이며, 이 비교는 브라우저 입력 측정이 아닌 실제 물리 함수의 고정 입력 검사입니다.

| 초기 속도 | 수정 전 추가 회전 | 수정 후 추가 회전 |
|---|---:|---:|
| 100 | 20.65° | 7.80° |
| 300 | 17.62° | 6.68° |
| 500 | 15.81° | 6.01° |

기록: `artifacts/driving/physics-report.json`, `artifacts/driving/simulation-summary.json`, `artifacts/driving/browser-report.json`, `artifacts/driving/browser-race.png`.

권한 설정 변경 후 동일 세션에서 MCP 클릭·Esc·화면 캡처가 허용돼 수정 후 브라우저 검사를 완료했습니다. MCP로 Time Attack을 시작하고, 실제 입력 처리기에 시간 간격을 둔 DOM 키 이벤트를 보내 좌우 조향·해제·브레이크+니트로를 검사했습니다. 자동 조종은 꺼 두었으며 실제 requestAnimationFrame으로 진행했습니다. 조향 해제 0.5초 후 회전 속도는 약 0.0005 rad/s, 브레이크 유지 후 속도는 0.000001 미만이었습니다. 제동 중 니트로는 65로 유지됐으며 차체 회전과 보간 목표의 오차는 0.0000000001 rad 미만이었습니다. 브라우저 콘솔 오류·경고는 0개였습니다.

**이번 검증의 제한:** 지속 조향은 물리 키보드 장치가 아닌 DOM 키 이벤트로 재현했습니다. 전체 경기의 새 연속 영상, 모바일 실기기 검사, 공개 배포는 수행하지 않았습니다. 아래 결과와 캡처는 12월 18일의 기록입니다.

## 2026-12-18 초기 검증 기록

검증일: **2026-12-18**. 결과 파일은 이 프로젝트의 `artifacts/`에 포함했습니다. 실행하지 않은 실기기 검사는 아래에 별도로 표시했습니다.

## 통과한 검사

| 검사 | 실제 결과 |
|---|---|
| TypeScript 및 Vite 생산 빌드 | 통과, 오프라인 캐시 24개 파일 생성 |
| 코어 테스트 | **11 / 11 통과** |
| AI 자동 경기 | Classic / Combat 교대, **10경기**, 8대·12대 설정 |
| 완주 | 총 **100대 / 100대**, 각각 3바퀴 완주 |
| AI 정체 | 정지 상태 지속으로 인한 강제 복귀 **0회**. 전투 파괴 후 리스폰은 별도 처리 |
| 랩 시간 | 300랩: **44.37~60.32초**, 평균 **50.93초** |
| 충돌 | 자동 시뮬레이션에서 총 668회 유효 충돌 |
| 모바일 화면 | 390×844 CSS px, 가로 넘침 없음 |
| 실제 멀티터치 | CDP touchStart / touchMove / touchEnd로 조향+드리프트+니트로 동시 입력 통과 |
| 대체 조작 | 조이스틱+수동 가속 동시 입력, 가속 버튼 미입력 시 정지 확인 |
| 전체 브라우저 경기 | 실제 시간으로 **3바퀴**, 147.29초 완주, 4위, 보상 2,736 CR |
| 입력·카메라 | 연속 주행 영상 확인, 진행 방향 추종, 속도/니트로 줌, 고정 HUD |
| 전투 장면 | 실제 무기·충돌 코드로 충돌, 미사일 명중, 폭발, 파괴, 무적 리스폰 확인 |
| 점프 | 실제 점프 패드 접촉, 높이 증가, 그림자와 차체 분리 확인 |
| 튜닝 | 구매 시 크레딧 차감, 레벨 저장, 실제 레이스 차량 최고 속도 증가 확인 |
| 차량 구매 | BULLDOG 구매, 소유권·선택·잔액 변경, 새로고침 후 유지 |
| IndexedDB | 레이스 보상·통계·선택·강화·설정 새로고침 후 유지 |
| 고스트 | Time Attack 기록 저장 후 다음 경기에서 고스트 로드·렌더링 |
| 일시정지 | 시뮬레이션 시간 정지, ESC 재개 확인 |
| 모바일 메뉴 | 작은 화면에서 챔피언십 접근 확인 |
| PWA / 배포 경로 | 생산 빌드를 `/road-havoc/`에 서빙, 오프라인 재로드와 레이스 부팅 통과 |
| GitHub Pages 공개 배포 | [빌드·테스트·배포 성공](https://github.com/boss489/road-havoc/actions/runs/50285133679), 공개 HTTPS 주소 HTTP 200 |
| 공개 사이트 브라우저 검사 | 390×844 모바일 화면, 8종 차고, 차량 이미지, 강화 저장·재로드, 100 km/h 이상 실제 주행, 일시정지·재개 통과 |
| 공개 사이트 오프라인 | 24개 리소스 캐시, 네트워크 차단 후 재로드·레이스 주행 통과. 브라우저 예외·HTTP 실패 응답 0개 |
| 생산 환경 | 개발용 `window.__havoc` 훅 제거 확인 |
| 브라우저 오류 | 본 경기·추가 상호작용·오프라인 검사 모두 uncaught error **0** |
| 의존성 검사 | `npm audit`: 알려진 취약점 0개 (검사 시점) |

관련 원시 기록:

- `artifacts/simulation.json` 및 `simulation-console.txt`
- `artifacts/browser-report.json`
- `artifacts/interaction-report.json`
- `artifacts/pwa-report.json`
- `artifacts/deployment-report.json`, `screenshots/19-live-mobile-home.png`, `screenshots/20-live-mobile-race.png`

공개 주소: **https://boss489.github.io/road-havoc/**. 최초 배포 게임 리비전: `00b4592`. 공개 사이트 검사도 Playwright Chromium으로 수행했으며 실제 휴대폰 검사를 대신하지 않습니다.

## 측정한 성능

**실제 모바일 기기 측정이 아닙니다.** Apple M5 / macOS 27.0.1의 Playwright Chromium 161.0.8219.4, 모바일 뷰포트 390×844, DPR 2, 기본 AUTO 품질, headless SwiftShader WebGL에서 영상 녹화를 함께 수행했습니다. FPS는 Phaser 업데이트 간격에서 계산한 지수 평활값을 100ms마다 표본화했습니다.

| 항목 | 측정값 |
|---|---:|
| FPS 표본 수 | 1,438 |
| 평균 | 52.10 FPS |
| 중앙값 | 54.27 FPS |
| 하위 10% 경계 | 41.49 FPS |
| 최소 평활 FPS | 25.73 FPS |
| 최대 관측 드리프트 각도 | 0.686 rad, 약 39.3° |
| 최대 관측 점프 높이 | 28.52 world units |
| 최고 표시 속도 | 약 318 km/h |
| 드리프트 거리 | 약 445 m |

이 수치로 중급 휴대폰 30 FPS나 고성능 휴대폰 60 FPS 달성을 보증하지 않습니다. 녹화·소프트웨어 WebGL·다른 로컬 작업의 영향이 포함될 수 있습니다. 실제 Android/iOS에서 발열·배터리·장시간 메모리와 LOW/MEDIUM/HIGH를 따로 측정해야 합니다.

## 화면 및 연속 영상

| 장면 | 파일 |
|---|---|
| 메인, 데스크톱 | `screenshots/01-main-desktop.png` |
| 차량 차고 | `screenshots/02-garage.png` |
| 출발 그리드 | `screenshots/03-start-grid.png` |
| 고속 주행 | `screenshots/04-high-speed.png` |
| 드리프트 | `screenshots/05-drift.png` |
| 니트로 | `screenshots/06-nitro.png` |
| 차량 충돌 | `screenshots/07-collision.png` |
| 미사일 폭발 | `screenshots/08-missile-explosion.png` |
| 차량 파괴 | `screenshots/09-destruction.png` |
| 점프 | `screenshots/10-jump.png` |
| 결승·결과 | `screenshots/11-finish.png` |
| 튜닝 | `screenshots/12-tuning.png` |
| 모바일 메인 | `screenshots/13-mobile-home.png` |
| 경기 선택 | `screenshots/14-race-selection.png` |
| 오프라인 생산 빌드 | `screenshots/16-offline-production.png` |
| 타임어택 고스트 | `screenshots/17-time-attack-ghost.png` |
| 주행 영상의 다섯 시점 | `screenshots/18-race-sequence.png` |
| 연속 주행 영상 | **`video/mobile-race.webm`** |

위 경로는 모두 `artifacts/` 기준입니다. 전체 레이스는 실제 시간으로 실행했습니다. 드문 충돌·미사일·파괴·점프 장면은 재현 가능한 개발용 상태 배치 후 **실제 시뮬레이션과 렌더러**를 실행해 캡처했습니다. 고스트 저장 검사는 실제 물리의 고정 스텝을 빠르게 진행한 뒤 다음 경기에 로드했습니다. 해당 검사들을 사람이 직접 모바일 기기를 운전한 것으로 보고하지 않습니다.

## 수정 후 재확인한 문제

- 스프라이트 분리 시 crop/trim 처리 순서 오류를 수정했습니다.
- 환경 원본의 반투명 배경을 imagegen에서 제거하고 실제 알파 0~255를 확인했습니다.
- 설정 저장 직후 새로고침하던 자동 테스트를 저장 완료 이후 재로드하도록 수정했습니다.
- 개발용 자동 주행 중 매 프레임의 사용자 입력이 AI 입력을 덮어쓰던 문제를 수정했습니다. 다시 전체 레이스를 실행해 드리프트 연속성과 부스터 집계가 정상화된 것을 확인했습니다.
- 일시정지 시 ESC가 차단되던 문제를 수정하고 ESC 재개를 확인했습니다.
- 모바일에서 숨겨져 있던 챔피언십 내비게이션을 복원했습니다.

## 아직 수행하지 않은 검사

- 실제 Android / iOS Safari / Samsung Internet 장치의 FPS, 발열, 배터리, 메모리 한계.
- 실제 휴대폰의 진동, 멀티터치 하드웨어별 입력 지연 및 스피커 음질.
- 스토어 심사, 상표 검토, 장시간 사용자 플레이테스트.

## 재현 명령

```bash
npm test
npm run test:simulation
npm run dev
# 다른 터미널
npx playwright install chromium
npm run test:browser
node tests/interactions.mjs
npm run build
node tests/offline.mjs
node tests/deployment.mjs
```

브라우저 테스트는 새 브라우저 컨텍스트를 사용하며 실제 사용자 저장 데이터를 수정하지 않습니다. `test:browser`는 수 분 동안 레이스와 영상을 기록합니다. 재실행 영상은 Playwright의 `page@*.webm` 이름으로 생성됩니다.
