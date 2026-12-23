import { Handle, Position } from '@xyflow/react'
import { useReactFlow } from '@xyflow/react'
import { generateHandlerRef } from '../lib/generateHandlerRef'
import { friendlyError } from '../lib/friendlyError'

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
  width: 240,
  fontFamily: 'inherit',
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.08)',
    '0 8px 32px rgba(0,0,0,0.45)',
    '0 0 0 1px rgba(212,98,42,0.12)',
  ].join(', '),
}

const statusConfigs = {
  idle: {
    dot: 'rgba(244,244,244,0.25)',
    text: '대기 중',
    dotGlow: 'none',
  },
  loading: {
    dot: '#29D9D9',
    text: '생성 중...',
    dotGlow: '0 0 8px rgba(41,217,217,0.8)',
  },
  done: {
    dot: '#29D9D9',
    text: '완료',
    dotGlow: '0 0 8px rgba(41,217,217,0.8)',
  },
  error: {
    dot: '#E34054',
    text: '오류',
    dotGlow: '0 0 8px rgba(227,64,84,0.8)',
  },
}

const VIDEO_PROMPT_TYPES = ['claudeVideo', 'claudeSeedance']

export default function ClaudeNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const status = data.status ?? 'idle'
  const cfg = statusConfigs[status] ?? statusConfigs.idle
  const isVideoNode = VIDEO_PROMPT_TYPES.includes(data.promptType)
  const isKling = data.promptType !== 'claudeSeedance'

  const isLoading = status === 'loading'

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
  const isDone = status === 'done'

  const btnStyle = {
    width: '100%',
    padding: '8px 0',
    marginTop: 10,
    background: isLoading
      ? 'var(--node-bg)'
      : isDone
        ? 'var(--btn-done-bg)'
        : 'linear-gradient(135deg, #b84e1a 0%, #D4622A 100%)',
    color: isLoading
      ? 'var(--t5)'
      : isDone
        ? 'var(--btn-done-text)'
        : '#F4F4F4',
    border: isLoading
      ? '1px solid rgba(212,98,42,0.2)'
      : isDone
        ? '1px solid var(--btn-done-border)'
        : '1px solid rgba(212,98,42,0.55)',
    borderRadius: 7,
    cursor: isLoading ? 'not-allowed' : 'pointer',
    fontWeight: 700,
    fontSize: 12,
    letterSpacing: '0.05em',
    fontFamily: 'inherit',
    boxShadow: isLoading || isDone ? 'none' : '0 2px 12px rgba(212,98,42,0.4)',
    transition: 'all 0.15s',
  }

  return (
    <div style={{ ...nodeBase, ...selectedGlow, position: 'relative' }}>
      {isLoading && (
        <svg xmlns="http://www.w3.org/2000/svg" style={{ position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none', overflow:'visible', zIndex:2 }}>
          <rect className="claude-border-runner" x="1" y="1" width="238" height="99.5%" rx="11" ry="11" pathLength="1000"/>
        </svg>
      )}

      {/* 타겟 핸들: 앵커(상단), 명령(하단) */}
      <Handle
        id="anchor"
        type="target"
        position={Position.Left}
        style={{ top: '32%', background: 'rgba(212,98,42,0.5)', border: '1.5px solid #D4622A' }}
      />
      <Handle
        id="command"
        type="target"
        position={Position.Left}
        style={{ top: '68%', background: 'rgba(212,98,42,0.5)', border: '1.5px solid #D4622A' }}
      />

      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        <span style={{
          fontSize: 10, fontWeight: 800, letterSpacing: '0.1em',
          color: C.orange, background: 'rgba(212,98,42,0.15)',
          border: '1px solid rgba(212,98,42,0.35)',
          borderRadius: 4, padding: '2px 6px', textTransform: 'uppercase',
        }}>Claude</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.light }}>{data.label}</span>
      </div>

      {/* 설명 */}
      <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5, marginBottom: 10 }}>
        {data.description ?? '앵커 + 입력 → 프롬프트 생성'}
      </div>

      {/* Kling / Seedance 모드 토글 */}
      {isVideoNode && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: !isKling ? 8 : 10 }}>
          {[
            { type: 'claudeVideo',   label: 'Kling 3.0 · 4.5', active: isKling,  color: '#22c55e', glow: 'rgba(34,197,94,0.55)',   bg: 'rgba(34,197,94,0.15)',   border: 'rgba(34,197,94,0.45)' },
            { type: 'claudeSeedance', label: 'Seedance 2.0 · Happy Wan', active: !isKling, color: '#e040fb', glow: 'rgba(224,64,251,0.55)', bg: 'rgba(224,64,251,0.15)',  border: 'rgba(224,64,251,0.45)' },
          ].map(({ type, label, active, color, glow, bg, border }) => (
            <div
              key={type}
              onClick={() => updateNodeData(id, { promptType: type })}
              style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' }}
            >
              {/* 필 트랙 */}
              <div style={{
                width: 44, height: 22, borderRadius: 11, position: 'relative', flexShrink: 0,
                background: active ? bg : 'rgba(255,255,255,0.06)',
                border: `1.5px solid ${active ? border : 'rgba(255,255,255,0.1)'}`,
                boxShadow: active ? `0 0 10px ${glow}, inset 0 0 6px ${glow}` : 'none',
                transition: 'all 0.2s',
              }}>
                {/* 슬라이딩 서클 */}
                <div style={{
                  position: 'absolute', top: 3, width: 14, height: 14, borderRadius: '50%',
                  background: active ? color : 'rgba(255,255,255,0.25)',
                  boxShadow: active ? `0 0 8px ${glow}` : 'none',
                  left: active ? 24 : 4,
                  transition: 'left 0.2s, background 0.2s, box-shadow 0.2s',
                }} />
              </div>
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '0.04em',
                color: active ? color : 'var(--t4)',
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
          <div className="nopan nodrag" style={{ marginBottom: 10 }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--t3)', textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>샷 수</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {SHOT_OPTIONS.map(opt => {
                const active = opt === null ? isFree : shotCount === opt
                return (
                  <button
                    key={opt ?? 'free'}
                    className="nopan nodrag"
                    onClick={() => updateNodeData(id, { seedanceShotCount: opt ?? undefined })}
                    style={{
                      flex: 1, padding: '4px 0', fontSize: 10, fontWeight: 700,
                      borderRadius: 4, fontFamily: 'inherit', cursor: 'pointer',
                      color: active ? '#e040fb' : 'var(--t4)',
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

      {/* 상태 뱃지 */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        fontSize: 10, fontWeight: 700, letterSpacing: '0.07em',
        color: status === 'error' ? C.red : status === 'idle' ? C.muted : C.cyan,
        background: 'var(--node-bg)',
        border: `1px solid ${status === 'error' ? 'rgba(227,64,84,0.2)' : 'var(--sep2)'}`,
        borderRadius: 4, padding: '2px 8px',
      }}>
        <span style={{
          width: 5, height: 5, borderRadius: '50%',
          background: cfg.dot,
          boxShadow: cfg.dotGlow,
          display: 'inline-block',
          animation: isLoading ? 'pulse 1.2s ease-in-out infinite' : 'none',
        }} />
        {cfg.text}
      </div>

      {/* 오류 메시지 */}
      {status === 'error' && data.error && (
        <div style={{
          marginTop: 8, fontSize: 10, color: C.red,
          padding: '5px 8px', background: 'rgba(227,64,84,0.08)',
          border: '1px solid rgba(227,64,84,0.18)', borderRadius: 6, lineHeight: 1.5,
        }}>
          ⚠ {friendlyError(data.error)}
        </div>
      )}

      {/* 결과 미리보기 */}
      {isDone && data.result && (
        <div style={{
          marginTop: 8, padding: '7px 9px',
          background: 'var(--node-prompt)',
          border: '1px solid rgba(41,217,217,0.15)',
          borderRadius: 7, fontSize: 10,
          color: 'var(--t3)',
          lineHeight: 1.55, maxHeight: 58, overflow: 'hidden',
        }}>
          {data.result.length > 120 ? data.result.slice(0, 120) + '…' : data.result}
        </div>
      )}

      {/* 생성 버튼 */}
      <button
        style={btnStyle}
        disabled={isLoading}
        onClick={() => generateHandlerRef.current?.(id)}
        onMouseEnter={e => {
          if (!isLoading && !isDone) e.currentTarget.style.filter = 'brightness(1.15)'
        }}
        onMouseLeave={e => { e.currentTarget.style.filter = 'none' }}
      >
        {isLoading ? '⚙ 생성 중...' : isDone ? '↺ 재생성' : '✦ 생성'}
      </button>

      {/* 소스 핸들 */}
      <Handle
        type="source"
        position={Position.Right}
        style={{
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
