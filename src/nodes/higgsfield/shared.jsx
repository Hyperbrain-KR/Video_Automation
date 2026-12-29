// Higgsfield 이미지·비디오 생성 노드가 같이 쓰는 상수·작은 부품
import { useState, useEffect } from 'react'
import { Handle, Position } from '@xyflow/react'
import { loadImage as loadImageDB } from '../../lib/imageDB'
import { charImageKey } from '../../lib/imageKeys'
import { C } from './styles'

const selectStyle = {
  flex: 1,
  background: 'var(--node-input)',
  border: '1px solid var(--sep2)',
  borderRadius: 5,
  color: 'var(--t2)',
  padding: '3px 6px',
  fontSize: 'var(--fs-xs)',
  fontFamily: 'inherit',
  outline: 'none',
  cursor: 'pointer',
}

export function SelectRow({ label, value, onChange, options }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 36, flexShrink: 0 }}>{label}</span>
      <select className="nopan nodrag" value={value} onChange={e => onChange(e.target.value)} style={selectStyle}>
        {options.map(([v, l]) => (
          <option key={v} value={v} style={{ background: '#0d1020' }}>{l}</option>
        ))}
      </select>
    </div>
  )
}

export function CharacterThumb({ char }) {
  const [src, setSrc] = useState(() => char.hasLocalImage ? null : (char.resultUrl ?? null))
  const key = charImageKey(char)
  useEffect(() => {
    if (!char.hasLocalImage) return
    loadImageDB(key).then(url => setSrc(url ?? null)).catch(() => setSrc(null))
  }, [key, char.hasLocalImage])
  if (!src) return null
  return <img src={src} alt={char.name} style={{ width: 20, height: 20, borderRadius: 3, objectFit: 'cover', flexShrink: 0 }} />
}

// 캐릭터 목록 행에 마우스를 올리면 뜨는 작은 ✕ 버튼
export function RowDeleteButton({ onClick }) {
  return (
    <button className="nopan nodrag"
      onClick={e => { e.preventDefault(); onClick() }}
      style={{ flexShrink: 0, width: 18, height: 18, padding: 0,
        background: 'rgba(227,64,84,0.1)', border: '1px solid rgba(227,64,84,0.3)',
        borderRadius: 3, fontSize: 'var(--fs-xs)', color: '#E34054',
        cursor: 'pointer', lineHeight: 1, fontFamily: 'inherit' }}
    >✕</button>
  )
}

// 캐릭터 삭제 확인 (취소 / 삭제)
export function CharDeleteConfirm({ onCancel, onConfirm, children }) {
  return (
    <div style={{
      padding: '5px 7px', borderRadius: 4,
      background: 'rgba(227,64,84,0.07)',
      border: '1px solid rgba(227,64,84,0.22)',
    }}>
      <div style={{ fontSize: 'var(--fs-xs)', color: '#E34054', marginBottom: 5, lineHeight: 1.4 }}>
        {children}
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        <button className="nopan nodrag"
          onClick={onCancel}
          style={{ flex: 1, padding: '3px 0', fontSize: 'var(--fs-xs)', fontWeight: 700,
            background: 'var(--node-bg)', border: '1px solid var(--sep2)',
            borderRadius: 4, color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}
        >취소</button>
        <button className="nopan nodrag"
          onClick={onConfirm}
          style={{ flex: 1, padding: '3px 0', fontSize: 'var(--fs-xs)', fontWeight: 700,
            background: 'rgba(227,64,84,0.12)', border: '1px solid rgba(227,64,84,0.35)',
            borderRadius: 4, color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}
        >삭제</button>
      </div>
    </div>
  )
}

export function NodeHeader({ label, description }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
        <span style={{
          fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.1em',
          color: '#1A1A0A', background: C.lime,
          borderRadius: 4, padding: '2px 6px', textTransform: 'uppercase',
        }}>Higgsfield</span>
        <span style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: C.light }}>{label}</span>
      </div>

      <div style={{ fontSize: 'var(--fs-xs)', color: C.muted, marginBottom: 10 }}>{description}</div>
    </>
  )
}

export function InputBadge({ handle, icon, label, color, connected, onFlash }) {
  const isActive = connected.has(handle)
  return (
    <span
      onClick={() => isActive && onFlash(handle)}
      style={{
        fontSize: 'var(--fs-xs)', fontWeight: 700,
        borderRadius: 3, padding: '2px 6px',
        transition: 'all 0.2s',
        cursor: isActive ? 'pointer' : 'default',
        userSelect: 'none',
        '--badge-color': color,
        ...(isActive ? {
          color,
          background: color + '18',
          border: `1px solid ${color}55`,
          animation: 'badge-pulse 1.6s ease-in-out infinite',
        } : {
          color: 'var(--t4)',
          background: 'var(--node-bg)',
          border: '1px solid var(--sep2)',
        }),
      }}
    >
      {icon} {label}
    </span>
  )
}

// 생성 버튼 + 출력 핸들 + 노드 공통 애니메이션 스타일
export function NodeFooter({ isLoading, isDone, onGenerate }) {
  const btnStyle = {
    width: '100%', padding: '8px 0', marginTop: 10,
    background: isLoading ? 'var(--node-bg)' : isDone ? 'var(--btn-done-bg)' : 'linear-gradient(135deg, #a8c42a 0%, #C8F135 100%)',
    color: isLoading ? 'var(--t5)' : isDone ? 'var(--btn-done-text)' : '#1A1A0A',
    border: isLoading ? '1px solid rgba(200,241,53,0.15)' : isDone ? '1px solid var(--btn-done-border)' : '1px solid rgba(200,241,53,0.7)',
    borderRadius: 7, cursor: isLoading ? 'not-allowed' : 'pointer',
    fontWeight: 700, fontSize: 'var(--fs-md)', letterSpacing: '0.05em', fontFamily: 'inherit',
    boxShadow: isLoading || isDone ? 'none' : '0 2px 12px rgba(200,241,53,0.3)',
    transition: 'all 0.15s',
  }
  return (
    <>
      {/* 생성 버튼 */}
      <button
        style={btnStyle}
        disabled={isLoading}
        onClick={onGenerate}
        onMouseEnter={e => { if (!isLoading && !isDone) e.currentTarget.style.filter = 'brightness(1.15)' }}
        onMouseLeave={e => { e.currentTarget.style.filter = 'none' }}
      >
        {isLoading ? '⚙ 생성 중...' : isDone ? '↺ 재생성' : '▶ 생성'}
      </button>

      <Handle type="source" position={Position.Right}
        style={{ background: 'rgba(41,217,217,0.5)', border: '1.5px solid #29D9D9',
          boxShadow: '0 0 6px rgba(41,217,217,0.5)' }} />

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
        @keyframes badge-pulse {
          0%, 100% { opacity: 1; box-shadow: 0 0 0px transparent; }
          50%       { opacity: 0.55; box-shadow: 0 0 6px var(--badge-color, #29D9D9); }
        }
        @keyframes reg-shimmer { 0% { width:0% } 60% { width:88% } 100% { width:88% } }
        input[type=range]::-webkit-slider-runnable-track {
          height: 4px; border-radius: 2px;
          background: linear-gradient(to right, #29D9D9 0%, #29D9D9 var(--pct, 0%), rgba(255,255,255,0.1) var(--pct, 0%), rgba(255,255,255,0.1) 100%);
        }
        input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none; width: 12px; height: 12px;
          border-radius: 50%; background: #29D9D9;
          margin-top: -4px; cursor: pointer;
          box-shadow: 0 0 4px rgba(41,217,217,0.6);
        }
      `}</style>
    </>
  )
}
