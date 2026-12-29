import { useEffect, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { apiFetch } from '../../lib/config'
import { translatePrompt } from '../../lib/translatePrompt'
import { FEEDBACK_SYSTEM, appendTurn, buildFeedbackMessage, earlierRequests, feedbackBase } from '../../lib/feedbackChat'
import AutoTextarea from './AutoTextarea'
import { chipBtn, claudeBubble, claudeText, errorBox, quietChip, sendBtn, smallBtn, userBubble } from './styles'

// ── 피드백으로 고치기 (Claude 노드 안 대화) ──────────────────────────────
// 피드백(+ 참고 이미지 최대 3장)을 보내면 Claude 가 고친 프롬프트를 제안하고,
// '적용'을 눌러야 노드의 프롬프트가 바뀐다.

const MAX_IMAGES = 3

const readImage = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => {
    const [meta, data] = reader.result.split(',')
    resolve({ data, mediaType: meta.split(':')[1].split(';')[0], previewUrl: reader.result })
  }
  reader.onerror = reject
  reader.readAsDataURL(file)
})

function UserBubble({ message }) {
  return (
    <div style={userBubble}>
      {message.retry ? <span style={{ color: 'var(--t3)' }}>다시 제안해 줘</span> : message.text}
      {message.images > 0 && !message.retry && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>📎 참고 이미지 {message.images}장</div>
      )}
    </div>
  )
}

function Suggestion({ message, applied, isLast, busy, charLimit, projectId, onApply, onRetry, onTranslated }) {
  const [showKo, setShowKo] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [error, setError] = useState('')
  const over = charLimit && message.text.length > charLimit

  const toggleKo = async () => {
    if (showKo || message.ko) { setShowKo(v => !v); return }
    setTranslating(true)
    setError('')
    try {
      onTranslated(await translatePrompt(message.text, projectId))
      setShowKo(true)
    } catch (err) {
      setError(err.message || '번역하지 못했습니다')
    } finally {
      setTranslating(false)
    }
  }

  return (
    <div style={{ ...claudeBubble, maxWidth: '100%' }}>
      <div className="nowheel" style={{ ...claudeText, maxHeight: 180, overflowY: 'auto' }}>
        {showKo && message.ko ? message.ko : message.text}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
        {applied
          ? <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: '#4ade80' }}>✓ 적용됨</span>
          : <button className="nopan nodrag" style={chipBtn} disabled={busy} onClick={onApply}>적용</button>}
        {isLast && !busy && (
          <button className="nopan nodrag" style={quietChip} onClick={onRetry}>다시 제안</button>
        )}
        <button className="nopan nodrag" style={quietChip} disabled={translating} onClick={toggleKo}>
          {translating ? '번역 중…' : showKo ? '영어로 보기' : '한국어로 보기'}
        </button>
        {charLimit && (
          <span style={{ marginLeft: 'auto', fontSize: 'var(--fs-xs)', fontWeight: 700, color: over ? '#E34054' : 'var(--t4)' }}>
            {message.text.length.toLocaleString()}{over && ' ⚠'}
          </span>
        )}
      </div>
      {error && <div style={errorBox}>⚠ {error}</div>}
    </div>
  )
}

export default function FeedbackChat({ nodeId, data, charLimit, projectId, disabled, onApply }) {
  const { updateNodeData } = useReactFlow()
  const prompt = data.prompt ?? ''
  const chat = data.feedbackChat ?? []
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [images, setImages] = useState([])     // [{ data, mediaType, previewUrl }]
  const [pending, setPending] = useState(null) // 답을 기다리는 내 말
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const logRef = useRef(null)
  const lastImages = useRef([])                // '다시 제안' 때 다시 보낼 이미지 (저장하지는 않는다)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  // 새 말이 붙으면 맨 아래로
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.length, pending, open])

  const busy = !!pending
  const canSend = !busy && !disabled && (!!text.trim() || images.length > 0)

  const addImages = async files => {
    const picked = [...files].filter(f => f.type.startsWith('image/'))
    const added = await Promise.all(picked.map(readImage)).catch(() => null)
    if (!added) { setError('이미지를 읽지 못했습니다'); return }
    setImages(prev => [...prev, ...added].slice(0, MAX_IMAGES))
  }

  // 답이 오면 내 말과 함께 대화에 남긴다. 실패하면 대화는 그대로다
  const request = async ({ user, base, feedback, sentImages, earlier, previous }) => {
    setPending(user)
    setError('')
    try {
      const res = await apiFetch('/api/claude/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt: FEEDBACK_SYSTEM,
          userMessage: buildFeedbackMessage({ base, text: feedback, earlier, previous, charLimit }),
          maxTokens: charLimit ? charLimit + 300 : 2000,
          projectId: projectId ?? undefined,
          images: sentImages.length ? sentImages.map(({ data: d, mediaType }) => ({ data: d, mediaType })) : undefined,
        }),
      })
      const body = await res.json().catch(() => ({}))
      const answer = body.text?.trim()
      if (!res.ok || !answer) throw new Error(body.error || '제안을 받지 못했습니다. 다시 시도해주세요.')
      // 기다리는 동안 다른 프로젝트로 넘어갔으면 버린다 — 프로젝트마다 노드 id 가 같아 엉뚱한 곳에 들어간다
      if (!alive.current) return false
      updateNodeData(nodeId, node => ({
        feedbackChat: appendTurn(node.data.feedbackChat ?? [], user, answer),
        feedbackLast: { prompt, base, text: feedback, images: sentImages.length },
      }))
      window.dispatchEvent(new CustomEvent('claude-generate-done'))
      return true
    } catch (err) {
      if (alive.current) setError(err.message || '오류가 발생했습니다')
      return false
    } finally {
      if (alive.current) setPending(null)
    }
  }

  const send = async () => {
    if (!canSend) return
    const feedback = text.trim()
    const sentImages = images
    setText('')
    setImages([])
    const ok = await request({
      user: { role: 'user', text: feedback, ...(sentImages.length ? { images: sentImages.length } : {}) },
      base: feedbackBase(chat, data.feedbackLast, prompt),
      feedback, sentImages,
      earlier: earlierRequests(chat, data.feedbackLast, prompt),
    })
    if (ok) lastImages.current = sentImages
    else if (alive.current) {
      // 실패한 피드백은 입력칸에 돌려놓는다 (그사이 새로 쓴 글이 있으면 그대로 둔다)
      setText(now => now || feedback)
      setImages(now => (now.length ? now : sentImages))
    }
  }

  // 같은 피드백을 같은 프롬프트에 다시 적용해 다른 버전을 받는다
  const retry = () => {
    const last = data.feedbackLast
    if (!last || busy || disabled) return
    if (last.images > 0 && lastImages.current.length !== last.images) {
      setError('참고 이미지는 저장되지 않아요. 이미지를 다시 첨부해서 보내 주세요.')
      return
    }
    request({
      user: { role: 'user', text: '', retry: true },
      base: last.base, feedback: last.text, sentImages: lastImages.current.slice(0, last.images),
      previous: chat.findLast(m => m.role === 'claude')?.text,
    })
  }

  const saveTranslation = (message, ko) => {
    if (!alive.current) return
    updateNodeData(nodeId, node => ({
      feedbackChat: (node.data.feedbackChat ?? []).map(m => (m.role === 'claude' && m.text === message.text ? { ...m, ko } : m)),
    }))
  }

  const clear = () => updateNodeData(nodeId, { feedbackChat: undefined, feedbackLast: undefined })

  if (!open) {
    const count = chat.filter(m => m.role === 'claude').length
    return (
      <button className="nopan nodrag" onClick={() => setOpen(true)}
        style={{
          ...smallBtn, marginTop: 8, width: '100%', textAlign: 'left', padding: '5px 8px',
          background: 'var(--node-section)', border: '1px solid var(--sep)', borderRadius: 4,
        }}>
        ▸ 피드백으로 고치기{busy ? ' · 제안 쓰는 중…' : count > 0 ? ` · 제안 ${count}개` : ''}
      </button>
    )
  }

  const lastClaudeIdx = chat.findLastIndex(m => m.role === 'claude')
  const stopDrag = (e, over) => { e.preventDefault(); e.stopPropagation(); setDragOver(over) }

  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--sep)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)' }}>피드백으로 고치기</span>
        <div style={{ display: 'flex', gap: 2 }}>
          {chat.length > 0 && !busy && (
            <button className="nopan nodrag" style={smallBtn} onClick={clear}>대화 지우기</button>
          )}
          <button className="nopan nodrag" style={smallBtn} onClick={() => setOpen(false)}>접기 ▴</button>
        </div>
      </div>

      <div ref={logRef} className="nopan nodrag nowheel"
        style={{ maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {chat.length === 0 && !busy && (
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', lineHeight: 1.5, padding: '2px 0' }}>
            고치고 싶은 점을 보내면 Claude가 고친 프롬프트를 제안해요. 적용을 눌러야 위 프롬프트가 바뀌어요.
          </div>
        )}
        {chat.map((m, i) => m.role === 'user'
          ? <UserBubble key={i} message={m} />
          : (
            <Suggestion key={i} message={m} applied={m.text === prompt} isLast={i === lastClaudeIdx}
              busy={busy || disabled} charLimit={charLimit} projectId={projectId}
              onApply={() => onApply(m.text)} onRetry={retry} onTranslated={ko => saveTranslation(m, ko)} />
          ))}
        {pending && (
          <>
            <UserBubble message={pending} />
            <div style={{ ...claudeBubble, color: '#29D9D9', padding: '8px 10px' }}>
              <span className="typing-dots" aria-label="제안 쓰는 중"><span /><span /><span /></span>
            </div>
          </>
        )}
      </div>

      {error && <div style={errorBox}>⚠ {error}</div>}

      <div
        className="nopan nodrag"
        onDragOver={e => stopDrag(e, true)}
        onDragEnter={e => stopDrag(e, true)}
        onDragLeave={e => stopDrag(e, false)}
        onDrop={e => { stopDrag(e, false); addImages(e.dataTransfer.files) }}
        style={{ marginTop: 8, borderRadius: 8, outline: dragOver ? '1.5px dashed rgba(41,217,217,0.8)' : 'none' }}
      >
        <AutoTextarea
          autoFocus
          value={text}
          onChange={setText}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); send() }
          }}
          placeholder={chat.length ? '이어서 고칠 점 (예: 조금 더 가까이)' : '고칠 점 (예: 조명을 따뜻하게)'}
          maxHeight={96}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
          {images.map((img, i) => (
            <div key={i} style={{ position: 'relative', flexShrink: 0 }}>
              <img src={img.previewUrl} alt="" style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 5, border: '1px solid rgba(41,217,217,0.35)', display: 'block' }} />
              <button className="nopan nodrag" onClick={() => setImages(prev => prev.filter((_, j) => j !== i))} title="이미지 빼기"
                style={{ position: 'absolute', top: -5, right: -5, width: 16, height: 16, borderRadius: '50%', background: '#E34054', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-xs)', lineHeight: 1, color: '#fff', padding: 0 }}>
                ✕
              </button>
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <label className="nopan nodrag" title="참고 이미지 첨부 (끌어다 놓아도 됩니다, 최대 3장)" style={{ ...quietChip, padding: '3px 7px' }}>
              📎 이미지
              <input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" style={{ display: 'none' }}
                onChange={e => { addImages(e.target.files); e.target.value = '' }} />
            </label>
          )}
          <span style={{ marginLeft: 'auto', fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>⌘↵</span>
          <button className="nopan nodrag" onClick={send} disabled={!canSend} style={sendBtn(canSend)}>보내기</button>
        </div>
      </div>
    </div>
  )
}
