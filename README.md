# BEYOND 2027 · 사회복지현장 바이브코딩 포럼 참가 신청 페이지

열매똑똑 Smart Work 사회복지현장 바이브코딩 포럼(2027. 1. 6.) 참가 신청 페이지.
빌드 없는 정적 페이지(Vercel) + Google Apps Script 웹앱 + Google 스프레드시트 구조.

```
index.html            신청 페이지
assets/style.css      포스터 스타일(청록·회청색 액자·테라코타 포인트)
assets/app.js         설정(CONFIG)과 폼 동작 — GAS_URL을 여기에 넣음
apps-script/Code.gs   구글 시트에 붙여 넣을 Apps Script (Vercel에는 배포되지 않음)
vercel.json           보안 헤더
```

## 1. 구글 시트 연결

1. **기관 Google 계정**으로 새 스프레드시트 생성 (개인 계정 사용 금지)
2. 시트 메뉴 **[확장 프로그램] > [Apps Script]** → 기본 코드를 지우고 `apps-script/Code.gs` 내용 전체 붙여 넣기 → 저장
3. 맨 위 `CONFIG` 확인
   - `CLOSE` 신청 마감 (기본값: 2027. 1. 5. 23:59)
   - `CAPACITY` 205호 교육장 현장 정원 (기본값 45, 0이면 제한 없음). 온라인 시청은 인원 제한 없음
   - `SEND_MAIL` 접수 확인 메일 발송 여부
4. 함수 목록에서 `setupSheet` 선택 → **실행** → 권한 승인 (시트에 `신청자` 탭과 머리글 생성)
5. **[배포] > [새 배포]** → 유형 **웹 앱**
   - 실행 사용자: **나**
   - 액세스 권한: **모든 사용자**
6. 발급된 `https://script.google.com/macros/s/…/exec` 주소 복사
7. `assets/app.js` 맨 위 `GAS_URL: ''` 따옴표 안에 붙여 넣기

> Apps Script 코드를 고친 뒤에는 **[배포] > [배포 관리] > 연필 아이콘 > 버전: 새 버전 > 배포**로 다시 배포해야 반영됨. 이렇게 하면 주소는 그대로 유지됨.

## 2. 가짜 데이터로 먼저 테스트

실제 공지 전에 가짜 이름·연락처(예: 홍길동, 010-0000-0001, test@example.org)로 2~3건 제출해 확인.

- [ ] 시트에 한 줄씩 저장되는지
- [ ] 같은 연락처·이메일로 다시 내면 "이미 신청되어 있습니다"가 뜨는지
- [ ] 확인 메일이 오는지 (메일은 스크립트 소유 계정에서 발송됨)
- [ ] 정원을 정했다면 `CAPACITY: 1`로 잠깐 바꿔 현장 마감 안내가 뜨는지

테스트가 끝나면 **테스트 행을 삭제**하고 공지 시작. 접수번호는 남은 행 기준으로 이어서 매겨짐.

## 3. GitHub → Vercel 배포

```powershell
git init
```
```powershell
git add .
```
```powershell
git commit -m "BEYOND 2027 참가 신청 페이지"
```

GitHub에 새 저장소를 만든 뒤 push → Vercel **Add New > Project**에서 저장소 선택
→ Framework Preset **Other**, Build Command·Output Directory는 비워 둠 → Deploy.

`GAS_URL`은 공개 페이지에서 호출하는 주소라 비밀 값이 아님. 웹앱은 신청 접수와 남은 자리 수만 응답하고 신청자 정보는 내보내지 않음.

## 4. 공유 미리보기(오픈그래프)·검색 등록

카카오톡·페이스북은 미리보기 이미지를 **전체 주소**로만 읽으므로 배포 주소가 들어가 있어야 함.

1. 현재 배포 주소: **https://vibe-forum-ochre.vercel.app**
   주소(도메인)가 바뀌면 `index.html`, `robots.txt`, `sitemap.xml`에서 이 주소를 모두 새 주소로 바꿈
2. 공유 카드 이미지: `assets/og-image.png` (1200×630)
3. 카카오톡에서 예전 미리보기가 계속 보이면 [카카오 공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 주소 입력 후 **캐시 초기화**
4. 검색 노출이 필요하면
   - 구글: [Search Console](https://search.google.com/search-console)에 주소 등록 → `sitemap.xml` 제출
   - 네이버: [서치어드바이저](https://searchadvisor.naver.com)에 사이트 등록 → 사이트맵 제출
   - 소유 확인용 메타 태그를 받으면 `index.html` `<head>`에 붙여 넣고 다시 배포
5. 행사 정보 구조화 데이터(JSON-LD Event)는 `index.html` `<head>`에 들어 있음. 유튜브 링크가 확정되면 `VirtualLocation`에 `"url"`을 추가

로고: `assets/logo-sasw.png`는 협회 원본 로고, `assets/logo-chest.png`는 포스터에서 잘라낸 것.
공동모금회 원본 로고 파일을 받으면 같은 이름으로 바꿔 넣으면 더 선명해짐.

## 5. 확정되면 바꿀 것

| 항목 | 위치 |
|---|---|
| 김종원·황흥기 발표 및 질의응답 세부 시간 | `index.html` 프로그램 영역 (현재 "조정될 수 있습니다" 안내 포함) |
| 유튜브 방송 링크 | `assets/app.js`와 `Code.gs`의 `YOUTUBE_URL` |
| 문의처 | `assets/app.js`와 `Code.gs`의 `CONTACT` |
| 확인 메일의 발표 제목·발표자 | `Code.gs`의 `EVENT.talks` (`index.html` 프로그램과 같게) |
| 신청 기간 | `assets/app.js`와 `Code.gs`의 `OPEN`·`CLOSE` (두 곳 같게) |
| 현장 정원 | `Code.gs`의 `CAPACITY` |

## 6. 배포 전 개인정보 체크

- [ ] 시트가 기관 계정 소유이고, 공유는 담당자만 (링크 공유 꺼짐)
- [ ] 계정 2단계 인증 사용
- [ ] 가짜 데이터 테스트 후 테스트 행 삭제
- [ ] 수집 항목이 안내문과 일치 (성함·연락처·소속 기관·이메일)
- [ ] 저장 위치(국외 서버 여부) 관련 고지가 필요한지 기관 개인정보 담당과 확인
- [ ] **파기 일정**: 행사 종료 후 1개월 이내 → **2027. 2. 6.까지** 개인정보 열 삭제
  (사전 질문을 남겨 두려면 성함·연락처·소속 기관·이메일 열을 지우고 `질문 대상`·`사전 질문`만 남김)

## 운영 메모

- 확인 메일 모양 확인: Apps Script 편집기에서 `testMail` 실행 → 시트 소유자에게 현장·온라인 메일이 한 통씩 발송됨 (시트에는 저장 안 됨).
- 확인 메일은 Outlook(Word 엔진)에서도 깨지지 않도록 표(table)로만 구성. `div` 테두리나 글꼴 상속으로 바꾸지 말 것.
- 온라인 신청자 메일에는 "온라인 링크는 포럼 15분 전 공개됩니다." 안내. `YOUTUBE_URL`을 넣으면 그 뒤 신청자부터 방송 버튼으로 바뀜.
- 확인 메일 하루 발송 한도: 개인 Gmail 100건, Google Workspace 1,500건. 한도를 넘으면 접수는 되고 `확인 메일` 열에 `실패`로 남음.
- 사전 질문은 `질문 대상` 열로 필터를 걸어 발표자별로 모아 사전 공유.
- 신청서에서 뺀 `직위`·`쌓고 있는 데이터`·`막히는 지점` 열은 시트에 빈칸으로 남음. 열을 지우면 코드와 열 위치가 어긋나니 **지우지 말고 숨기기**(열 머리 오른쪽 클릭 → 열 숨기기)만 할 것.
- 시트 셀이 `=`, `+`, `-`, `@`로 시작하면 앞에 `'`를 붙여 저장 (수식 실행 방지).
