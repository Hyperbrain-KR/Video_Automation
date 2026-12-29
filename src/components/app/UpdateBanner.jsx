// 새 버전이 배포됐을 때 화면 아래에 뜨는 알림
export default function UpdateBanner({ onOpenChangelog }) {
  return (
    <div style={{
      position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)',
      zIndex: 9999, display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(30,40,60,0.96)', backdropFilter: 'blur(16px)',
      border: '1px solid rgba(99,179,237,0.4)',
      borderRadius: 12, padding: '10px 16px',
      boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
      color: '#e2e8f0', fontSize: 'var(--fs-lg)', fontWeight: 500,
    }}>
      <span style={{ fontSize: 16 }}>🚀</span>
      <span>새 버전이 배포됐습니다</span>
      <button
        onClick={onOpenChangelog}
        style={{ background: 'none', border: 'none', color: '#63b3ed', cursor: 'pointer', fontSize: 'var(--fs-lg)', padding: 0, textDecoration: 'underline' }}
      >업데이트 내역</button>
      <button
        onClick={() => window.location.reload()}
        style={{
          background: '#3b82f6', border: 'none', color: '#fff',
          borderRadius: 7, padding: '4px 12px', fontSize: 'var(--fs-lg)',
          fontWeight: 700, cursor: 'pointer',
        }}
      >새로고침</button>
    </div>
  )
}
