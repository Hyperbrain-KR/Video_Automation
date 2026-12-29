// 생성 상태 영역: 상태 뱃지·크레딧, 진행 메시지, 느림 경고, 작업 번호·취소,
// 엘리먼트 경고, 오류(안전 수정·결과 다시 불러오기·다시 시도), 재인증 안내
import { useState, useContext } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { higgsfieldHandlerRef, higgsfieldResumeHandlerRef } from '../../lib/higgsfieldHandlerRef'
import { ownJobIdOf } from '../../lib/nodeResult'
import { friendlyError } from '../../lib/friendlyError'
import { ProjectContext } from '../../lib/ProjectContext'
import SafetyFixModal from '../../components/SafetyFixModal'
import { C } from './styles'

export default function GenStatus({ id, data, isVideo, status, cfg, isLoading, elapsed, resultUrl }) {
  const { updateNodeData, getNodes } = useReactFlow()
  const isAuthError = status === 'auth_error'

  // 차단 오류: 코드가 없던 때 저장된 노드는 문구로 판단한다. 이미지가 원인(IMAGE_NSFW)이면 프롬프트 수정은 제안하지 않는다.
  const projectId = useContext(ProjectContext)
  const [fixPrompt, setFixPrompt] = useState(null)
  const blockCode = status !== 'error' ? null
    : data.errorCode ?? (/안전 시스템에 의해 차단/.test(data.error ?? '') ? 'SAFETY' : null)
  const promptSourceId = useStore(s => s.edges.find(e => e.target === id && e.targetHandle === 'prompt')?.source ?? null)
  const promptText = useStore(s => {
    const d = s.nodes.find(n => n.id === promptSourceId)?.data
    return d?.prompt || d?.value || ''
  })
  const fixable = (blockCode === 'SAFETY' || blockCode === 'IP') && !!promptText

  const applySafetyFix = (fix, regenerate) => {
    const read = () => getNodes().find(n => n.id === promptSourceId)?.data
    const src = read()
    const field = src?.prompt ? 'prompt' : 'value'
    if (src?.[field] !== fix.before) return '그사이 프롬프트가 바뀌었습니다. 다시 수정해주세요.'
    updateNodeData(promptSourceId, {
      [field]: fix.after,
      safetyFix: { before: fix.before, after: fix.after, segments: fix.segments, count: fix.count },
    })
    setFixPrompt(null)
    if (!regenerate) return null
    // 새 프롬프트가 반영된 뒤에 생성해야 옛 프롬프트로 제출되지 않는다
    const start = (tries = 0) => {
      if (read()?.[field] === fix.after) higgsfieldHandlerRef.current?.(id)
      else if (tries < 60) setTimeout(() => start(tries + 1), 50)
    }
    start()
    return null
  }

  return (
    <>
      {/* 상태 뱃지 + 크레딧 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.07em',
          color: status === 'error' ? C.red : status === 'idle' ? C.muted : C.cyan,
          background: 'var(--node-bg)',
          border: `1px solid ${status === 'error' ? 'rgba(227,64,84,0.2)' : 'var(--sep2)'}`,
          borderRadius: 4, padding: '2px 8px',
        }}>
          <span style={{
            width: 5, height: 5, borderRadius: '50%',
            background: cfg.dot, boxShadow: cfg.glow, display: 'inline-block',
            animation: isLoading ? 'pulse 1.2s ease-in-out infinite' : 'none',
          }} />
          {cfg.text}
          {(status === 'generating' || status === 'slow') && elapsed > 0 && (
            <span style={{ fontWeight: 400, opacity: 0.7 }}>
              {` ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`}
            </span>
          )}
        </div>
        {(data.creditsUsed ?? 0) > 0 && (
          <span style={{
            fontSize: 'var(--fs-xs)', color: 'var(--t1)',
            background: 'rgba(200,241,53,0.08)', border: '1px solid rgba(200,241,53,0.3)',
            borderRadius: 4, padding: '2px 6px',
          }}>💎 {data.creditsUsed}cr</span>
        )}
      </div>

      {/* 생성 중 스테이지 메시지 + 인디케이터 바 */}
      {isLoading && (() => {
        const msg = status === 'loading' ? '요청 전송 중…'
          : elapsed < 8   ? '큐 대기 중…'
          : elapsed < 30  ? '처리 중…'
          : elapsed < 90  ? '렌더링 중…'
          : elapsed < 150 ? '마무리 중…'
          : '거의 다 됐어요…'
        return (
          <>
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', marginTop: 5 }}>{msg}</div>
            <div style={{
              marginTop: 4, height: 3, borderRadius: 999,
              background: 'var(--sep2)', overflow: 'hidden', position: 'relative',
            }}>
              <div style={{
                position: 'absolute', top: 0, left: 0,
                height: '100%', width: '38%', borderRadius: 999,
                background: 'linear-gradient(90deg, transparent, #29D9D9, rgba(41,217,217,0.3))',
                boxShadow: '0 0 8px rgba(41,217,217,0.6)',
                animation: 'hf-slide 1.6s cubic-bezier(0.4,0,0.6,1) infinite',
              }} />
            </div>
          </>
        )
      })()}

      {/* slow 경고 */}
      {status === 'slow' && (
        <div style={{
          marginTop: 5, fontSize: 'var(--fs-xs)', color: '#F59E0B',
          padding: '6px 8px', background: 'rgba(245,158,11,0.08)',
          border: '1px solid rgba(245,158,11,0.25)', borderRadius: 6, lineHeight: 1.5,
        }}>
          생성 시간이 너무 오래 걸립니다. Higgsfield 웹사이트에서 상태를 확인해보세요.
        </div>
      )}

      {/* 생성 중일 때 jobId + 취소 버튼 */}
      {(status === 'generating' || status === 'slow') && (
        <div style={{ marginTop: 5, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          {data.jobId && (
            <div style={{
              flex: 1, fontSize: 9, color: 'var(--t5)',
              fontFamily: 'monospace', wordBreak: 'break-all', lineHeight: 1.4,
            }}>
              job: {data.jobId}
            </div>
          )}
          <button
            onClick={() => updateNodeData(id, { status: resultUrl ? 'done' : 'idle', error: undefined })}
            style={{
              flexShrink: 0, fontSize: 'var(--fs-xs)', fontWeight: 700,
              color: 'rgba(227,64,84,0.7)', background: 'rgba(227,64,84,0.08)',
              border: '1px solid rgba(227,64,84,0.25)', borderRadius: 4,
              padding: '2px 7px', cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            취소
          </button>
        </div>
      )}

      {/* 프롬프트의 @이름 중 Higgsfield 엘리먼트 목록에 없는 것 — 생성은 진행됐지만 그 참조는 첨부되지 않음 */}
      {data.elementWarning && (
        <div style={{
          marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--warn-text)', lineHeight: 1.6,
          padding: '6px 8px', background: 'rgba(245,158,11,0.08)',
          border: '1px solid rgba(245,158,11,0.25)', borderRadius: 6,
          display: 'flex', alignItems: 'flex-start', gap: 6,
        }}>
          <span style={{ flex: 1 }}>
            ⚠ 엘리먼트 {data.elementWarning} 를 찾지 못해 이번 생성에 첨부하지 못했습니다. 이름이 맞는지, Higgsfield에 등록돼 있는지 확인해주세요.
          </span>
          <button className="nopan nodrag"
            onClick={() => updateNodeData(id, { elementWarning: undefined })}
            title="경고 닫기"
            style={{ flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--warn-text)', fontSize: 'var(--fs-xs)', padding: 0, lineHeight: 1.6, fontFamily: 'inherit' }}
          >✕</button>
        </div>
      )}

      {/* 오류 */}
      {status === 'error' && data.error && (
        <div style={{
          marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--error-text)',
          padding: '7px 8px', background: 'rgba(227,64,84,0.08)',
          border: '1px solid rgba(227,64,84,0.3)', borderRadius: 6, lineHeight: 1.6,
        }}>
          <div style={{ marginBottom: 6 }}>⚠ {friendlyError(data.error)}</div>
          {fixable && (
            <>
              <button
                className="nopan nodrag"
                onClick={() => setFixPrompt(promptText)}
                style={{
                  width: '100%', padding: '5px 0', marginBottom: 4,
                  background: 'var(--btn-done-bg)', border: '1px solid var(--btn-done-border)',
                  borderRadius: 5, fontSize: 'var(--fs-xs)', fontWeight: 700,
                  color: 'var(--accent-text)', fontFamily: 'inherit', cursor: 'pointer',
                }}
              >✦ 프롬프트 안전하게 수정</button>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t2)', marginBottom: 6 }}>수정 후에도 막히면 참조 이미지를 바꿔보세요.</div>
            </>
          )}
          {!blockCode && ownJobIdOf(data) && (
            <button
              className="nopan nodrag"
              onClick={() => higgsfieldResumeHandlerRef.current?.(id)}
              title="이미 Higgsfield에 들어간 작업의 결과만 다시 확인합니다"
              style={{
                width: '100%', padding: '4px 0', marginBottom: 4,
                background: 'var(--btn-done-bg)', border: '1px solid var(--btn-done-border)',
                borderRadius: 5, fontSize: 'var(--fs-xs)', fontWeight: 700,
                color: 'var(--accent-text)', fontFamily: 'inherit', cursor: 'pointer',
              }}
            >⤓ 결과 다시 불러오기 (크레딧 차감 없음)</button>
          )}
          <button
            className="nopan nodrag"
            onClick={() => higgsfieldHandlerRef.current?.(id)}
            style={{
              width: '100%', padding: '4px 0',
              background: 'rgba(227,64,84,0.12)',
              border: '1px solid rgba(227,64,84,0.35)',
              borderRadius: 5, fontSize: 'var(--fs-xs)', fontWeight: 700,
              color: 'var(--error-text)', fontFamily: 'inherit', cursor: 'pointer',
            }}
          >↺ 다시 시도</button>
        </div>
      )}
      {fixPrompt !== null && (
        <SafetyFixModal
          prompt={fixPrompt} code={blockCode} isVideo={isVideo} limit={isVideo ? 2490 : null}
          projectId={projectId} onApply={applySafetyFix} onClose={() => setFixPrompt(null)}
        />
      )}

      {/* 인증 만료 안내 */}
      {isAuthError && (
        <div style={{
          marginTop: 8, fontSize: 'var(--fs-xs)', color: '#F59E0B', lineHeight: 1.5,
          padding: '5px 8px', background: 'rgba(245,158,11,0.07)',
          border: '1px solid rgba(245,158,11,0.25)', borderRadius: 6,
        }}>
          🔑 세션 만료 — 왼쪽 재연결 버튼을 눌러주세요
        </div>
      )}
    </>
  )
}
