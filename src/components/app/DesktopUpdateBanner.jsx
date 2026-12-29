// 데스크톱 앱 새 버전 알림 (브라우저에서는 뜨지 않는다)
import { useEffect, useState } from 'react'
import {
  getDesktopAppInfo, findDesktopUpdate, startInstallerDownload,
  installReadyUpdate, onDesktopUpdateEvent,
} from '../../lib/desktopAppUpdate'

const DISMISS_KEY = 'canvas-desktop-update-dismissed'

export default function DesktopUpdateBanner() {
  const [info, setInfo] = useState(null)
  const [available, setAvailable] = useState(null)   // { version, url }
  const [ready, setReady] = useState(null)           // 윈도우: 받아 둔 버전
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let alive = true
    getDesktopAppInfo().then(async i => {
      if (!alive || !i) return
      setInfo(i)
      if (i.updateReady) setReady(i.updateReady)
      const u = await findDesktopUpdate(i)
      if (alive && u && sessionStorage.getItem(DISMISS_KEY) !== u.version) setAvailable(u)
    })
    const off = onDesktopUpdateEvent(ev => { if (ev?.state === 'ready') setReady(ev.version) })
    return () => { alive = false; off() }
  }, [])

  if (hidden || (!ready && !available)) return null

  const dismiss = () => {
    if (available) sessionStorage.setItem(DISMISS_KEY, available.version)
    setHidden(true)
  }

  return (
    <div style={{
      position: 'fixed', bottom: 72, left: '50%', transform: 'translateX(-50%)',
      zIndex: 9999, display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(30,40,60,0.96)', backdropFilter: 'blur(16px)',
      border: '1px solid rgba(74,222,128,0.4)',
      borderRadius: 12, padding: '10px 16px',
      boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
      color: '#e2e8f0', fontSize: 'var(--fs-lg)', fontWeight: 500,
    }}>
      <span style={{ fontSize: 16 }}>🖥</span>
      {ready
        ? <span>데스크톱 앱 새 버전({ready}) 준비됨</span>
        : <span>데스크톱 앱 새 버전({available.version})이 있어요</span>}
      <button
        onClick={dismiss}
        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 'var(--fs-lg)', padding: 0 }}
      >나중에</button>
      <button
        onClick={() => {
          if (ready) { installReadyUpdate(); return }
          startInstallerDownload(info, available.url)
          setHidden(true)
        }}
        style={{
          background: '#22c55e', border: 'none', color: '#fff',
          borderRadius: 7, padding: '4px 12px', fontSize: 'var(--fs-lg)',
          fontWeight: 700, cursor: 'pointer',
        }}
      >{ready ? '다시 시작' : '받기'}</button>
    </div>
  )
}
