import { useEffect, useRef } from 'react'

const fieldStyle = {
  width: '100%', background: 'var(--node-input)',
  border: '1px solid var(--sep)', borderRadius: 6,
  padding: '6px 8px', fontSize: 'var(--fs-sm)', fontFamily: 'inherit', lineHeight: 1.5,
  color: 'var(--t1)', outline: 'none', resize: 'none', boxSizing: 'border-box',
}

// 글자 수에 맞춰 높이가 늘어나는 입력칸
export default function AutoTextarea({ value, onChange, onKeyDown, placeholder, maxHeight, autoFocus, style }) {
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
