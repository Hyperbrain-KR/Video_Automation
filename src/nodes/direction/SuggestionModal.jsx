import { useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../../lib/config'

// ── 제안 모달 ─────────────────────────────────────────────────────────────
export default function SuggestionModal({ isVideo, onClose, onApply, projectId, styleAnchor, directionImage }) {
  const [narration, setNarration] = useState('')
  const [intent, setIntent] = useState('')
  const [suggesting, setSuggesting] = useState('')  // '' | 'loading' | error msg

  const suggest = async () => {
    if (!narration.trim()) return
    setSuggesting('loading')
    try {
      const anchor = styleAnchor?.trim()
      const hasImage = !!directionImage
      const systemPrompt = isVideo
        ? `You are a creative director writing Korean video scene directions.
${anchor ? 'The project has a fixed visual style defined by a style anchor. Your direction MUST reflect and be consistent with that anchor\'s aesthetic, mood, and cinematography language.' : ''}
${hasImage ? 'A reference image of the character is provided. Use it to inform the character\'s appearance and feel in the direction.' : ''}
Given the narration and optional intent, suggest a concise Korean video direction (camera movement, character action, timing, atmosphere).
Output ONLY the Korean direction — no labels, no explanations.`
        : `You are a creative director writing Korean image scene directions.
${anchor ? 'The project has a fixed visual style defined by a style anchor. Your direction MUST reflect and be consistent with that anchor\'s aesthetic, mood, and visual language.' : ''}
${hasImage ? 'A reference image of the character is provided. Use it to inform the character\'s appearance and feel in the direction.' : ''}
Given the narration and optional intent, suggest a concise Korean image direction (character action, composition, mood).
Output ONLY the Korean direction — no labels, no explanations.`

      const userMessage = [
        anchor ? `[스타일 앵커]\n${anchor}` : '',
        hasImage ? '[캐릭터 레퍼런스 이미지가 첨부되어 있습니다. 이 캐릭터의 외형과 분위기를 연출에 반영해 주세요.]' : '',
        `[나레이션]\n${narration.trim()}`,
        intent.trim() ? `[의도]\n${intent.trim()}` : '',
      ].filter(Boolean).join('\n\n')

      const images = directionImage ? [directionImage] : undefined

      const res = await apiFetch('/api/claude/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt, userMessage, maxTokens: 600, projectId: projectId ?? undefined, images }),
      })
      if (!res.ok) throw new Error('서버 오류')
      const { text } = await res.json()
      onApply(text.trim())
      onClose()
    } catch (err) {
      setSuggesting(err.message || '오류가 발생했습니다')
    }
  }

  const isLoading = suggesting === 'loading'
  const isError   = suggesting && suggesting !== 'loading'

  return createPortal(
    <div
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div style={{
        width: 420, borderRadius: 14,
        background: 'var(--node-bg)',
        backdropFilter: 'blur(28px) saturate(180%)',
        WebkitBackdropFilter: 'blur(28px) saturate(180%)',
        border: '1px solid rgba(41,217,217,0.28)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(41,217,217,0.1)',
        padding: 22,
        fontFamily: 'inherit',
      }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--t1)' }}>
              ✦ 연출 제안 받기
            </div>
            <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 2 }}>
              {isVideo ? '비디오 연출' : '이미지 연출'} · Claude가 제안
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 16, color: 'var(--t4)', lineHeight: 1, padding: 4,
          }}>✕</button>
        </div>

        {/* 나레이션 */}
        <label style={{ display: 'block', marginBottom: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--t3)',
            letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 6 }}>
            나레이션 / 대사
            <span style={{ color: '#E34054', marginLeft: 3 }}>*</span>
          </div>
          <textarea
            autoFocus
            placeholder={'이 장면에서 주인공이 카페 창가에 앉아 창밖을 바라보며\n커피를 한 모금 마신다...'}
            value={narration}
            onChange={e => setNarration(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) suggest() }}
            style={{
              width: '100%', minHeight: 90,
              background: 'var(--node-input)',
              border: '1.5px solid rgba(41,217,217,0.35)',
              borderRadius: 8, padding: '9px 11px',
              fontSize: 12, fontFamily: 'inherit', resize: 'vertical',
              outline: 'none', color: 'var(--t1)', lineHeight: 1.6,
              boxSizing: 'border-box',
            }}
          />
        </label>

        {/* 의도 (선택) */}
        <label style={{ display: 'block', marginBottom: 20 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--t3)',
            letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 6,
            display: 'flex', alignItems: 'center', gap: 6 }}>
            의도
            <span style={{
              fontSize: 10, fontWeight: 600, color: 'var(--t3)',
              background: 'var(--node-section)', border: '1px solid var(--sep)',
              borderRadius: 3, padding: '1px 5px',
            }}>선택</span>
          </div>
          <textarea
            placeholder={'따뜻하고 감성적인 분위기\n카메라가 천천히 줌인\n인물 중심으로...'}
            value={intent}
            onChange={e => setIntent(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) suggest() }}
            style={{
              width: '100%', minHeight: 64,
              background: 'var(--node-input)',
              border: '1px solid var(--sep2)',
              borderRadius: 8, padding: '9px 11px',
              fontSize: 12, fontFamily: 'inherit', resize: 'vertical',
              outline: 'none', color: 'var(--t1)', lineHeight: 1.6,
              boxSizing: 'border-box',
            }}
          />
        </label>

        {/* 오류 메시지 */}
        {isError && (
          <div style={{ fontSize: 10, color: '#E34054', marginBottom: 10,
            padding: '6px 9px', background: 'rgba(227,64,84,0.08)',
            border: '1px solid rgba(227,64,84,0.2)', borderRadius: 6 }}>
            ⚠ {suggesting}
          </div>
        )}

        <div style={{ fontSize: 10, color: 'var(--t4)', textAlign: 'right', marginBottom: 12 }}>
          ⌘↵ 로 제안 받기
        </div>

        {/* 버튼 */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onClose} style={{
            flex: 1, padding: '9px 0',
            background: 'var(--node-section)', border: '1px solid var(--sep2)',
            borderRadius: 8, fontSize: 12, fontWeight: 700,
            color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit',
          }}>
            취소
          </button>
          <button
            onClick={suggest}
            disabled={isLoading || !narration.trim()}
            style={{
              flex: 2, padding: '9px 0',
              background: isLoading
                ? 'var(--node-section)'
                : 'linear-gradient(135deg, #1a3090 0%, #29D9D9 100%)',
              border: isLoading ? '1px solid var(--sep2)' : '1px solid rgba(41,217,217,0.4)',
              borderRadius: 8, fontSize: 12, fontWeight: 700,
              color: isLoading ? 'var(--t5)' : '#F4F4F4',
              cursor: isLoading || !narration.trim() ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit',
              opacity: !narration.trim() ? 0.5 : 1,
              boxShadow: isLoading ? 'none' : '0 2px 12px rgba(41,217,217,0.3)',
              transition: 'all 0.15s',
            }}
          >
            {isLoading ? '⚙ 제안 생성 중…' : '✦ 제안 받기'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
