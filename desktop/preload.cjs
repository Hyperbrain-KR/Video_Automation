// 웹 화면에 데스크톱 앱 전용 기능 두 개만 열어 준다 (구글 로그인을 기본 브라우저에서 하기 위함)
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('canvasDesktop', {
  // 로그인 시작: 로그인 끝나고 앱으로 돌아올 주소를 받는다
  beginLogin: () => ipcRenderer.invoke('login:begin'),
  // Supabase 가 준 구글 로그인 주소를 기본 브라우저로 연다
  openLogin: url => ipcRenderer.invoke('login:open', url),
})
