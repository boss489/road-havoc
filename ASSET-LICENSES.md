# 에셋 출처 및 라이선스

## 이 프로젝트에서 제작한 리소스

| 경로 | 제작 방식 |
|---|---|
| `public/assets/source/vehicles.png` | 내장 imagegen으로 생성한 8종 독자 차량 원본 |
| `public/assets/cars.png`, `cars.json`, `environment.png` | 기존 2D 원본 아틀라스. 환경은 현재 렌더러에서 사용하며 차량은 개별 PNG로 사용 |
| `src/models.ts`, `public/assets/cars/*.png` | 기존 2D 차량 PNG와 쿼터뷰 공간에 배치하는 코드 |
| `public/assets/tour/*.webp` | 코스별 지형과 주요 구간을 바탕으로 직접 그린 벡터 일러스트 11장. 1080×648 WebP로 변환 |
| `public/assets/source/garage.png` | 현재 차고 표지의 imagegen 원본 |
| `public/assets/garage.webp` | 기존 imagegen 차고 원본의 WebP 내보내기 |
| `public/assets/source/environment.png` | 내장 imagegen 환경 일러스트 원본 |
| `public/assets/source/environment-clean.png` | 이전 버전 imagegen 배경 제거 원본 보관 |
| `src/world.ts` | 독자적인 도로·연석·해안·노면 텍스처와 기존 2D 환경 그림의 배치 |
| `src/item-visuals.ts` | 독자 3D 아이템 모형·전기·수리·방어·폭발 효과와 부드러운 발광 텍스처 |
| `src/track.ts`, `src/circuits.ts`, `src/world.ts` | 독자적인 10개 스플라인 코스, 절차적 노면·굴곡·추가 지역 소품. 외부 게임 모델·텍스처 없음 |
| `src/audio.ts`, `src/audio-mix.ts`, `src/audio-voice.ts`, `src/samples.ts` | Web Audio로 엔진음과 효과음을 합성하고 주행 상황에 맞춰 재생하는 코드 |
| `public/sound/rev.mp3`, `roadbed.mp3`, `drive.mp3` | 2026년 12월 31일 OpenAI Sound로 ROAD HAVOC용 엔진음과 타이어 소리, 충돌·니트로 효과음을 생성한 뒤 구간을 편집해 모노 MP3로 저장했습니다. |
| `public/assets/night-drive.wav`, `scripts/music.mjs` | 직접 만든 144 BPM 26.67초 신스웨이브 루프와 생성 소스 |
| `public/icon.svg`, `icon-*.png`, `src/main.ts`의 SVG | 직접 작성한 앱 마크·UI 아이콘 |

실제 자동차 브랜드 로고·상용 게임 에셋·외부 음악 샘플을 사용하지 않았습니다. 생성물은 이 프로젝트를 위해 제작되었으며 제3자 에셋 라이선스를 별도로 부착하지 않았습니다. 상표 등록·독점 권리 검토는 수행하지 않았습니다.

## 포함된 오픈소스

| 항목 | 라이선스 | 위치 |
|---|---|---|
| Rajdhani Medium / Bold | SIL Open Font License 1.1 | `public/assets/fonts/OFL.txt` |
| Three.js 0.188.0 | MIT | `node_modules/three/LICENSE` |
| Vite | MIT | `node_modules/vite/LICENSE.md` |
| TypeScript | Apache-2.0 | `node_modules/typescript/LICENSE.txt` |
| Playwright | Apache-2.0 | `node_modules/playwright/LICENSE` |
| sharp (제작 도구) | Apache-2.0 | `node_modules/sharp/LICENSE` |

Rajdhani는 [Google Fonts 원본 저장소](https://github.com/google/fonts/tree/main/ofl/rajdhani)에서 가져와 프로젝트에 포함했습니다. 정확한 설치 버전과 전이 의존성은 `package-lock.json`에 고정되어 있습니다.

## 이전 2D 버전의 이미지 생성 프롬프트

현재 차량과 배경은 아래 내장 `image_gen` 원본을 다시 사용합니다. Circuit Superstars의 이미지·모델·텍스처는 포함하지 않았습니다. CLI/API 키 방식은 사용하지 않았습니다. 생성 원본은 위 경로에 보존되어 있습니다.

### 차량

> Create a production sprite atlas for original premium semi-realistic illustrated 2D top-down racing videogame ROAD HAVOC. TRANSPARENT BACKGROUND. Exactly EIGHT individual whole cars in a perfectly regular 4-column x 2-row grid, each car centered within its equal cell with generous empty padding. Large image 2048x2048 or best resolution. All cars point exactly straight UP, near orthographic top view with roof hood windshield rear window trunk visible, very slight perspective revealing body sides. No text labels, no ground, no cast shadows, no people. Detailed automotive painted illustration, convincing glossy metallic highlights, black tires, mirrors, headlights, red tail lights, aerodynamic complex shaped bodywork, grilles, panel seams, subtle decals, NOT rectangles. Ordered left to right top row: 1 orange balanced sport coupe with twin dark racing stripes and rear wing; 2 bulky dark red classic muscular wide coupe with exposed hood blower; 3 ivory low pointed exotic supercar with black canopy and wide aero; 4 turquoise Japanese-inspired drift coupe with broad white stripe and big spoiler. Bottom row: 5 heavy olive armored SUV with roof armor and squared wheel arches; 6 electric cobalt blue futuristic hypercar with silver accents; 7 yellow offroad rally truck with roof rack and large tires; 8 deep violet stealth supercar with split rear wing, luminous purple accents. Eight distinctly different silhouettes and mechanical details, premium polished game sprites. Each approximately 256x512 pixels of useful car detail minimum. Flat cutout alpha, absolutely no colored background.

### 차고

> Original high-end arcade racing videogame ROAD HAVOC garage key art. Cinematic premium semi-realistic painted illustration, wide landscape 1536x1024 composition. Beautiful original burnt-orange metallic modern sports coupe with black twin racing stripes, low wide aerodynamic nose, sculpted hood, black glass, white LED headlights, forged dark wheels, large rear wing, small white racing number 07 on side, no manufacturer badges. Full car 3/4 front view, nose towards lower left, car positioned middle right, it fills 65% width. Industrial coastal racing workshop at blue hour and warm sunset, huge horizontal windows behind show teal harbor water and distant sunset cranes, ceiling linear fluorescent lamps, red-orange strip lights, tool chests, lift equipment, polished weathered dark concrete floor reflecting car, fine haze. Sophisticated warm orange versus deep blue teal, photographic lighting and painted detailed surfaces, credible mechanical bodywork, rich shadow, high dynamic range. Leave upper left and lower left dark uncluttered negative space for UI overlays. NO text, NO logos, NO UI, NO watermark, NO people. This is final game art, not a sketch.

### 환경

> Create final game-ready environment prop atlas for premium semi-realistic illustrated 2D top-down coastal racing game ROAD HAVOC. Transparent background, 4 columns x 2 rows, 8 isolated objects, each centered within its own equal square cell with plenty empty transparent margin, absolutely no overlaps. All viewed from directly overhead / near orthographic top view with slightly visible south and east side walls for depth. Detailed warm sunset illumination from upper left, crisp painted materials with convincing volumes. Row1 left to right: 1 a cluster of three lush green coastal palm trees with separate trunks and irregular overlapping fronds, 2 a modern cream coastal hotel building with rectangular rooftop pool turquoise water, HVAC, skylights, roof terraces umbrellas, 3 weathered industrial port warehouse roof with corrugated turquoise metal, orange pipes and rooftop ventilation, 4 stack of shipping containers in rust red, muted teal and yellow with visible metal ribs and weathering. Row2 left to right: 5 yellow port loading crane industrial complex with cables and machinery, 6 beautiful white yacht viewed from directly above with sleek bow pointing up and dark blue windows, 7 coastal roadside cafe roof and outdoor terraces umbrellas tables, 8 a race spectator grandstand roof striped orange and cream with tiny colorful audience beneath awning. Each a distinct detached prop no terrain underneath no ground no text no labels. Match premium glossy 2D car game sprites, rich specific details and subtle wear, not flat icons, not pixel art, not 3D isometric. True alpha background, shadows kept tight to objects. 2048x1024 or square high-resolution atlas.

### 환경 알파 수정

> Edit this atlas ONLY to remove ALL white, gray, cream paper background and the broad soft ground shadows. Preserve the eight original prop illustrations and their grid arrangement exactly. Output actual clean binary transparent alpha between each isolated object and everywhere outside object silhouettes. No semitransparent white haze or partially opaque white canvas. Transparent empty padding around every object. Keep each prop surface opaque and its texture intact. This is a sprite sheet to composite directly over a dark coastal game map: no visible white or gray rectangle around any object. Eight separate props, same 4x2 grid.

## 추가 2D 배경 소품

`public/assets/source/environment-details.png`는 내장 `image_gen`으로 제작한 8종 원본입니다. `scripts/assets.mjs`가 투명 여백을 포함한 512px 프레임 8개를 `public/assets/environment-details.webp`로 무손실 내보냅니다. CLI/API 키 방식은 사용하지 않았습니다. 참고 게임의 배경이나 캐릭터 이미지를 복제·배포하지 않았으며 구성 참고 기록은 [BACKGROUND-REFERENCES.md](BACKGROUND-REFERENCES.md)에 있습니다.

### 생성 프롬프트

> Create a single production sprite atlas for the original racing game ROAD HAVOC: EXACTLY EIGHT separate environmental landmark clusters in a strict FOUR COLUMN by TWO ROW equal-square grid. Landscape canvas 2048x1024 or highest landscape resolution. TRUE TRANSPARENT BACKGROUND with ample transparent margins around each cell, no overlap. Crisp detailed hand-painted 2D videogame sprites, warm coastal Mediterranean palette, soft warm sunlight upper left, vivid but tasteful terracotta, teal, sage green and cream. Near orthographic OVERHEAD TOP DOWN view (camera 80 degrees above ground, minimal front wall, chiefly rooftops), NOT isometric perspective. Match premium illustrated small top-down car sprites. No text, no letters, no logos, no roads, no large square base tiles, no cast shadow outside objects. Tight dark occlusion beneath objects only. Distinct silhouettes, clear fine detail, not blurry.
> TOP ROW left to right:
> 1: A compact coastal residential courtyard block: three adjoining cream stucco houses with terracotta tiled roofs, skylights, small teal shutters, courtyard with tiny leafy plants and a stone path. A whole cohesive building cluster, asymmetrical footprint.
> 2: A circular landscaped town park fountain: turquoise circular pool with stone rim, central spray seen from overhead, four curved flower beds with red yellow flowers, two wooden benches, short clipped hedges. One isolated circular park vignette.
> 3: Race team service paddock: two white and coral racing canopy tents side by side, one raised hood mechanic work area, tool trolley, four spare racing wheels and fuel cans. No legible brands. Objects packed into one cohesive small paddock cluster.
> 4: Beach rest area: three striped turquoise cream and orange parasols seen from above, pairs of loungers, two surfboards and a small wooden lifeguard hut. No enclosing base, no sand rectangle.
> BOTTOM ROW left to right:
> 5: Industrial dock utility yard: two round cylindrical white storage tanks viewed from overhead with visible top pipes, adjacent pallet stacks and rust-red shipping drums, short yellow striped service slab fitting the silhouette.
> 6: Seaside food market: two colorful food vans with orange and teal serving awnings, three small cafe tables with pale umbrellas, tiny overhead people and bunting linking the awnings. No readable writing.
> 7: Coastal green rock garden: three varied broadleaf trees and one pine with clearly different dark and light green canopies, weathered pale boulders, small wildflowers. No palms. No rectangular grass patch.
> 8: Small red-and-cream coastal lighthouse viewed from overhead, circular roof and adjoining keeper's cottage with blue-gray roof, short wooden boat jetty with mooring posts. Compact cohesive silhouette, no water or rectangular ground background.
> All eight objects fully inside their separate cells with at least 24px clear padding. Use the whole cell for each cluster. True clean alpha outside painted objects, no white or checkerboard painted canvas. This is ONE coherent eight-frame game sprite atlas, not a presentation or screenshots.

### 알파 수정 프롬프트

> Edit ONLY the alpha/background of this eight-frame game sprite atlas. Remove ALL pale white, cream, gray paper-like background haze, pastel halos and ground shadows between and around the eight objects. The outer empty margins and the space between every object must be truly transparent alpha 0, not semitransparent white. Make all object surfaces fully opaque alpha 255, including roofs, white tents, umbrellas and tanks. Preserve the existing detailed artwork, colors, exact 4 columns by 2 rows layout and each object size. Do not add or remove any object. Clean crisp cutout silhouettes, genuine transparent background. No checkerboard pixels.

## 온라인 통신 라이선스

- PeerJS 1.5.5: MIT, https://github.com/peers/peerjs. 의존 패키지의 라이선스 고지는 `public/peerjs-licenses.txt`로 배포합니다.
- PeerServer Cloud는 연결 설정에만 사용하며 게임 상태는 WebRTC 참가자 사이에서 전송합니다. 운영 조건과 네트워크 제한: https://peerjs.com/server/cloud 및 https://peerjs.com/client/faq.
