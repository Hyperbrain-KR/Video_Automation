// 웹 화면에 데스크톱 앱 전용 기능만 열어 준다
// (구글 로그인을 기본 브라우저에서 하기, 생성 결과를 앱이 직접 다운로드하기, 앱 새 버전 받기)
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('canvasDesktop', {
  // 웹 화면이 "이 기능이 있는 앱인지" 확인할 때 쓴다
  features: ['login', 'download', 'update'],
  // 앱 버전·운영체제, (윈도우) 받아 둔 새 버전
  getInfo: () => ipcRenderer.invoke('app:info'),
  // 새 버전: 윈도우는 받아 둔 것을 설치하며 다시 시작, 맥은 설치 파일을 받아 연다
  installUpdate: () => ipcRenderer.invoke('update:install'),
  downloadUpdate: url => ipcRenderer.invoke('update:download', url),
  onUpdateEvent: cb => {
    const listener = (_e, ev) => cb(ev)
    ipcRenderer.on('update:event', listener)
    return () => ipcRenderer.removeListener('update:event', listener)
  },
  // 로그인 시작: 로그인 끝나고 앱으로 돌아올 주소를 받는다
  beginLogin: () => ipcRenderer.invoke('login:begin'),
  // Supabase 가 준 구글 로그인 주소를 기본 브라우저로 연다
  openLogin: url => ipcRenderer.invoke('login:open', url),
  // 다운로드: 다운로드 폴더에 저장하고 진행 상황을 onDownloadEvent 로 알린다
  download: url => ipcRenderer.invoke('download:start', url),
  showDownload: id => ipcRenderer.invoke('download:show', id),
  cancelDownload: id => ipcRenderer.invoke('download:cancel', id),
  onDownloadEvent: cb => {
    const listener = (_e, ev) => cb(ev)
    ipcRenderer.on('download:event', listener)
    return () => ipcRenderer.removeListener('download:event', listener)
  },
})
