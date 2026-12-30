# UCS

기존 UCS 공개 화면과 `ucsadmin`의 관리 화면 구성을 Next.js App Router와 TypeScript로 옮겼습니다. 실행 경로는 `/ucs`입니다. 프로젝트 건수, 기관 수, 연도 범위와 상세 번호는 조회 결과에서 계산합니다.

## 로컬 실행

Node.js 20.19와 npm으로 확인했습니다.

```powershell
npm ci
npx playwright install chromium
npm run dev
```

[UCS 홈](http://127.0.0.1:3000/ucs)에서 시작합니다. 관리자 로그인은 [로그인 화면](http://127.0.0.1:3000/ucs/admin/login)에서 `ucs.member` 계정으로 합니다.

| 경로 | 화면 |
| --- | --- |
| `/ucs` | 홈. V 이동, M 선택, P 펜, R 초기화 |
| `/ucs/projects` | 연도별 목록과 상세. 방향키로 이동하고 Esc로 닫기 |
| `/ucs/krds` | KRDS Inspector 및 UCS 적용 가이드 |
| `/ucs/templates` | UCSMAP과 UCSADMIN 미리보기 및 ZIP 다운로드 |
| `/ucs/about` | About |
| `/ucs/admin/login` | 관리자 로그인 |
| `/ucs/admin/projects` | 검색, 필터, 페이지 이동 |
| `/ucs/admin/projects/new` | 프로젝트 등록 |
| `/ucs/admin/projects/[id]/edit` | 프로젝트 수정 |

## 템플릿 파일

`public/template-files`에 미리보기와 ZIP을 함께 보관합니다. 압축을 모두 풀고 Chrome이나 Edge에서 `index.html`을 열면 됩니다. UCSMAP의 배경지도에는 인터넷 연결이 필요합니다. UCSADMIN은 브라우저에 예시 데이터를 저장하며 UCS 운영 계정이나 DB에 연결하지 않습니다.

원본을 갱신할 때 두 Vite 프로젝트에서 각각 `npm ci`와 `npm run build`를 실행한 뒤 UCS 루트에서 아래 명령을 실행합니다. 두 경로는 각 프로젝트의 루트입니다. 패키징은 UCSADMIN에 설치된 esbuild와 fflate를 사용합니다.

```powershell
node preview/package-templates.mjs "$HOME\muindo-map" "..\ucsadmin"
```

## KRDS Guide

홈과 공통 메뉴에서 KRDS Guide를 선택하면 [검사기](http://127.0.0.1:3000/ucs/krds)가 열립니다. 기존 가이드는 하단에서 펼칠 수 있습니다. 별도 검사 서버와 포트는 필요 없습니다.

- 화면은 public/krds/inspector, 엔진은 inspector/src, 판정 기준은 inspector/rules에 있습니다. API는 src/app/krds/inspector/api에 있습니다.
- npm run dev와 npm run build는 엔진을 먼저 컴파일합니다. 엔진 소스 수정 후 개발 중에는 npm run inspector:build를 실행합니다. 운영용 빌드는 npm run build 후 npm start로 시작합니다.
- 배포할 때 inspector/dist, inspector/package.json, inspector/rules, public 및 Node.js 런타임 의존성을 포함합니다. 실행 계정에 Chromium과 한글 폰트, .ucs-local/inspector 쓰기 권한이 필요합니다.
- 검사 결과 JSON은 .ucs-local/inspector 아래에 브라우저 세션별로 저장합니다. 세션 쿠키를 지우면 기존 PDF를 다시 요청할 수 없습니다. 파일은 자동으로 삭제되지 않습니다.
- 운영 모드는 공개 IPv4 사이트의 기본 HTTP·HTTPS 포트로 검사 대상을 제한합니다. 로컬 개발 모드에서는 테스트용 로컬 주소도 허용합니다. 외부 공개 전에는 검사 전용 계정과 네트워크 격리, 사용자별 요청 한도, 결과 보관 기간을 설정하세요.

## About 문의 메일

About의 Support 요청은 그룹웨어 SMTP로 담당자에게 메일을 보냅니다. 서버에 `SMTP_USER`와 `SMTP_PASS`를 설정하면 켜지며, 기본 서버는 `mail.all4land.com:465`입니다. 보내는 주소와 받는 주소는 `SUPPORT_MAIL_FROM`, `SUPPORT_MAIL_TO`로 바꿀 수 있습니다. 발송 코드는 `src/lib/server/mail.ts`와 `src/app/api/support/route.ts`에 있습니다.

SMTP 계정이 없거나 GitHub Pages 미리보기에서는 문의 내용 복사만 제공합니다. 발송 횟수는 접속 주소당 10분에 10건, 전체 1시간에 50건으로 제한하며 재시작하면 초기화됩니다. 리버스 프록시를 쓴다면 `Host` 헤더를 유지하고 `X-Real-IP`를 전달하세요.

## 저장과 인증

프로젝트는 `ucs.project`, 관리자 계정은 `ucs.member`에서 읽습니다. 연결 문자열은 서버 전용 `DATABASE_URL`입니다. 화면의 등록과 수정은 읽기 전용이라 저장되지 않습니다. 이미지는 기존 UCS 이미지 주소를 사용하므로 네트워크 상태에 따라 표시되지 않을 수 있습니다.

관리자 세션은 단일 서버 프로세스 메모리에 최대 8시간 유지되며 재시작하면 만료됩니다. 세션 식별자와 아이디 기억은 관리자 경로의 HttpOnly 쿠키를 사용합니다. 회원 테이블에 없는 계정은 `UCS_ADMIN_USERNAME`과 bcrypt 해시 `UCS_ADMIN_PASSWORD_HASH`를 함께 설정합니다. Next.js 환경 파일에서 해시의 각 `$`는 `\$`로 이스케이프합니다.

조회 컬럼은 `src/lib/server/postgres.ts`에 있습니다. 테이블 정의는 `db/ucs.sql`입니다.

| 필드 | 의미 |
| --- | --- |
| `id`, `y`, `nm`, `cl`, `ty` | 고유 식별자, 네 자리 연도, 프로젝트명, 기관, 유형 |
| `dt`, `sn`, `dc` | 기간, 부제, 설명 |
| `url`, `vurl` | 사이트 주소, 보기 주소 |
| `img`, `bg`, `main`, `sub`, `tp`, `tpm` | 썸네일, 배경, 메인, 서브, PC·모바일 타입 이미지 |

## 검증

```powershell
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

Playwright는 별도 개발 서버를 3181 포트에 실행하고 `.env.local`의 데이터베이스를 읽습니다. 같은 폴더에서 실행 중인 개발 서버가 있다면 먼저 종료하세요.
