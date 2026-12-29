// 결과 미리보기 + 이력 넘기기 + 다운로드 + 승인.
// 재생성 중·취소·오류 때도 기존 결과는 계속 보여준다.
// 단, 앞 노드가 넘겨준 결과(비디오 노드에 들어온 첫 프레임 이미지 등)는 이 노드의 결과가 아니므로 제외 (resultUrl 은 ownResultUrl)
//
// beforeApprove / afterApprove: 이미지 노드만 쓰는 버튼(캐릭터로 저장, 캐릭터 시트)을 끼우는 자리
import { useReactFlow } from '@xyflow/react'
import { CANVAS_API } from '../../lib/config'
import { canDesktopDownload, startDesktopDownload } from '../../lib/desktopDownloads'

export default function ResultPreview({
  id, data, isVideo, resultUrl, resultHistory, resultIndex, navigateHistory, downloadFilename,
  beforeApprove, afterApprove,
}) {
  const { updateNodeData } = useReactFlow()
  const LS_KEY = `thumbCollapsed_${id}`
  const thumbCollapsed = data.thumbCollapsed ?? (localStorage.getItem(LS_KEY) === 'true')

  if (!resultUrl) return null
  return (
    <div style={{ marginTop: 8 }}>
      <div
        className="nopan nodrag"
        onClick={() => {
          const next = !thumbCollapsed
          localStorage.setItem(LS_KEY, String(next))
          updateNodeData(id, { thumbCollapsed: next })
        }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          cursor: 'pointer', marginBottom: thumbCollapsed ? 0 : 6,
          padding: '2px 0',
        }}
      >
        <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.04em' }}>
          결과 미리보기
        </span>
        <span style={{
          fontSize: 'var(--fs-xs)', color: 'var(--t4)',
          transform: thumbCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s',
          display: 'inline-block',
        }}>▾</span>
      </div>
      {!thumbCollapsed && (isVideo
        ? <video src={resultUrl} controls style={{ width: '100%', borderRadius: 7 }} />
        : <img src={resultUrl} alt="생성 결과" style={{ width: '100%', borderRadius: 7, display: 'block' }} />
      )}
      {!thumbCollapsed && resultHistory.length > 1 && (
        <div className="nopan nodrag" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: 8, marginTop: 6,
        }}>
          <button
            onClick={() => navigateHistory(resultIndex - 1)}
            disabled={resultIndex === 0}
            style={{
              background: 'none', border: 'none', padding: '2px 6px',
              cursor: resultIndex === 0 ? 'default' : 'pointer',
              fontSize: 16, lineHeight: 1,
              color: resultIndex === 0 ? 'var(--t5)' : 'var(--t2)',
            }}
          >‹</button>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', fontWeight: 600, minWidth: 30, textAlign: 'center' }}>
            {resultIndex + 1} / {resultHistory.length}
          </span>
          <button
            onClick={() => navigateHistory(resultIndex + 1)}
            disabled={resultIndex === resultHistory.length - 1}
            style={{
              background: 'none', border: 'none', padding: '2px 6px',
              cursor: resultIndex === resultHistory.length - 1 ? 'default' : 'pointer',
              fontSize: 16, lineHeight: 1,
              color: resultIndex === resultHistory.length - 1 ? 'var(--t5)' : 'var(--t2)',
            }}
          >›</button>
        </div>
      )}
      {!thumbCollapsed && <>
        <a
          href={`${CANVAS_API}/api/download?url=${encodeURIComponent(resultUrl)}&filename=${encodeURIComponent(downloadFilename)}`}
          download={downloadFilename}
          onClick={e => {
            // 데스크톱 앱: 브라우저를 띄우지 않고 앱이 직접 받는다 (진행 상황은 화면 오른쪽 아래)
            if (!canDesktopDownload()) return
            e.preventDefault()
            startDesktopDownload(e.currentTarget.href)
          }}
          style={{ display: 'block', textDecoration: 'none', marginTop: 6 }}
        >
          <div style={{
            width: '100%', padding: '6px 0', textAlign: 'center',
            background: 'var(--btn-done-bg)',
            border: '1px solid var(--btn-done-border)', borderRadius: 6,
            fontSize: 'var(--fs-sm)', fontWeight: 700, color: 'var(--btn-done-text)',
            cursor: 'pointer',
          }}>
            ↓ 다운로드
          </div>
        </a>

        {beforeApprove}

        {/* 승인 버튼 */}
        <button className="nopan nodrag"
          onClick={() => updateNodeData(id, { approved: !data.approved })}
          style={{
            width: '100%', padding: '5px 0', marginTop: 6,
            background: data.approved ? 'rgba(34,197,94,0.13)' : 'var(--node-bg)',
            border: `1px solid ${data.approved ? 'rgba(34,197,94,0.5)' : 'var(--sep2)'}`,
            borderRadius: 6, fontSize: 'var(--fs-sm)', fontWeight: 700,
            color: data.approved ? '#22c55e' : 'var(--t4)',
            cursor: 'pointer', fontFamily: 'inherit',
            transition: 'all 0.15s',
          }}
        >{data.approved ? '✓ 승인됨' : '✓ 승인'}</button>

        {afterApprove}
      </>}
    </div>
  )
}
