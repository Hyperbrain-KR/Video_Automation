// 데스크톱 앱에서 다운로드 진행·완료·실패를 화면 오른쪽 아래에 보여 준다
import {
  useDesktopDownloads, downloadPercent, dismissDownload,
  showDownloadInFolder, cancelDownload, startDesktopDownload,
} from '../../lib/desktopDownloads'

const linkBtn = {
  background: 'none', border: 'none', color: '#63b3ed', cursor: 'pointer',
  fontSize: 'var(--fs-md)', padding: 0, textDecoration: 'underline', whiteSpace: 'nowrap',
}
const closeBtn = {
  background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer',
  fontSize: 'var(--fs-xl)', padding: '0 2px', lineHeight: 1,
}

function Toast({ d }) {
  const pct = downloadPercent(d)
  const progressing = d.state === 'progressing'
  const failed = d.state === 'failed'
  const icon = progressing ? '↓' : d.state === 'completed' ? '✓' : failed ? '✕' : '–'
  const iconColor = progressing ? '#63b3ed' : d.state === 'completed' ? '#4ade80' : failed ? '#f87171' : '#94a3b8'
  const text = progressing
    ? `${d.filename} 받는 중…${pct != null ? ` ${pct}%` : ''}`
    : d.state === 'completed' ? `${d.filename} 저장됨`
      : failed ? `${d.filename} 다운로드 실패` : `${d.filename} 취소됨`

  return (
    <div style={{
      width: 280, background: 'rgba(30,40,60,0.96)', backdropFilter: 'blur(16px)',
      border: `1px solid ${failed ? 'rgba(248,113,113,0.45)' : 'rgba(99,179,237,0.35)'}`,
      borderRadius: 10, padding: '9px 12px', boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
      color: '#e2e8f0', fontSize: 'var(--fs-md)', fontWeight: 500,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color: iconColor, fontWeight: 700, width: 12, textAlign: 'center' }}>{icon}</span>
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
        {d.state === 'completed' && <button style={linkBtn} onClick={() => showDownloadInFolder(d.id)}>폴더에서 보기</button>}
        {failed && d.url && (
          <button style={linkBtn} onClick={() => { dismissDownload(d.id); startDesktopDownload(d.url) }}>다시 시도</button>
        )}
        <button
          style={closeBtn}
          title={progressing ? '다운로드 취소' : '닫기'}
          onClick={() => (progressing ? cancelDownload(d.id) : dismissDownload(d.id))}
        >×</button>
      </div>
      {progressing && (
        <div style={{ marginTop: 7, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
          <div style={{
            height: '100%', background: '#3b82f6', borderRadius: 2,
            width: pct != null ? `${pct}%` : '35%',
            transition: 'width 0.2s',
          }} />
        </div>
      )}
    </div>
  )
}

export default function DownloadToasts() {
  const list = useDesktopDownloads()
  if (!list.length) return null
  return (
    <div style={{
      position: 'fixed', right: 20, bottom: 20, zIndex: 9998,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      {list.slice(-4).map(d => <Toast key={d.id} d={d} />)}
    </div>
  )
}
