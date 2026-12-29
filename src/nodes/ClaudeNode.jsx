// Claude 노드 — 연출 입력 + 앵커로 생성용 영어 프롬프트를 만들고, 같은 노드에서 검토·수정한다.
// (2026-12-29 리뷰 노드를 합침: 직접 수정, 한국어 번역 보기, 피드백으로 고치기, 안전 수정 표시)
import { useContext, useState } from 'react'
import { Handle, Position, useReactFlow } from '@xyflow/react'
import { generateHandlerRef } from '../lib/generateHandlerRef'
import { friendlyError } from '../lib/friendlyError'
import { ProjectContext } from '../lib/ProjectContext'
import { apiFetch } from '../lib/config'
import { translatePrompt } from '../lib/translatePrompt'
import { SafetyChanges } from '../components/SafetyFixModal'

const NODE_W = 380

const C = {
  orange: '#D4622A',
  cyan: '#29D9D9',
  red: '#E34054',
  light: 'var(--t1)',
  muted: 'var(--t3)',
}

const nodeBase = {
  background: 'var(--node-bg)',
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
  border: '1px solid rgba(212,98,42,0.35)',
  borderRadius: 12,
  padding: 14,
  width: NODE_W,
  fontFamily: 'inherit',
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.08)',
    '0 8px 32px rgba(0,0,0,0.45)',
    '0 0 0 1px rgba(212,98,42,0.12)',
  ].join(', '),
}

const statusConfigs = {
  idle:    { dot: 'rgba(244,244,244,0.25)', text: '대기 중', dotGlow: 'none' },
  loading: { dot: '#29D9D9', text: '생성 중...', dotGlow: '0 0 8px rgba(41,217,217,0.8)' },
  done:    { dot: '#29D9D9', text: '완료', dotGlow: '0 0 8px rgba(41,217,217,0.8)' },
  error:   { dot: '#E34054', text: '오류', dotGlow: '0 0 8px rgba(227,64,84,0.8)' },
}

const VIDEO_PROMPT_TYPES = ['claudeVideo', 'claudeSeedance']
const VIDEO_CHAR_LIMIT = 2500

const tinyBtn = (active = false) => ({
  fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
  color: active ? C.cyan : 'var(--t3)',
  background: active ? 'rgba(41,217,217,0.1)' : 'var(--node-section)',
  border: `1px solid ${active ? 'rgba(41,217,217,0.3)' : 'var(--sep)'}`,
  borderRadius: 4, padding: '2px 7px', transition: 'all 0.15s',
})

const promptBox = {
  background: 'var(--node-prompt)',
  border: '1px solid var(--sep)',
  borderRadius: 8,
  padding: '9px 11px',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  lineHeight: 1.6,
  color: 'var(--t2)',
  fontSize: 'var(--fs-md)',
  maxHeight: 180,
  overflowY: 'auto',
}

const textareaStyle = {
  width: '100%', minHeight: 72, maxHeight: 200,
  background: 'var(--node-input)',
  border: '1.5px solid rgba(41,217,217,0.5)',
  borderRadius: 8, padding: '9px 11px',
  fontSize: 'var(--fs-md)', fontFamily: 'inherit', resize: 'vertical',
  outline: 'none', color: C.light, lineHeight: 1.6, boxSizing: 'border-box',
}

const secondaryBtn = {
  flex: 1, padding: '7px 0', borderRadius: 7, cursor: 'pointer', fontSize: 'var(--fs-md)', fontFamily: 'inherit',
  background: 'var(--node-section)', color: C.muted, border: '1px solid var(--sep2)',
}

const primaryBtn = enabled => ({
  flex: 2, padding: '7px 0', borderRadius: 7, fontSize: 'var(--fs-md)', fontWeight: 700, fontFamily: 'inherit',
  background: 'linear-gradient(135deg, #1F41B0 0%, #29D9D9 100%)', color: '#F4F4F4', border: 'none',
  boxShadow: enabled ? '0 2px 12px rgba(41,217,217,0.35)' : 'none',
  opacity: enabled ? 1 : 0.55, cursor: enabled ? 'pointer' : 'not-allowed',
})

function CharCount({ text, charLimit }) {
  if (!charLimit) return null
  const len = text.length
  const over = len > charLimit
  return (
    <div style={{
      textAlign: 'right', fontSize: 'var(--fs-xs)', fontWeight: 700, marginTop: 4,
      color: over ? C.red : len > charLimit * 0.9 ? '#f59e0b' : 'var(--t4)',
      transition: 'color 0.2s',
    }}>
      {len.toLocaleString()} / {charLimit.toLocaleString()}
      {over && ' ⚠'}
    </div>
  )
}

// 안전 수정이 적용된 상태에서만 보인다 — 그 뒤 프롬프트를 고치거나 새로 만들면 사라진다
function SafetyFixBadge({ fix, onRevert }) {
  const [open, setOpen] = useState(false)
  const small = { fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', borderRadius: 4, padding: '2px 7px' }
  return (
    <div className="nopan nodrag" style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button onClick={() => setOpen(v => !v)} style={{ ...small, flex: 1, textAlign: 'left', color: 'var(--diff-add-text)', background: 'var(--diff-add-bg)', border: '1px solid var(--sep2)' }}>
          {open ? '▾' : '▸'} 안전 수정됨 · {fix.count}곳
        </button>
        <button onClick={onRevert} style={{ ...small, color: 'var(--t1)', background: 'var(--node-section)', border: '1px solid var(--sep2)' }}>수정 전으로</button>
      </div>
      {open && <div className="nowheel" style={{ marginTop: 8, maxHeight: 260, overflowY: 'auto' }}><SafetyChanges segments={fix.segments} /></div>}
    </div>
  )
}

// 피드백(+ 참고 이미지 최대 3장)으로 지금 프롬프트를 고친다
function FeedbackPanel({ prompt, charLimit, projectId, disabled, onDone }) {
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [images, setImages] = useState([])  // [{ data, mediaType, previewUrl }]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)

  const addImage = file => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = e => {
      const dataUrl = e.target.result
      const [meta, data] = dataUrl.split(',')
      const mediaType = meta.split(':')[1].split(';')[0]
      setImages(prev => (prev.length >= 3 ? prev : [...prev, { data, mediaType, previewUrl: dataUrl }]))
    }
    reader.readAsDataURL(file)
  }

  const canSend = !busy && !disabled && (!!feedback.trim() || images.length > 0)

  const send = async () => {
    if (!canSend) return
    setBusy(true)
    setError('')
    try {
      const res = await apiFetch('/api/claude/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt: 'You are refining an AI image/video generation prompt based on user feedback. Preserve the original structure and what works well — apply only the requested changes. Output the revised English prompt only, no explanations, no preamble.',
          userMessage: `Original prompt:\n${prompt}\n\nUser feedback:\n${feedback.trim() || '(see the attached reference images)'}`,
          maxTokens: charLimit ? charLimit + 300 : 2000,
          projectId: projectId ?? undefined,
          images: images.length ? images.map(({ data, mediaType }) => ({ data, mediaType })) : undefined,
        }),
      })
      if (!res.ok) throw new Error('피드백 반영에 실패했습니다')
      const { text } = await res.json()
      onDone(text.trim())
      setFeedback('')
      setImages([])
      setOpen(false)
    } catch (err) {
      setError(err.message || '오류가 발생했습니다')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button className="nopan nodrag" onClick={() => setOpen(true)} disabled={disabled}
        style={{ ...tinyBtn(), marginTop: 8, width: '100%', textAlign: 'left', padding: '5px 8px', opacity: disabled ? 0.5 : 1 }}>
        ▸ 피드백으로 고치기
      </button>
    )
  }

  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--sep)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)' }}>피드백으로 고치기</span>
        <button className="nopan nodrag" onClick={() => setOpen(false)}
          style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
          접기 ▴
        </button>
      </div>
      <div
        className="nopan nodrag"
        onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDragOver(true) }}
        onDragEnter={e => { e.preventDefault(); e.stopPropagation(); setDragOver(true) }}
        onDragLeave={e => { e.preventDefault(); e.stopPropagation(); setDragOver(false) }}
        onDrop={e => {
          e.preventDefault(); e.stopPropagation(); setDragOver(false)
          ;[...e.dataTransfer.files].filter(f => f.type.startsWith('image/')).slice(0, 3 - images.length).forEach(addImage)
        }}
        style={{
          borderRadius: 8,
          outline: dragOver ? '1.5px dashed rgba(41,217,217,0.8)' : 'none',
          background: dragOver ? 'rgba(41,217,217,0.06)' : 'transparent',
        }}
      >
        <textarea
          autoFocus
          className="nopan nodrag nowheel"
          placeholder={'예) 카메라를 더 가까이\n조명을 따뜻하게\n배경을 실내로 바꿔줘'}
          value={feedback}
          onChange={e => setFeedback(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}
          style={{ ...textareaStyle, minHeight: 64, border: '1.5px solid rgba(41,217,217,0.45)' }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          {images.map((img, i) => (
            <div key={i} style={{ position: 'relative', flexShrink: 0 }}>
              <img src={img.previewUrl} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 5, border: '1px solid rgba(41,217,217,0.35)', display: 'block' }} />
              <button className="nopan nodrag" onClick={() => setImages(prev => prev.filter((_, j) => j !== i))} title="이미지 빼기"
                style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: '50%', background: C.red, border: 'none', cursor: 'pointer', fontSize: 'var(--fs-xs)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                ✕
              </button>
            </div>
          ))}
          {images.length < 3 && (
            <label className="nopan nodrag" title="참고 이미지 첨부 (끌어다 놓아도 됩니다)" style={{
              width: 44, height: 44, borderRadius: 5, cursor: 'pointer',
              border: '1px dashed rgba(41,217,217,0.4)', background: 'rgba(41,217,217,0.04)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: 'rgba(41,217,217,0.7)',
            }}>
              📎
              <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" style={{ display: 'none' }}
                onChange={e => { addImage(e.target.files[0]); e.target.value = '' }} />
            </label>
          )}
          <span style={{ marginLeft: 'auto', fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>⌘↵ 반영</span>
        </div>
      </div>
      {error && <div style={{ marginTop: 6, fontSize: 'var(--fs-xs)', color: C.red }}>⚠ {error}</div>}
      <div style={{ display: 'flex', gap: 7, marginTop: 8 }}>
        <button className="nopan nodrag" onClick={send} disabled={!canSend} style={primaryBtn(canSend)}>
          {busy ? <span className="typing-dots"><span /><span /><span /></span> : '피드백 반영'}
        </button>
      </div>
    </div>
  )
}

export default function ClaudeNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const projectId = useContext(ProjectContext)
  const status = data.status ?? 'idle'
  const cfg = statusConfigs[status] ?? statusConfigs.idle
  const isVideoNode = VIDEO_PROMPT_TYPES.includes(data.promptType)
  const isKling = data.promptType !== 'claudeSeedance'
  const isLoading = status === 'loading'
  const prompt = data.prompt ?? ''
  const hasPrompt = !!prompt.trim()
  const charLimit = isVideoNode ? VIDEO_CHAR_LIMIT : null

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [showKo, setShowKo] = useState(false)
  const [koText, setKoText] = useState(null)
  const [translating, setTranslating] = useState(false)
  const [copied, setCopied] = useState(false)

  // 프롬프트가 바뀌면(새로 생성·피드백 반영·안전 수정·프로젝트 전환) 번역·수정 상태를 처음으로
  const [syncedPrompt, setSyncedPrompt] = useState(prompt)
  if (syncedPrompt !== prompt) {
    setSyncedPrompt(prompt)
    setShowKo(false)
    setKoText(null)
    setEditing(false)
  }

  const setPrompt = text => updateNodeData(id, { prompt: text, status: 'done', generatedAt: Date.now() })

  const copy = () => {
    navigator.clipboard.writeText(prompt).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  const toggleTranslation = async () => {
    if (showKo) { setShowKo(false); return }
    if (koText) { setShowKo(true); return }
    setTranslating(true)
    try {
      setKoText(await translatePrompt(prompt, projectId))
    } catch {
      setKoText('번역 오류')
    } finally {
      setShowKo(true)
      setTranslating(false)
    }
  }

  const selectedGlow = selected && !isLoading ? {
    borderColor: '#29D9D9',
    boxShadow: [
      'inset 0 1px 0 rgba(255,255,255,0.16)',
      '0 0 0 1.5px #29D9D9',
      '0 0 16px rgba(41,217,217,0.75)',
      '0 0 40px rgba(41,217,217,0.4)',
      '0 8px 32px rgba(0,0,0,0.55)',
    ].join(', '),
  } : isLoading ? {
    borderColor: 'rgba(255,144,64,0.7)',
    boxShadow: [
      '0 0 0 1px rgba(255,144,64,0.25)',
      '0 0 20px rgba(255,144,64,0.15)',
      '0 8px 32px rgba(0,0,0,0.45)',
    ].join(', '),
  } : {}

  const genBtnStyle = {
    width: '100%', padding: '8px 0', borderRadius: 7,
    fontWeight: 700, fontSize: 'var(--fs-md)', letterSpacing: '0.05em', fontFamily: 'inherit',
    cursor: isLoading ? 'not-allowed' : 'pointer', transition: 'all 0.15s',
    background: isLoading ? 'var(--node-bg)' : hasPrompt ? 'var(--btn-done-bg)' : 'linear-gradient(135deg, #b84e1a 0%, #D4622A 100%)',
    color: isLoading ? 'var(--t3)' : hasPrompt ? 'var(--btn-done-text)' : '#F4F4F4',
    border: isLoading ? '1px solid rgba(212,98,42,0.2)' : hasPrompt ? '1px solid var(--btn-done-border)' : '1px solid rgba(212,98,42,0.55)',
    boxShadow: isLoading || hasPrompt ? 'none' : '0 2px 12px rgba(212,98,42,0.4)',
  }

  return (
    <div style={{ ...nodeBase, ...selectedGlow, position: 'relative' }}>
      {isLoading && (
        <svg xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible', zIndex: 2 }}>
          <rect className="claude-border-runner" x="1" y="1" width={NODE_W - 2} height="99.5%" rx="11" ry="11" pathLength="1000" />
        </svg>
      )}

      {/* 타겟 핸들: 앵커(상단), 명령(하단) */}
      <Handle id="anchor" type="target" position={Position.Left}
        style={{ top: 40, background: 'rgba(212,98,42,0.5)', border: '1.5px solid #D4622A' }} />
      <Handle id="command" type="target" position={Position.Left}
        style={{ top: 80, background: 'rgba(212,98,42,0.5)', border: '1.5px solid #D4622A' }} />

      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        <span style={{
          fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.1em',
          color: C.orange, background: 'rgba(212,98,42,0.15)',
          border: '1px solid rgba(212,98,42,0.35)',
          borderRadius: 4, padding: '2px 6px', textTransform: 'uppercase',
        }}>Claude</span>
        <span style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: C.light, flex: 1 }}>{data.label}</span>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.05em',
          color: status === 'error' ? C.red : status === 'idle' ? C.muted : C.cyan,
        }}>
          <span style={{
            width: 5, height: 5, borderRadius: '50%', background: cfg.dot, boxShadow: cfg.dotGlow, display: 'inline-block',
            animation: isLoading ? 'pulse 1.2s ease-in-out infinite' : 'none',
          }} />
          {cfg.text}
        </span>
      </div>

      {!hasPrompt && (
        <div style={{ fontSize: 'var(--fs-sm)', color: C.muted, lineHeight: 1.5, marginBottom: 10 }}>
          {data.description ?? '앵커 + 입력 → 프롬프트 생성'}
        </div>
      )}

      {/* Kling / Seedance 모드 토글 */}
      {isVideoNode && (
        <div style={{ display: 'flex', gap: 14, marginBottom: 10, flexWrap: 'wrap' }}>
          {[
            { type: 'claudeVideo', label: 'Kling 3.0 · 4.5', active: isKling, color: '#22c55e', glow: 'rgba(34,197,94,0.55)', bg: 'rgba(34,197,94,0.15)', border: 'rgba(34,197,94,0.45)' },
            { type: 'claudeSeedance', label: 'Seedance 2.0 · Happy Wan', active: !isKling, color: '#e040fb', glow: 'rgba(224,64,251,0.55)', bg: 'rgba(224,64,251,0.15)', border: 'rgba(224,64,251,0.45)' },
          ].map(({ type, label, active, color, glow, bg, border }) => (
            <div key={type} className="nopan nodrag" onClick={() => updateNodeData(id, { promptType: type })}
              style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' }}>
              <div style={{
                width: 44, height: 22, borderRadius: 11, position: 'relative', flexShrink: 0,
                background: active ? bg : 'rgba(255,255,255,0.06)',
                border: `1.5px solid ${active ? border : 'rgba(255,255,255,0.1)'}`,
                boxShadow: active ? `0 0 10px ${glow}, inset 0 0 6px ${glow}` : 'none',
                transition: 'all 0.2s',
              }}>
                <div style={{
                  position: 'absolute', top: 3, width: 14, height: 14, borderRadius: '50%',
                  background: active ? color : 'rgba(255,255,255,0.25)',
                  boxShadow: active ? `0 0 8px ${glow}` : 'none',
                  left: active ? 24 : 4,
                  transition: 'left 0.2s, background 0.2s, box-shadow 0.2s',
                }} />
              </div>
              <span style={{
                fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.04em',
                color: active ? color : 'var(--t3)',
                textShadow: active ? `0 0 8px ${glow}` : 'none',
                transition: 'color 0.2s',
              }}>{label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Seedance 샷 수 설정 */}
      {isVideoNode && !isKling && (() => {
        const shotCount = data.seedanceShotCount  // number | undefined/null = Free
        const isFree = shotCount === undefined || shotCount === null
        const SHOT_OPTIONS = [null, 1, 2, 3, 4, 5]
        return (
          <div className="nopan nodrag" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.08em', color: 'var(--t3)', textTransform: 'uppercase', flexShrink: 0 }}>샷 수</span>
            <div style={{ display: 'flex', gap: 4, flex: 1 }}>
              {SHOT_OPTIONS.map(opt => {
                const active = opt === null ? isFree : shotCount === opt
                return (
                  <button key={opt ?? 'free'} className="nopan nodrag"
                    onClick={() => updateNodeData(id, { seedanceShotCount: opt ?? undefined })}
                    style={{
                      flex: 1, padding: '4px 0', fontSize: 'var(--fs-xs)', fontWeight: 700,
                      borderRadius: 4, fontFamily: 'inherit', cursor: 'pointer',
                      color: active ? '#e040fb' : 'var(--t3)',
                      background: active ? 'rgba(224,64,251,0.12)' : 'transparent',
                      border: `1px solid ${active ? 'rgba(224,64,251,0.4)' : 'var(--sep2)'}`,
                      transition: 'all 0.15s',
                    }}
                  >{opt === null ? 'Free' : opt}</button>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* 생성 버튼 */}
      <button
        className="nopan nodrag"
        style={genBtnStyle}
        disabled={isLoading}
        title={hasPrompt ? '연출 입력과 앵커로 프롬프트를 처음부터 다시 씁니다' : undefined}
        onClick={() => generateHandlerRef.current?.(id)}
        onMouseEnter={e => { if (!isLoading && !hasPrompt) e.currentTarget.style.filter = 'brightness(1.15)' }}
        onMouseLeave={e => { e.currentTarget.style.filter = 'none' }}
      >
        {isLoading ? '⚙ 생성 중...' : hasPrompt ? '↺ 처음부터 다시 생성' : '✦ 프롬프트 생성'}
      </button>

      {/* 오류 메시지 */}
      {status === 'error' && data.error && (
        <div style={{
          marginTop: 8, fontSize: 'var(--fs-xs)', color: C.red,
          padding: '5px 8px', background: 'rgba(227,64,84,0.08)',
          border: '1px solid rgba(227,64,84,0.18)', borderRadius: 6, lineHeight: 1.5,
        }}>
          ⚠ {friendlyError(data.error)}
        </div>
      )}

      {/* 프롬프트 검토·수정 */}
      {hasPrompt && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.07em', color: 'var(--t3)', textTransform: 'uppercase', flex: 1 }}>
              프롬프트
            </span>
            {!editing && (
              <>
                <button className="nopan nodrag" style={tinyBtn()} disabled={isLoading}
                  onClick={() => { setDraft(prompt); setEditing(true) }}>수정</button>
                <button className="nopan nodrag" style={tinyBtn(showKo)} onClick={toggleTranslation}
                  title={showKo ? '영어 원문 보기' : '한국어 번역 보기'}>
                  {translating ? '번역 중…' : showKo ? 'KO' : 'EN'}
                </button>
              </>
            )}
            <button className="nopan nodrag" onClick={copy} title="영어 원문 복사"
              style={{ ...tinyBtn(), ...(copied ? { color: '#22c55e', background: 'rgba(34,197,94,0.1)', borderColor: 'rgba(34,197,94,0.3)' } : {}) }}>
              {copied ? '✓ 복사됨' : '복사'}
            </button>
          </div>

          {editing ? (
            <>
              <textarea className="nopan nodrag nowheel" autoFocus style={textareaStyle} value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPrompt(draft) } }} />
              <CharCount text={draft} charLimit={charLimit} />
              <div style={{ display: 'flex', gap: 7, marginTop: 8 }}>
                <button className="nopan nodrag" style={secondaryBtn} onClick={() => setEditing(false)}>취소</button>
                <button className="nopan nodrag" style={primaryBtn(!!draft.trim())} disabled={!draft.trim()}
                  onClick={() => setPrompt(draft)}>저장</button>
              </div>
            </>
          ) : (
            <>
              <div className="nopan nodrag nowheel" style={{ ...promptBox, opacity: isLoading ? 0.5 : 1 }}>
                {showKo ? koText : prompt}
              </div>
              <CharCount text={prompt} charLimit={charLimit} />
            </>
          )}

          {data.safetyFix && prompt === data.safetyFix.after && (
            <SafetyFixBadge fix={data.safetyFix}
              onRevert={() => updateNodeData(id, { prompt: data.safetyFix.before, safetyFix: undefined })} />
          )}

          {!editing && (
            <FeedbackPanel
              prompt={prompt}
              charLimit={charLimit}
              projectId={projectId}
              disabled={isLoading}
              onDone={text => updateNodeData(id, { prompt: text, status: 'done', generatedAt: Date.now(), safetyFix: undefined })}
            />
          )}
        </div>
      )}

      {/* 소스 핸들 → 생성 노드 */}
      <Handle
        type="source"
        position={Position.Right}
        style={{
          top: 40,
          background: 'rgba(41,217,217,0.5)',
          border: '1.5px solid #29D9D9',
          boxShadow: '0 0 6px rgba(41,217,217,0.5)',
        }}
      />

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  )
}
