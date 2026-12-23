# 에셋 출처 및 라이선스

## 이 프로젝트에서 제작한 리소스

| 경로 | 제작 방식 |
|---|---|
| `public/assets/source/vehicles.png` | 내장 imagegen으로 생성한 8종 독자 차량 원본 |
| `public/assets/cars.png`, `cars.json`, `environment.png` | 이미 열린 이전 2D 클라이언트의 호환용 아틀라스; 새 3D 게임은 사용·캐시하지 않음 |
| `src/models.ts`, `public/assets/cars/*.png` | 독자 3D 메시와 `scripts/render-cars.mjs`로 렌더한 차고 이미지 |
| `public/assets/source/garage.png` | 이전 버전 imagegen 차고 원본 보관 |
| `public/assets/garage.webp` | `scripts/render-cover.mjs`로 렌더한 실제 SUNSET BAY 3D 서킷 |
| `public/assets/source/environment.png` | 내장 imagegen 환경 일러스트 원본 |
| `public/assets/source/environment-clean.png` | 이전 버전 imagegen 배경 제거 원본 보관 |
| `src/world.ts` | 독자적인 3D 도로·연석·해안·나무·피트·관중석·항구·노면 텍스처 소스 |
| `src/item-visuals.ts` | 독자 3D 아이템 모형·전기·수리·방어·폭발 효과와 부드러운 발광 텍스처 |
| `src/track.ts` | 독자적인 SUNSET BAY 스플라인 트랙 |
| `src/audio.ts` | 독자적인 Web Audio 엔진·효과음 합성 소스 |
| `public/assets/night-drive.wav`, `scripts/music.mjs` | 직접 만든 144 BPM 26.67초 신스웨이브 루프와 생성 소스 |
| `public/icon.svg`, `icon-*.png`, `src/main.ts`의 SVG | 직접 작성한 앱 마크·UI 아이콘 |

실제 자동차 브랜드 로고·상용 게임 에셋·외부 음악 샘플을 사용하지 않았습니다. 생성물은 이 프로젝트를 위해 제작되었으며 제3자 에셋 라이선스를 별도로 부착하지 않았습니다. 상표 등록·독점 권리 검토는 수행하지 않았습니다.

## 포함된 오픈소스

| 항목 | 라이선스 | 위치 |
|---|---|---|
| Rajdhani Medium / Bold | SIL Open Font License 1.1 | `public/assets/fonts/OFL.txt` |
| Three.js 0.188.0 및 RoomEnvironment 반사 환경 | MIT | `node_modules/three/LICENSE` |
| Vite | MIT | `node_modules/vite/LICENSE.md` |
| TypeScript | Apache-2.0 | `node_modules/typescript/LICENSE.txt` |
| Playwright | Apache-2.0 | `node_modules/playwright/LICENSE` |
| sharp (제작 도구) | Apache-2.0 | `node_modules/sharp/LICENSE` |

Rajdhani는 [Google Fonts 원본 저장소](https://github.com/google/fonts/tree/main/ofl/rajdhani)에서 가져와 프로젝트에 포함했습니다. 정확한 설치 버전과 전이 의존성은 `package-lock.json`에 고정되어 있습니다.

## 이전 2D 버전의 이미지 생성 프롬프트

현재 3D 모델은 프로젝트 코드로 제작했으며 Circuit Superstars의 이미지·모델·텍스처는 포함하지 않았습니다. 아래 원본은 이전 2D 버전에서 내장 `image_gen`을 사용했습니다. CLI/API 키 방식은 사용하지 않았습니다. 생성 원본은 위 경로에 보존되어 있습니다.

### 차량

> Create a production sprite atlas for original premium semi-realistic illustrated 2D top-down racing videogame ROAD HAVOC. TRANSPARENT BACKGROUND. Exactly EIGHT individual whole cars in a perfectly regular 4-column x 2-row grid, each car centered within its equal cell with generous empty padding. Large image 2048x2048 or best resolution. All cars point exactly straight UP, near orthographic top view with roof hood windshield rear window trunk visible, very slight perspective revealing body sides. No text labels, no ground, no cast shadows, no people. Detailed automotive painted illustration, convincing glossy metallic highlights, black tires, mirrors, headlights, red tail lights, aerodynamic complex shaped bodywork, grilles, panel seams, subtle decals, NOT rectangles. Ordered left to right top row: 1 orange balanced sport coupe with twin dark racing stripes and rear wing; 2 bulky dark red classic muscular wide coupe with exposed hood blower; 3 ivory low pointed exotic supercar with black canopy and wide aero; 4 turquoise Japanese-inspired drift coupe with broad white stripe and big spoiler. Bottom row: 5 heavy olive armored SUV with roof armor and squared wheel arches; 6 electric cobalt blue futuristic hypercar with silver accents; 7 yellow offroad rally truck with roof rack and large tires; 8 deep violet stealth supercar with split rear wing, luminous purple accents. Eight distinctly different silhouettes and mechanical details, premium polished game sprites. Each approximately 256x512 pixels of useful car detail minimum. Flat cutout alpha, absolutely no colored background.

### 차고

> Original high-end arcade racing videogame ROAD HAVOC garage key art. Cinematic premium semi-realistic painted illustration, wide landscape 1536x1024 composition. Beautiful original burnt-orange metallic modern sports coupe with black twin racing stripes, low wide aerodynamic nose, sculpted hood, black glass, white LED headlights, forged dark wheels, large rear wing, small white racing number 07 on side, no manufacturer badges. Full car 3/4 front view, nose towards lower left, car positioned middle right, it fills 65% width. Industrial coastal racing workshop at blue hour and warm sunset, huge horizontal windows behind show teal harbor water and distant sunset cranes, ceiling linear fluorescent lamps, red-orange strip lights, tool chests, lift equipment, polished weathered dark concrete floor reflecting car, fine haze. Sophisticated warm orange versus deep blue teal, photographic lighting and painted detailed surfaces, credible mechanical bodywork, rich shadow, high dynamic range. Leave upper left and lower left dark uncluttered negative space for UI overlays. NO text, NO logos, NO UI, NO watermark, NO people. This is final game art, not a sketch.

### 환경

> Create final game-ready environment prop atlas for premium semi-realistic illustrated 2D top-down coastal racing game ROAD HAVOC. Transparent background, 4 columns x 2 rows, 8 isolated objects, each centered within its own equal square cell with plenty empty transparent margin, absolutely no overlaps. All viewed from directly overhead / near orthographic top view with slightly visible south and east side walls for depth. Detailed warm sunset illumination from upper left, crisp painted materials with convincing volumes. Row1 left to right: 1 a cluster of three lush green coastal palm trees with separate trunks and irregular overlapping fronds, 2 a modern cream coastal hotel building with rectangular rooftop pool turquoise water, HVAC, skylights, roof terraces umbrellas, 3 weathered industrial port warehouse roof with corrugated turquoise metal, orange pipes and rooftop ventilation, 4 stack of shipping containers in rust red, muted teal and yellow with visible metal ribs and weathering. Row2 left to right: 5 yellow port loading crane industrial complex with cables and machinery, 6 beautiful white yacht viewed from directly above with sleek bow pointing up and dark blue windows, 7 coastal roadside cafe roof and outdoor terraces umbrellas tables, 8 a race spectator grandstand roof striped orange and cream with tiny colorful audience beneath awning. Each a distinct detached prop no terrain underneath no ground no text no labels. Match premium glossy 2D car game sprites, rich specific details and subtle wear, not flat icons, not pixel art, not 3D isometric. True alpha background, shadows kept tight to objects. 2048x1024 or square high-resolution atlas.

### 환경 알파 수정

> Edit this atlas ONLY to remove ALL white, gray, cream paper background and the broad soft ground shadows. Preserve the eight original prop illustrations and their grid arrangement exactly. Output actual clean binary transparent alpha between each isolated object and everywhere outside object silhouettes. No semitransparent white haze or partially opaque white canvas. Transparent empty padding around every object. Keep each prop surface opaque and its texture intact. This is a sprite sheet to composite directly over a dark coastal game map: no visible white or gray rectangle around any object. Eight separate props, same 4x2 grid.

## 온라인 통신

- PeerJS 1.5.5: MIT, https://github.com/peers/peerjs. 의존 패키지의 라이선스 고지는 `public/peerjs-licenses.txt`로 배포합니다.
- PeerServer Cloud는 연결 설정에만 사용하며 게임 상태는 WebRTC 참가자 사이에서 전송합니다. 운영 조건과 네트워크 제한: https://peerjs.com/server/cloud 및 https://peerjs.com/client/faq.
