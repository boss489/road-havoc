# ROAD HAVOC 오디오 디자인

## 독창적인 4곡

기존 프로젝트의 합성 음악 제작 방식을 계승한 오리지널 음악입니다. 외부 음악·녹음·테마를 복제하거나 샘플링하지 않습니다.

| 음악 | 상황 | 템포 | 구성 |
| --- | --- | --- | --- |
| AFTERGLOW GARAGE | 차고·홈·클럽·결과 | 104 BPM | 32 마디 |
| CHROME CURRENT | 일반 레이스·타임 어택 | 144 BPM | 48 마디 |
| REDLINE PRESSURE | 전투·보스 레이스 | 144 BPM | 48 마디 |
| LAST LIGHT | 마지막 랩 | 144 BPM | 32 마디 |

빌드에서 원본 합성기를 실행해 로컬 MP3 파일과 메타데이터를 생성합니다. 레이스 중 음악 변경은 교차 페이드로 이어지며 음원 요청 실패가 출발을 막지 않습니다. 첫 터치·클릭·키 입력으로 오디오를 활성화합니다. 결과 진입 및 일시정지, 페이지 백그라운드 전환의 생명주기를 별도로 처리합니다.

## 믹싱과 접근성

전체·음악·엔진/환경·효과음 볼륨은 별도 저장되고 기존 음악 켜기/끄기를 유지합니다. 엔진은 차량별 음색, 가감속과 RPM, 노면(포장·젖은 도로·물·흙·모래·자갈·눈·빙판·화산재), 드리프트·체공·부스터를 실시간 반영합니다.

이벤트는 로컬 플레이어와 주변 차량의 거리 및 방향을 구분하며, 충돌·폭발·아이템·랩·결승·낙석·교통 위험·경찰·보상 등 서로 다른 효과음을 제공합니다. 우선순위가 낮은 발음은 동시 발음 한도에서 생략하고 경고는 음악을 잠시 낮춥니다. 제한된 모바일 CPU 사용을 위해 동시에 활성화되는 효과음과 디코딩하는 음악 수를 제한합니다.

## 검증

`npm test`와 `npm run build`를 실행한 다음 Chromium에서 실제 터치 주행과 오디오를 확인합니다. 측정된 피크, 음원 루프 연결점, 오디오 중단 및 재개, HTTP 실패 시 주행 유지를 확인합니다. 실제 휴대폰 스피커나 헤드폰에서의 청취는 별도 검증이 필요합니다.

디자인 참고: [Chrome Web Audio autoplay](https://developer.chrome.com/blog/web-audio-autoplay), [Wwise 인터랙티브 음악](https://www.audiokinetic.com/download/documents/Wwise_Fundamental_Approach_en.pdf#page=21), [Web Audio 컴프레서](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/createDynamicsCompressor).
