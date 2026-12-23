# ROAD HAVOC

모바일 세로·가로 화면을 지원하는 쿼터뷰 3D 액션 레이싱 게임입니다. 첫 번째 지역 **SUNSET BAY**에서 레이스 → 보상 → 차량 구매·튜닝 → 재도전 흐름을 플레이할 수 있습니다.

**[게임 플레이](https://boss489.github.io/road-havoc/)** · [소스 저장소](https://github.com/boss489/road-havoc)

## 실행

Node.js 24 이상 권장. 이 폴더에서 실행합니다.

```bash
npm install
npm run dev
```

기본 주소: **http://localhost:5178/**. 같은 Wi-Fi의 휴대폰에서는 개발 서버가 출력하는 `Network` 주소로 접속합니다. 최초 음악 재생은 레이스 시작 버튼을 누를 때 활성화됩니다.

```bash
npm run build
npm run preview
```

빌드 결과는 `dist/`에 생성됩니다. 게임은 Three.js WebGL2를 사용하므로 WebGL2와 하드웨어 가속이 활성화된 브라우저가 필요합니다. 인터넷에서 실행 중 다운로드하는 외부 게임 리소스는 없습니다.

## 플레이

- **Classic Race**: 8~12대, 3바퀴, 최종 순위에 따른 상금.
- **Combat Race**: 무기 피해와 파괴 보상 증가.
- **Time Attack**: 단독 3바퀴, 최고 기록의 고스트를 IndexedDB에 저장.
- **Boss Battle**: 3회 완주 후 JACK IRON과 1대1. 돌진 예고, 보호 부스터와 지뢰를 사용합니다.

기본 자동 가속입니다. 코너에서 방향키와 드리프트를 함께 누르고, 탈출할 때 드리프트를 놓으면 미니 부스터가 발동합니다. BLUE → ORANGE → PURPLE 순서로 강해집니다. 실제 코너에서 일정 각도와 속도를 유지해야 충전되며 직선 위 좌우 반복 입력으로는 충전되지 않습니다.

브레이크를 누르는 동안 자동 가속과 니트로 추진은 중단됩니다. 조향을 놓거나 반대 방향을 누르면 빠르게 반응하며, 드리프트에서는 회전 관성을 유지합니다.

| PC | 동작 |
|---|---|
| A/D 또는 ←/→ | 조향 |
| Space | 드리프트 |
| Shift | 니트로 |
| E | 아이템 사용 |
| S 또는 ↓ | 브레이크 |
| W 또는 ↑ | 수동 가속 |
| R | 검증된 진행 위치 근처로 복귀 |
| Esc | 일시정지 / 재개 |

모바일은 왼쪽 조이스틱, 오른쪽 드리프트·니트로·아이템 버튼을 기본으로 사용합니다. 터치가 주 입력인 기기는 조이스틱, 마우스가 주 입력인 기기는 좌우 버튼으로 시작하며, 기존에 저장한 조작 설정은 유지됩니다. 멀티터치를 지원합니다. 설정에서 좌우 버튼 / 드래그 / 조이스틱, 버튼 크기·높이, 자동 가속, 카메라 회전 추종을 바꿀 수 있습니다. 카메라 회전 0은 고정 시점입니다.

조이스틱은 처음 누른 위치에서 움직여 조향합니다. 4px 이내의 흔들림은 무시하며, 기본 모바일 크기에서는 약 40px 이동으로 최대 조향에 도달합니다. 손을 떼거나 일시정지·화면 회전을 하면 스틱과 입력이 초기화됩니다. 작은 화면에서는 조작 버튼의 최소 터치 영역을 유지하면서 폭과 높이 설정을 화면 안에 맞춥니다.

차량이 파괴되면 약 2.2초 후 복귀하고 2.5초간 보호됩니다. 복귀는 마지막 검증된 진행 위치를 기준으로 하므로 지름길이나 복귀 버튼으로 랩을 건너뛸 수 없습니다.

도로의 떠 있는 보급대는 로켓·기관총·수리 키트 등 14종 3D 모형과 아이콘이 순환하는 랜덤 아이템 상자입니다. 획득하면 14종 각각의 아이콘·색상과 이름이 사용 버튼에 표시되고, 준비 시간이 지나면 E 또는 아이템 버튼으로 사용합니다. 미사일의 표적 고리와 배기, EMP의 전기 고리, 충격파, 수리 십자, 회전 보호막, 장갑판, 오일 반사광, 지뢰 점멸등, 공습 예고·낙하·폭발을 구분해 표시하며 사용 효과음도 달라집니다.

AUTO는 화면 해상도를 최대 DPR 2로, HIGH는 최대 DPR 2.5로 렌더링합니다. AUTO/HIGH 그림자는 2048, MEDIUM은 최대 DPR 1.25 / 그림자 1024, LOW는 DPR 0.8 / 그림자 없음입니다. 고해상도에서는 GPU 부하가 커지므로 느린 기기는 MEDIUM이나 LOW를 선택할 수 있습니다.

## 차고와 저장

기본 차량 VIPER GT와 시작 크레딧 2,500 CR이 제공됩니다. 서로 다른 차체의 8종 차량을 구매할 수 있습니다. 엔진·터보·타이어·브레이크·서스펜션·장갑·니트로·무기는 각 10단계이며 실제 물리·전투 계산에 적용됩니다. 도색과 장착한 외형 부품은 레이스에 표시됩니다.

진행 상황·구매·설정·최고 기록은 IndexedDB에 저장됩니다. 저장 실패 시 알림을 표시하며 구매를 확정하지 않습니다. IndexedDB를 사용할 수 없으면 localStorage 임시 경로를 사용합니다. 브라우저의 사이트 데이터 삭제는 로컬 진행 기록을 삭제합니다. 온라인 계정 동기화는 없습니다.

## 검증

```bash
npm test
npm run test:simulation
npx playwright install chromium
# 별도 터미널에서 npm run dev 실행 후
npm run test:browser
```

- `npm test`: 가속/제동/부스터, 드리프트와 직선 보너스 방지, OBB/연속 충돌, 저장 검증, 체크포인트, 전투·리스폰.
- `test:simulation`: 고정 시드 10경기, Classic/Combat 교대, 8대와 12대 설정, 모든 AI의 3바퀴 완주 검사.
- `test:browser`: 화면 캡처, 튜닝·새로고침 저장, 실제 CDP 멀티터치, 실시간 3바퀴 경기 영상, 충돌/미사일/파괴/점프 장면, 결과 보상 저장.
- `node tests/items.mjs`: 14종 아이템의 실제 E 키 사용, 보급 획득, 공습 3회 폭발, 효과 정리·재시작·LOW 효과 수 제한과 모바일 화면 검사. `artifacts/items/`에 캡처·영상·결과를 저장합니다.
- `node tests/mobile-controls.mjs`: 실제 브라우저 CDP 터치로 조향·동시 입력·취소·일시정지·회전을 확인하고, 7개 화면 크기 × 3개 조작 모드 × 3개 버튼 크기 × 2개 높이를 검사합니다. `BASE_URL`로 배포 주소, `OUTPUT_DIR`로 결과 폴더를 지정할 수 있습니다. 개발 서버에서는 실제 주행 입력과 아이템 1회 사용도 확인합니다.
- `node tests/graphics.mjs`: 모바일 DPR 2의 실제 캔버스 해상도, 관중석·건물·나무 등 376개 배경 시설의 도로 간격, 168회 아이템 효과의 GPU 자원 정리를 검사합니다.
- `node tests/quarter-view.mjs`: 7구간 × 3화면 크기의 카메라 가시성·화면 캡처, 6회 재시작의 GPU 자원 정리, LOW 품질 전환.
- `node tests/jump.mjs`: 점프대 진입부터 착지까지 실제 물리·렌더링을 실행해 차체 확대·복귀, 그림자 축소·투명도, 3D 점프대와 차체의 실제 높이를 확인합니다. 비교 화면과 결과는 `artifacts/jump/`에 저장합니다.
- `node tests/deployment.mjs`: 공개 Pages 주소의 모바일 화면, 차량 로딩, 튜닝 저장, 실제 레이스, 일시정지, 오프라인 재접속 검사. 새 브라우저 컨텍스트를 사용합니다.

결과와 제한은 [VALIDATION.md](./VALIDATION.md), 실제 구현 범위는 [FEATURES.md](./FEATURES.md)에 기록했습니다. 스크린샷은 `artifacts/screenshots/`, 연속 영상은 `artifacts/video/`에 있습니다.

## GitHub Pages 배포

1. **이 `road-havoc` 폴더의 내용을 별도 저장소 루트**에 올립니다. `package.json`과 `.github/workflows/pages.yml`이 저장소 루트에 있어야 합니다.
2. GitHub 저장소 `Settings → Pages → Source`에서 **GitHub Actions**를 선택합니다.
3. `main`에 푸시하거나 `Deploy ROAD HAVOC` 워크플로를 수동 실행합니다.
4. 성공한 워크플로의 `github-pages` 환경 URL로 접속합니다.

Vite `base: './'`, 상대 경로 매니페스트와 서비스 워커로 저장소 하위 경로를 지원합니다. **2026-12-18 공개 배포 완료:** https://boss489.github.io/road-havoc/ . `main`에 게임 변경을 푸시하면 테스트·빌드 후 자동 배포됩니다.

PWA는 HTTPS 또는 localhost에서 작동합니다. 첫 온라인 방문 후 서비스 워커가 필수 파일을 캐시합니다. 배포 파일 내용에 따라 캐시 버전이 자동 변경됩니다. 브라우저의 홈 화면 추가/앱 설치 기능을 사용할 수 있습니다.

## 구성

```text
src/data.ts       차량·강화·아이템·지역 정의
src/track.ts      Catmull–Rom 트랙, 지름길, 구간 투영
src/physics.ts    120 Hz 차량 물리, OBB와 swept OBB, 피해
src/race.ts       AI, 랩/순위, 전투, 아이템, 결과
src/world.ts      3D 도로·해안·관중석·피트·항구의 정적 청크 생성
src/models.ts     차종별 3D 차체·유리·휠·장착 부품·환경 반사
src/item-visuals.ts  14종 3D 보급 모형과 아이템별 사용·획득·폭발 효과
src/scene.ts      Three.js, 쿼터뷰 카메라, 그림자, 입자, 스키드
src/input.ts      키보드·멀티터치·드래그
src/audio.ts      실시간 엔진과 효과음
src/storage.ts    저장 검증, IndexedDB, 고스트
src/main.ts       메뉴·HUD·차고·튜닝·경기 흐름
public/assets/   3D 차량 렌더·서킷 표지, 글꼴, 음악, 이전 원본 보관
scripts/         3D 차량·서킷 렌더 내보내기, 음악 생성, 오프라인 캐시
tests/           코어·시뮬레이션·브라우저 검증
```

개발 서버 실행 후 `node scripts/render-cars.mjs`와 `node scripts/render-cover.mjs`로 게임과 동일한 3D 모델에서 차고 이미지와 메인 표지를 다시 만듭니다. `node scripts/music.mjs`는 음악을 재생성합니다. 일반 빌드에는 재생성이 필요하지 않습니다.

렌더링 API: [Three.js 공식 문서](https://threejs.org/docs/). 에셋 출처는 [ASSET-LICENSES.md](./ASSET-LICENSES.md)를 참조하세요. Circuit Superstars는 카메라와 미니어처 분위기의 시각 참고이며 해당 게임의 모델·텍스처를 사용하지 않았습니다.
