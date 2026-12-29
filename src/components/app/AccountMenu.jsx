// 좌하단 계정 버튼: 로그인한 계정 표시 + 로그아웃
import { useEffect, useRef, useState } from 'react'
import { signOutAndReset } from '../../lib/googleLogin'

export default function AccountMenu({ user }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const meta = user?.user_metadata ?? {}
  const name = meta.full_name || meta.name || user?.email?.split('@')[0] || '계정'
  const avatar = meta.avatar_url || meta.picture || null

  useEffect(() => {
    if (!open) return
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const logout = async () => {
    setBusy(true)
    await signOutAndReset()
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(v => !v)}
        title={`${name} (${user?.email ?? ''})`}
        style={{
          width: 32, height: 32, borderRadius: 7, padding: 0, overflow: 'hidden',
          border: `1px solid ${open ? 'rgba(41,217,217,0.5)' : 'var(--controls-border)'}`,
          background: 'var(--controls-bg)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.2)', color: 'var(--controls-fill)', fontSize: 'var(--fs-lg)', fontWeight: 700,
        }}
      >
        {avatar
          ? <img src={avatar} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : name.slice(0, 1).toUpperCase()}
      </button>

      {open && (
        <div style={{
          position: 'absolute', left: 40, bottom: 0, zIndex: 200, minWidth: 220,
          background: 'rgba(20,17,28,0.97)', border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 10, padding: 12, boxShadow: '0 8px 28px rgba(0,0,0,0.45)',
          color: '#F4F4F4', fontSize: 'var(--fs-md)',
        }}>
          <div style={{ fontWeight: 700, fontSize: 'var(--fs-lg)' }}>{name}</div>
          <div style={{ color: 'rgba(244,244,244,0.55)', marginTop: 2, wordBreak: 'break-all' }}>{user?.email}</div>
          <button
            onClick={logout}
            disabled={busy}
            style={{
              marginTop: 12, width: '100%', padding: '7px 0', borderRadius: 7,
              border: '1px solid rgba(227,64,84,0.45)', background: 'rgba(227,64,84,0.12)',
              color: '#FF8A98', fontSize: 'var(--fs-md)', fontWeight: 700, cursor: busy ? 'default' : 'pointer',
            }}
          >{busy ? '로그아웃 중…' : '로그아웃'}</button>
          <div style={{ marginTop: 8, color: 'rgba(244,244,244,0.4)', fontSize: 'var(--fs-sm)', lineHeight: 1.5 }}>
            로그아웃하면 다음 로그인 때 구글 계정을 다시 고를 수 있어요.
          </div>
        </div>
      )}
    </div>
  )
}
