# Canvas 데스크톱 앱

배포된 웹(https://canvas-smoky-one.vercel.app)을 창 하나로 띄우는 Electron 껍데기.
화면·기능은 웹 배포(push)로 자동 업데이트되므로, 이 폴더는 아이콘·창 동작·로그인 연결을 바꿀 때만 다시 빌드한다.

## 빌드 (맥에서 맥·윈도우 둘 다)

```bash
cd desktop
npm install
npm run dist        # release/Canvas-<버전>-mac.dmg, release/Canvas-<버전>-windows-setup.exe
npm start           # 설치 없이 바로 실행 (개발용)
```

다시 배포할 때는 `package.json` 의 `version` 을 올린다.

## 구글 로그인

구글은 앱 안 창에서의 로그인을 막는다. 그래서:

1. 웹 로그인 버튼(`src/lib/googleLogin.js`)이 앱 안이면(`window.canvasDesktop`) 기본 브라우저로 구글 로그인을 연다.
2. 로그인이 끝나면 Supabase 가 `canvas-desktop://auth?state=…#access_token=…` 로 돌려보낸다.
3. 앱(`main.cjs`)이 state 를 확인하고 토큰을 웹 화면에 넘긴다.

Supabase 대시보드 → Authentication → URL Configuration → Redirect URLs 에
`canvas-desktop://**` 가 있어야 한다.

## 서명

- 맥: 애플 개발자 서명 없음(ad-hoc). 처음 열 때 차단되면 시스템 설정 → 개인정보 보호 및 보안 → "그래도 열기".
- 윈도우: 서명 없음. SmartScreen 경고가 뜨면 "추가 정보" → "실행".
