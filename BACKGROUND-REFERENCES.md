# 2D 배경 참고 조사 · 2026-12-24

실제 게임 화면을 내려받아 눈으로 확인한 뒤, 화면 구성 방식을 SUNSET BAY에 적용했습니다. 참고 이미지 파일은 배포 에셋에 포함하지 않았습니다.

| 게임 / 확인한 화면 | 관찰 | 이번 적용 |
|---|---|---|
| [Death Rally Classic — 공식 Steam](https://store.steampowered.com/app/358270/Death_Rally_Classic/) / [공식 스크린샷](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/358270/ss_af0d6d932375236f72cbd47b4a4158c1d7df3686.1920x1080.jpg) | 아스팔트, 연석, 울타리, 식재와 건물의 층이 주행 공간을 구분함 | 선명한 도로 외곽, 보도, 꽃밭, 건물의 순서로 배치. 도로·지름길과 장식의 여유 거리 검사 |
| [Micro Machines 2 — DOS Games Archive 갤러리](https://www.dosgamesarchive.com/download/micro-machines-2-turbo-tournament/) | 작업대 화면의 나무결·못·나사·메모지처럼 주변 소품이 장소의 성격을 설명함 | 구간별 대표 소품: 해변 파라솔·보트, 공원 분수·바위 정원, 항구 탱크·창고, 도심 주택·카페 |
| [Super Off Road — Top Gear](https://www.topgear.com/car-news/gaming/remembering-classic-games-super-road-1989) / [확인한 게임 화면](https://www.drivingline.com/s3/drivingline.prd/media/2317313/super-off-road-2.jpg?copymetadata=true&mode=pad&quality=70&w=800) | 흙길과 선명한 적백 경계, 관중석, 짧은 깃발이 경기장 분위기를 만듦 | 관중·꽃밭·깃발·타이어·피트 정비 텐트를 도로 밖에 배치하고 모래·잔디·포장 지면을 구분 |

## 제작 및 구현

- 기존 환경 그림 8종에 독자 제작한 새 소품 8종을 추가: 주택, 분수, 정비 텐트, 해변 쉼터, 저장 탱크, 푸드트럭, 바위 정원, 등대.
- 건물·식물·관중·가로등·주차 차량·간판은 투명한 2D 평면 그림. 쿼터뷰 카메라와 점프·주행 물리·온라인 프로토콜은 유지.
- 보도와 나무 데크, 지면의 지역별 색 및 미세 입자는 Canvas로 제작. 작은 꽃밭·관중·깃발·타이어·가로등은 공용 Canvas 아틀라스.
- 새 그림의 원본: `public/assets/source/environment-details.png`. 런타임: `public/assets/environment-details.webp` (4096×512, 무손실 WebP, 2,562,946 bytes).
- 내장 imagegen으로 제작하고 알파만 한 차례 수정. 생성·수정 프롬프트는 [ASSET-LICENSES.md](ASSET-LICENSES.md#추가-2d-배경-소품)에 보관.
- 아틀라스 프레임은 픽셀 소스와 GPU 업로드를 공유. 실제 배치된 그림의 회전한 네 모서리까지 도로 침범 검사.

검증 화면과 수치: `artifacts/graphics/`, `artifacts/quarter-view/`, [VALIDATION.md](VALIDATION.md).

## 마을과 산길의 교차로

2026-12-30에 네 코스의 도로망, 지형과 교통을 함께 손봤다. [전후 전체 지도와 주행 화면](artifacts/improvements/districts/index.html)에서 지역별로 비교할 수 있다.

- Pixelbite의 [Environments](https://www.pixelbite.se/environments/)와 [Routes](https://www.pixelbite.se/routes/)에서 주변 공간을 먼저 나누고 그 안에서 경사와 굴곡, 재질과 여러 동선을 정하는 방식을 참고했다. DUST RUN은 광장 서쪽의 주거지와 동쪽의 경작지를 두 교차로로 연결했다. NEON DISTRICT는 상업 블록과 시장 사이를 달리고 IRON HARBOR는 부두의 물길과 창고를 끼고 돈다. 코스 밖 필지는 레이스 도로와 지름길, 교통 차선을 침범하지 않도록 간격을 검사한다.
- Criterion 디자이너 Richard Bunn의 [Burnout Paradise 교통 설계 회고](https://richardbunn.com/burnout-paradise)를 참고해 장소와 경기 종류에 따라 교통을 제한했다. 교차로는 시야와 폭이 확보되는 완만한 곳에 뒀다. 버스와 승용차는 레이서의 위치와 무관하게 움직이고 AI는 교차로 도착 시점의 빈 공간을 예측한다. 차선을 바꾸기 어려운 상황에서는 속도를 줄인다.
- [Rush Rally Origins](https://www.rushrally.co.uk/rushrallyorigins/)의 노면별 주행 차이를 참고했다. DUST RUN의 진입로에서 흙길이 포장으로 바뀌는 시점을 마을 입구에 맞췄다. 구간별 재질과 경사에 따라 기존 타이어 접지와 감속, 분진, 물보라가 달라진다.
- [Xbox Wire의 Forza Horizon 5 지형 제작 소개](https://news.xbox.com/en-us/2021/07/26/exploring-the-biomes-and-seasons-of-forza-horizon-5/)에서 협곡과 숲의 특징을 구분하는 방식을 참고했다. CLIFF EDGE에서는 구불구불한 강을 따라 암벽을 층층이 쌓고, 숲을 가르며 고도가 바뀌는 도로와 교각을 같은 좌표에 배치했다.

지도 제어점과 도로망, 지면 텍스처, 건물과 식생, 교량, 버스와 승용차는 이 프로젝트에서 직접 설계하고 캔버스와 Three.js 기본 도형으로 생성한다. 참고작의 지도·이미지·모델·음원은 포함하지 않았다.
