// 연출 입력 노드들이 같이 쓰는 화면 조각
import { useRef, useState } from 'react'
import { Handle, Position } from '@xyflow/react'
import { CATEGORY_ICON } from '../../lib/elementsStore'
import { C, MAX_HEIGHT } from './hooks'
import ClaudeIcon from '../../components/ClaudeIcon'

export function SuggestButton({ onClick, active = false }) {
  const bg = active ? 'rgba(217,119,87,0.22)' : 'rgba(217,119,87,0.08)'
  const border = active ? 'rgba(217,119,87,0.7)' : 'rgba(217,119,87,0.3)'
  return (
    <button
      onClick={onClick}
      className="nopan nodrag"
      title={active ? '연출 제안 접기' : '연출 제안 (Claude)'}
      aria-label={active ? '연출 제안 접기' : '연출 제안 펼치기'}
      style={{
        width: 24, height: 24, padding: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: bg, border: `1px solid ${border}`, borderRadius: 6,
        cursor: 'pointer', transition: 'all 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(217,119,87,0.18)'; e.currentTarget.style.borderColor = 'rgba(217,119,87,0.6)' }}
      onMouseLeave={e => { e.currentTarget.style.background = bg; e.currentTarget.style.borderColor = border }}
    >
      <ClaudeIcon size={14} />
    </button>
  )
}

export function NodeHeader({ icon, label, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
      <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.cyan }}>
        {icon} {label}
      </div>
      {children}
    </div>
  )
}

// 연출 입력칸(@멘션 색상 지원) + 빈 칸 안내 + @ 목록
// mention: useMentionEditor 가 돌려준 값, onKeyDown: @ 목록이 처리하지 않은 키
export function MentionEditorBox({ value, placeholder, mention, onKeyDown }) {
  const { editorRef, handleInput, handleMentionKeyDown, handleBlur,
    dropOpen, dropItems, dropFocused, dropQuery, dropLoading, dropLoadFailed, selectItem, handleDropMouseDown } = mention
  const hasFrames = dropItems.some(x => x.isFrame)
  // 목록을 받는 중이거나 못 받았으면, 보여 줄 항목이 없어도 창을 띄워 알린다
  const showLoadFailed = dropLoadFailed && !dropLoading && dropItems.length === 0
  const showDrop = dropOpen && (dropItems.length > 0 || dropLoading || showLoadFailed)
  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={editorRef}
        className="nopan nodrag nowheel"
        contentEditable
        suppressContentEditableWarning
        style={{
          width: '100%',
          minHeight: 80,
          maxHeight: MAX_HEIGHT,
          background: 'var(--node-input)',
          border: '1px solid var(--sep)',
          borderRadius: 7, padding: '8px 10px',
          fontSize: 'var(--fs-md)', fontFamily: 'inherit',
          outline: 'none', color: 'var(--t2)', lineHeight: 1.6,
          boxSizing: 'border-box', overflowY: 'auto',
          whiteSpace: 'pre-wrap', wordWrap: 'break-word', cursor: 'text',
        }}
        onInput={handleInput}
        onKeyDown={e => { if (!handleMentionKeyDown(e)) onKeyDown(e) }}
        onBlur={handleBlur}
      />
      {!value && (
        <div style={{
          position: 'absolute', top: 0, left: 0, pointerEvents: 'none',
          padding: '8px 10px', fontSize: 'var(--fs-md)', lineHeight: 1.6,
          color: 'var(--t4)', userSelect: 'none',
        }}>
          {placeholder}
        </div>
      )}
      {showDrop && (
        <div className="nopan nodrag" onMouseDown={handleDropMouseDown} style={{
          position: 'absolute', left: 0, right: 0, top: 'calc(100% + 4px)',
          zIndex: 1000,
          background: 'var(--drop-bg)',
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          border: '1px solid var(--drop-border)',
          borderRadius: 10,
          boxShadow: 'var(--drop-shadow)',
          overflow: 'hidden',
        }}>
          <div style={{ padding: '7px 10px', borderBottom: '1px solid var(--sep)', fontSize: 'var(--fs-xs)', color: 'var(--drop-accent)', fontWeight: 700, letterSpacing: '0.03em' }}>
            @ {dropQuery || 'Elements'}
          </div>
          <div className="nowheel" style={{ maxHeight: 200, overflowY: 'auto' }}>
            {dropItems.map((el, i) => {
              // 프레임 참조(@image1 …) 다음에 엘리먼트가 시작되는 자리에 구분선
              const showSep = hasFrames && !el.isFrame && (i === 0 || dropItems[i - 1]?.isFrame)
              return (
                <div key={el.name ?? el.id}>
                  {showSep && <div style={{ height: 1, background: 'var(--sep)', margin: '3px 10px' }} />}
                  <div
                    ref={i === dropFocused ? (n => n?.scrollIntoView({ block: 'nearest' })) : null}
                    onMouseDown={e => { e.preventDefault(); selectItem(i) }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 10px', cursor: 'pointer',
                      background: i === dropFocused ? 'var(--drop-accent-focused)' : 'transparent',
                      boxShadow: i === dropFocused ? 'inset 3px 0 0 var(--drop-accent)' : 'none',
                    }}
                  >
                    {el.thumbUrl
                      ? <img src={el.thumbUrl} alt={el.name} style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', flexShrink: 0, border: '1px solid var(--sep2)' }} />
                      : <span style={{ fontSize: 'var(--fs-lg)' }}>{el.isFrame ? '🎞' : (CATEGORY_ICON[el.category] ?? '📌')}</span>
                    }
                    <span style={{ flex: 1, fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--drop-accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {el.name}
                    </span>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>
                      {el.isFrame ? el.label : el.category}
                    </span>
                  </div>
                </div>
              )
            })}
            {dropLoading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', fontSize: 'var(--fs-sm)', color: 'var(--t3)' }}>
                <span className="typing-dots" style={{ color: 'var(--drop-accent)' }}><span /><span /><span /></span>
                엘리먼트 불러오는 중
              </div>
            )}
            {showLoadFailed && (
              <div style={{ padding: '8px 10px', fontSize: 'var(--fs-sm)', color: '#E34054' }}>
                엘리먼트 목록을 불러오지 못했어요. @를 다시 쳐 보세요
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// 연출 참고 이미지 첨부 칸 (클릭 또는 끌어다 놓기)
// 이미지·캐릭터 연출과 비디오 연출의 여백·문구가 조금 달라서 그대로 맞춘다
export function DirectionImageAttach({ image, compact = false }) {
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef(null)
  return (
    <div style={{ marginTop: compact ? 10 : 8 }}>
      {image.src ? (
        <div style={{ position: 'relative', display: 'inline-block', ...(compact ? { width: '100%' } : {}) }}>
          <img
            src={image.src} alt="레퍼런스"
            style={{ width: '100%', maxHeight: 120, objectFit: 'cover', borderRadius: 6, border: '1px solid rgba(41,217,217,0.3)', display: 'block' }}
          />
          <button
            className="nopan nodrag"
            onClick={image.remove}
            title="이미지 제거"
            style={{
              position: 'absolute', top: 4, right: 4, width: 18, height: 18,
              background: 'rgba(0,0,0,0.65)', border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '50%', cursor: 'pointer', color: '#fff', fontSize: 'var(--fs-xs)', lineHeight: '18px',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
            }}
          >✕</button>
        </div>
      ) : (
        <div
          className="nopan nodrag"
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); image.attach(e.dataTransfer.files[0]) }}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `1px dashed ${dragOver ? 'rgba(41,217,217,0.7)' : 'rgba(255,255,255,0.15)'}`,
            borderRadius: 6, padding: compact ? '7px 10px' : '8px 10px',
            textAlign: 'center', cursor: 'pointer',
            fontSize: 'var(--fs-xs)', color: dragOver ? C.cyan : 'var(--t5)',
            background: dragOver ? 'rgba(41,217,217,0.06)' : 'transparent',
            transition: 'all 0.15s', userSelect: 'none',
          }}
        >
          {compact ? '🖼 연출 참고용 이미지 첨부' : '🖼 연출 참고용 이미지 첨부 (클릭 또는 드래그)'}
        </div>
      )}
      <input ref={fileInputRef} type="file" accept="image/*" className="nopan nodrag" style={{ display: 'none' }} onChange={e => image.attach(e.target.files[0])} />
    </div>
  )
}

export function OutputHandle() {
  return (
    <Handle
      type="source"
      position={Position.Right}
      style={{ background: 'rgba(41,217,217,0.5)', border: '1.5px solid #29D9D9', boxShadow: '0 0 6px rgba(41,217,217,0.5)' }}
    />
  )
}
