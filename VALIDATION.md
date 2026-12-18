# 실행 및 검증 결과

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
