import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../../lib/config'
import { C } from './hooks'
import ClaudeIcon from '../../components/ClaudeIcon'

// ── 연출 제안 (노드 안에서 펼쳐지는 대화) ─────────────────────────────────
// 나레이션 + 요청을 보내면 Claude 가 연출을 제안하고, 이어서 "더 긴장감 있게" 처럼
// 수정 요청을 보낼 수 있다. 대화는 노드 data 에 남아서 접었다 펴도, 다시 열어도 보인다.
//   data.suggestNarration : 나레이션 / 대사
//   data.suggestChat      : [{ role: 'user' | 'claude', text, applied? }]

const MAX_SAVED = 20   // 노드에 남기는 말 수
const MAX_SENT = 10    // Claude 에게 보내는 이전 대화 수

function buildSystemPrompt(isVideo, hasAnchor, hasImage) {
  const kind = isVideo ? 'video' : 'image'
  const focus = isVideo
    ? 'camera movement, character action, timing, atmosphere'
    : 'character action, composition, mood'
  const language = isVideo ? 'cinematography language' : 'visual language'
  return `You are a creative director writing Korean ${kind} scene directions.
${hasAnchor ? `The project has a fixed visual style defined by a style anchor. Your direction MUST reflect and be consistent with that anchor's aesthetic, mood, and ${language}.` : ''}
${hasImage ? 'A reference image of the character is provided. Use it to inform the character\'s appearance and feel in the direction.' : ''}
Given the narration and optional intent, suggest a concise Korean ${kind} direction (${focus}).
If an earlier conversation is included, treat the newest request as feedback on your latest suggestion: revise it, and keep what the user did not ask to change.
Output ONLY the Korean direction — no labels, no explanations.`
}

function buildUserMessage({ anchor, hasImage, narration, history, request }) {
  const past = history.slice(-MAX_SENT).map(m =>
    m.role === 'user' ? `사용자: ${m.text || '(요청 없음)'}` : `Claude 제안: ${m.text}`,
  ).join('\n\n')
  const now = request || (history.length ? '다른 버전으로 다시 제안해 주세요.' : '(없음)')
  return [
    anchor ? `[스타일 앵커]\n${anchor}` : '',
    hasImage ? '[캐릭터 레퍼런스 이미지가 첨부되어 있습니다. 이 캐릭터의 외형과 분위기를 연출에 반영해 주세요.]' : '',
    `[나레이션]\n${narration}`,
    past ? `[지금까지의 대화]\n${past}` : '',
    `[이번 요청]\n${now}`,
  ].filter(Boolean).join('\n\n')
}

const smallBtn = {
  fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
  background: 'none', border: 'none', color: 'var(--t3)', padding: '2px 4px',
}

const chipBtn = {
  fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
  color: C.cyan, background: 'rgba(41,217,217,0.08)',
  border: '1px solid rgba(41,217,217,0.3)', borderRadius: 5, padding: '2px 7px',
}

const fieldStyle = {
  width: '100%', background: 'var(--node-input)',
  border: '1px solid var(--sep)', borderRadius: 6,
  padding: '6px 8px', fontSize: 'var(--fs-sm)', fontFamily: 'inherit', lineHeight: 1.5,
  color: 'var(--t1)', outline: 'none', resize: 'none', boxSizing: 'border-box',
}

// 글자 수에 맞춰 높이가 늘어나는 입력칸
function AutoTextarea({ value, onChange, onKeyDown, placeholder, maxHeight, autoFocus, style }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px'
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [value, maxHeight])
  return (
    <textarea
      ref={ref}
      className="nopan nodrag nowheel"
      rows={1}
      autoFocus={autoFocus}
      value={value}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      style={{ ...fieldStyle, overflowY: 'hidden', ...style }}
    />
  )
}

export default function SuggestionPanel({
  nodeId, data, updateNodeData, isVideo, onApply, onClose, projectId, styleAnchor, directionImage,
}) {
  const chat = data.suggestChat ?? []
  const [narration, setNarration] = useState(data.suggestNarration ?? '')
  const [syncedNarration, setSyncedNarration] = useState(data.suggestNarration)
  const [request, setRequest] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const logRef = useRef(null)

  // 프로젝트 전환 등으로 노드 data 가 바뀌면 입력칸도 맞춘다
  if (syncedNarration !== data.suggestNarration) {
    setSyncedNarration(data.suggestNarration)
    setNarration(data.suggestNarration ?? '')
  }

  // 새 말이 붙으면 맨 아래로
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.length, loading])

  const saveChat = next => updateNodeData(nodeId, { suggestChat: next.slice(-MAX_SAVED) })

  const changeNarration = v => {
    setNarration(v)
    setSyncedNarration(v)
    updateNodeData(nodeId, { suggestNarration: v })
  }

  const send = async (overrideRequest) => {
    const text = (overrideRequest ?? request).trim()
    if (loading || !narration.trim()) return
    const anchor = styleAnchor?.trim()
    const hasImage = !!directionImage
    const withUser = [...chat, { role: 'user', text }]
    saveChat(withUser)
    setRequest('')
    setError('')
    setLoading(true)
    try {
      const res = await apiFetch('/api/claude/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt: buildSystemPrompt(isVideo, !!anchor, hasImage),
          userMessage: buildUserMessage({ anchor, hasImage, narration: narration.trim(), history: chat, request: text }),
          maxTokens: 600,
          projectId: projectId ?? undefined,
          images: directionImage ? [directionImage] : undefined,
        }),
      })
      if (!res.ok) throw new Error('서버 오류')
      const { text: answer } = await res.json()
      saveChat([...withUser, { role: 'claude', text: answer.trim() }])
    } catch (err) {
      // 실패한 요청은 대화에서 빼고 입력칸에 돌려놓는다
      saveChat(chat)
      setRequest(text)
      setError(err.message || '오류가 발생했습니다')
    } finally {
      setLoading(false)
    }
  }

  const apply = idx => {
    onApply(chat[idx].text)
    saveChat(chat.map((m, i) => (i === idx ? { ...m, applied: true } : m)))
  }

  const onRequestKeyDown = e => {
    // ⌘↵ (윈도우는 Ctrl+↵) 로 보낸다. 그냥 Enter 는 줄바꿈
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  const lastClaudeIdx = chat.map(m => m.role).lastIndexOf('claude')
  const canSend = !loading && !!narration.trim()

  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(41,217,217,0.25)' }}>
      {/* 머리줄 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'var(--fs-xs)', fontWeight: 700, color: C.cyan, letterSpacing: '0.04em' }}>
          <ClaudeIcon size={12} /> 연출 제안
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          {chat.length > 0 && !loading && (
            <button className="nopan nodrag" style={smallBtn} onClick={() => saveChat([])}>대화 지우기</button>
          )}
          <button className="nopan nodrag" style={smallBtn} onClick={onClose} title="접기">접기 ▴</button>
        </div>
      </div>

      {/* 나레이션 */}
      <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', marginBottom: 4 }}>
        나레이션 / 대사 <span style={{ color: '#E34054' }}>*</span>
      </div>
      <AutoTextarea
        value={narration}
        onChange={changeNarration}
        placeholder="이 장면의 나레이션이나 대사"
        maxHeight={96}
        autoFocus={!narration}
      />

      {/* 대화 */}
      <div
        ref={logRef}
        className="nopan nodrag nowheel"
        style={{
          marginTop: 8, maxHeight: 240, overflowY: 'auto',
          display: 'flex', flexDirection: 'column', gap: 6,
        }}
      >
        {chat.length === 0 && !loading && (
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', lineHeight: 1.5, padding: '2px 0' }}>
            원하는 느낌을 보내면 Claude가 연출을 제안해요. 이어서 고쳐 달라고 할 수도 있어요.
          </div>
        )}
        {chat.map((m, i) => m.role === 'user' ? (
          <div key={i} style={{
            alignSelf: 'flex-end', maxWidth: '85%',
            background: 'rgba(41,217,217,0.12)', border: '1px solid rgba(41,217,217,0.25)',
            borderRadius: '8px 8px 2px 8px', padding: '5px 8px',
            fontSize: 'var(--fs-sm)', lineHeight: 1.5, color: 'var(--t1)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          }}>
            {m.text || <span style={{ color: 'var(--t3)' }}>{i === 0 ? '제안해 줘' : '다시 제안해 줘'}</span>}
          </div>
        ) : (
          <div key={i} style={{
            alignSelf: 'flex-start', maxWidth: '92%',
            background: 'var(--node-input)', border: '1px solid var(--sep)',
            borderRadius: '8px 8px 8px 2px', padding: '6px 8px',
          }}>
            <div style={{ fontSize: 'var(--fs-sm)', lineHeight: 1.55, color: 'var(--t1)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {m.text}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
              {m.applied
                ? <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: '#4ade80' }}>✓ 적용됨</span>
                : <button className="nopan nodrag" style={chipBtn} onClick={() => apply(i)}>적용</button>}
              {i === lastClaudeIdx && !loading && (
                <button className="nopan nodrag" style={{ ...chipBtn, color: 'var(--t2)', background: 'none', borderColor: 'var(--sep2)' }}
                  onClick={() => send('')}>
                  다시 제안
                </button>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{
            alignSelf: 'flex-start', color: C.cyan,
            background: 'var(--node-input)', border: '1px solid var(--sep)',
            borderRadius: '8px 8px 8px 2px', padding: '8px 10px',
          }}>
            <span className="typing-dots" aria-label="제안 쓰는 중"><span /><span /><span /></span>
          </div>
        )}
      </div>

      {error && (
        <div style={{
          marginTop: 6, fontSize: 'var(--fs-xs)', color: '#E34054', padding: '5px 8px',
          background: 'rgba(227,64,84,0.08)', border: '1px solid rgba(227,64,84,0.2)', borderRadius: 6,
        }}>
          ⚠ {error}
        </div>
      )}

      {/* 요청 입력 */}
      <AutoTextarea
        value={request}
        onChange={setRequest}
        onKeyDown={onRequestKeyDown}
        placeholder={chat.length ? '수정 요청 (예: 더 긴장감 있게)' : '원하는 느낌 (선택)'}
        maxHeight={80}
        style={{ marginTop: 8 }}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>⌘↵</span>
        <button
          className="nopan nodrag"
          onClick={() => send()}
          disabled={!canSend}
          title={narration.trim() ? '보내기 (⌘↵)' : '나레이션을 먼저 써 주세요'}
          style={{
            height: 24, padding: '0 12px', borderRadius: 6,
            fontSize: 'var(--fs-sm)', fontWeight: 700, fontFamily: 'inherit',
            cursor: canSend ? 'pointer' : 'not-allowed',
            color: canSend ? '#F4F4F4' : 'var(--t3)',
            background: canSend ? 'linear-gradient(135deg, #1a3090 0%, #29D9D9 100%)' : 'var(--node-input)',
            border: canSend ? '1px solid rgba(41,217,217,0.4)' : '1px solid var(--sep2)',
          }}
        >
          보내기
        </button>
      </div>
    </div>
  )
}
