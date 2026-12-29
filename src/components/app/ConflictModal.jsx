// 다른 창(브라우저 탭·데스크톱 앱)이 같은 프로젝트를 먼저 저장해 자동 저장을 멈췄을 때 고르는 창
import { useState } from 'react'

export default function ConflictModal({ onUseRemote, onKeepMine }) {
  const [busy, setBusy] = useState(null)
  const run = (which, fn) => async () => {
    setBusy(which)
    try { await fn() } finally { setBusy(null) }
  }
  const btn = (primary) => ({
    flex: 1, padding: '9px 0', borderRadius: 8, fontSize: 'var(--fs-lg)', fontWeight: 700,
    cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1,
    border: primary ? 'none' : '1px solid rgba(255,255,255,0.18)',
    background: primary ? '#29D9D9' : 'rgba(255,255,255,0.06)',
    color: primary ? '#0B1418' : '#F4F4F4',
  })
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div role="alertdialog" aria-labelledby="conflict-title" style={{
        width: 420, background: '#1B1724', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 14,
        padding: 22, color: '#F4F4F4', boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
      }}>
        <div id="conflict-title" style={{ fontSize: 16, fontWeight: 800 }}>다른 창에서 이 프로젝트가 바뀌었어요</div>
        <div style={{ fontSize: 'var(--fs-lg)', lineHeight: 1.6, color: 'rgba(244,244,244,0.75)', marginTop: 10 }}>
          다른 브라우저 탭이나 데스크톱 앱에서 이 프로젝트를 먼저 저장했어요.
          서로 덮어쓰지 않도록 <b>이 화면의 자동 저장을 멈췄어요.</b>
        </div>
        <ul style={{ fontSize: 'var(--fs-md)', lineHeight: 1.7, color: 'rgba(244,244,244,0.6)', margin: '12px 0 0', paddingLeft: 18 }}>
          <li><b>다른 창 내용 불러오기</b> — 이 화면에서 저장 안 된 변경은 버려요</li>
          <li><b>이 화면으로 덮어쓰기</b> — 다른 창에서 저장한 변경이 사라져요</li>
        </ul>
        <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
          <button style={btn(true)} disabled={!!busy} onClick={run('remote', onUseRemote)}>
            {busy === 'remote' ? '불러오는 중…' : '다른 창 내용 불러오기'}
          </button>
          <button style={btn(false)} disabled={!!busy} onClick={run('mine', onKeepMine)}>
            {busy === 'mine' ? '저장 중…' : '이 화면으로 덮어쓰기'}
          </button>
        </div>
      </div>
    </div>
  )
}

// 창으로 돌아왔을 때 다른 창의 최신 내용을 불러왔다는 짧은 알림 (4초)
export function RemoteReloadNotice() {
  return (
    <div style={{
      position: 'fixed', top: 70, left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
      background: 'rgba(30,40,60,0.96)', border: '1px solid rgba(99,179,237,0.4)', borderRadius: 10,
      padding: '8px 14px', color: '#e2e8f0', fontSize: 'var(--fs-md)', fontWeight: 600,
      boxShadow: '0 4px 20px rgba(0,0,0,0.4)', pointerEvents: 'none',
    }}>
      다른 창에서 바뀐 내용을 불러왔어요
    </div>
  )
}
