# DRIVER CLUB – 상시 도전 + 선택형 외형 상점
- 15개 상시 과제: 완주 1·3·10회, 4·8개 코스, 투어 보스, 해안 완주/포디움, 네온 근접 추월/무리스폰, 사막 드리프트, 항구 니트로, 빗길 무리스폰, VELOCITY CLEAN RACE, MAGMA RIFT 타임 어택.
- 과제 탭에서 해당 경기를 바로 선택할 수 있고 경기 전 목표 및 결과에서 새로 달성한 과제와 진행률을 볼 수 있습니다. 기록이 저장된 싱글 경기만 집계됩니다. 상시 과제로 마감/일일 출석 압박 없음. 보상은 과제당 한 번만 수령합니다.
- STYLE TOKEN은 기존 CR와 분리되며 스타일 전용입니다. 4개의 컬러·장식 테마 (ARCTIC CIRCUIT, NIGHT SIGNAL, DUNE RUNNER, CRIMSON APEX)는 모두 무료 완주·과제 보상으로 해금 가능. 총 보상이 합산 해금 비용보다 많습니다. 외형 테마는 기존 도색/부품과 별도 적용 및 해제되며 능력치와 온라인 공정성을 바꾸지 않습니다.
- 모의 결제는 스타일별 고정 비소비성 SKU를 사용. 성공·보류·실패·취소 상태를 분리하고 중복 로컬 영수증으로 재지급하지 않습니다. 지불 정보 또는 실제 결제/광고/유료 코인 없음. 설정과 기존 IndexedDB 프로필 뒤에 선택적 club 필드만 추가.
- 앱 출시 시에는 mock provider 제거, 플랫폼 결제 SDK와 검증 서버 연결, 구매 토큰/계정별 영수증 검증·중복 방지/복원·취소 및 환불 처리, 스토어 정책 검토가 별도 필요. 현재 로컬 세이브는 실제 결제 영수증의 권위 있는 출처가 아닙니다.

## 참고 (설계 원리)
- [Forza Horizon 5 First Drive](https://forza.net/de-DE/news/forza-horizon-5-first-drive): 과제 선택, 수행 후 보상 수령의 플레이 루프. 본 게임은 기간 제한 없이 상시 과제로 구현합니다.
- [Google Play one-time products](https://support.google.com/googleplay/android-developer/answer/16430488?hl=en): 고정 상품과 구매 옵션 개념을 참고하되 실제 빌링은 연결하지 않습니다.
