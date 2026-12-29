// 🚀 업데이트 내역 창 — 열릴 때 가장 최근 달·날짜만 펼쳐서 보여준다
import { useState } from 'react'

const TAG_LEGEND = [
  { tag: 'FEAT', label: '새로운 기능 추가', style: { background: 'rgba(41,217,100,0.12)', color: '#29D964', border: '1px solid rgba(41,217,100,0.25)' } },
  { tag: 'UPD',  label: '기존 기능 개선·변경', style: { background: 'rgba(100,140,255,0.12)', color: 'rgba(100,140,255,0.9)', border: '1px solid rgba(100,140,255,0.25)' } },
  { tag: 'ADD',  label: '버튼·단축키 등 소규모 추가', style: { background: 'rgba(41,197,217,0.12)', color: '#29C9D9', border: '1px solid rgba(41,197,217,0.25)' } },
  { tag: 'FIX',  label: '버그 수정', style: { background: 'rgba(227,100,84,0.12)', color: '#E36454', border: '1px solid rgba(227,100,84,0.25)' } },
]

function tagStyleOf(tag) {
  return tag === 'FIX'
    ? { background: 'rgba(227,64,84,0.15)', color: '#E34054', border: '1px solid rgba(227,64,84,0.28)' }
    : tag === 'ADD'
    ? { background: 'rgba(41,217,217,0.12)', color: '#29D9D9', border: '1px solid rgba(41,217,217,0.25)' }
    : tag === 'FEAT'
    ? { background: 'rgba(41,217,100,0.12)', color: '#29D964', border: '1px solid rgba(41,217,100,0.25)' }
    : { background: 'rgba(100,136,255,0.13)', color: '#6488ff', border: '1px solid rgba(100,136,255,0.28)' }
}

function toggleIn(setter, key) {
  setter(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })
}

function EntryItems({ items, showNewBadge }) {
  const lastNewIdx = showNewBadge
    ? items.reduce((acc, it, i) => it.startsWith('[NEW]') ? i : acc, -1)
    : -1
  return items.map((item, j) => {
    const isNew = item.startsWith('[NEW]')
    const stripped = isNew ? item.slice(5) : item
    const match = stripped.match(/^\[(FIX|ADD|UPD|FEAT)\]\s*/)
    const tag = match?.[1] ?? null
    const text = match ? stripped.slice(match[0].length) : stripped
    return (
      <div key={j}>
        {j === lastNewIdx + 1 && lastNewIdx >= 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            margin: '8px 0',
          }}>
            <div style={{ flex: 1, height: 1, background: 'rgba(139,92,246,0.35)' }} />
            <span style={{
              fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.08em',
              padding: '2px 8px', borderRadius: 10,
              color: '#a78bfa', border: '1px solid rgba(139,92,246,0.4)',
              background: 'rgba(139,92,246,0.08)',
            }}>이전 업데이트</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(139,92,246,0.35)' }} />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          {tag
            ? <span style={{ ...tagStyleOf(tag), fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.06em', padding: '2px 5px', borderRadius: 3, flexShrink: 0, marginTop: 1 }}>{tag}</span>
            : <span style={{ color: 'var(--t4)', fontSize: 'var(--fs-xs)', flexShrink: 0, marginTop: 1 }}>•</span>
          }
          <span style={{ fontSize: 'var(--fs-md)', color: isNew ? 'var(--t1)' : 'var(--t3)', fontWeight: isNew ? 600 : 400, lineHeight: 1.55 }}>{text}</span>
        </div>
      </div>
    )
  })
}

export default function ChangelogModal({ changelog, showNewBadge, onClose }) {
  const [showTagLegend, setShowTagLegend] = useState(false)
  const [openMonths, setOpenMonths] = useState(() => {
    if (!changelog.length) return new Set()
    const [y, m] = changelog[0].date.split('-')
    return new Set([`${y}-${m}`])
  })
  const [openDates, setOpenDates] = useState(() => changelog.length ? new Set([changelog[0].date]) : new Set())

  const monthGroups = {}
  const monthOrder = []
  changelog.forEach(entry => {
    const [y, m] = entry.date.split('-')
    const key = `${y}-${m}`
    if (!monthGroups[key]) { monthGroups[key] = []; monthOrder.push(key) }
    monthGroups[key].push(entry)
  })

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 10000,
        background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--controls-bg)', backdropFilter: 'blur(20px)',
          border: '1px solid var(--controls-border)',
          borderRadius: 16, padding: '28px 32px', minWidth: 360, maxWidth: 480,
          maxHeight: '80vh', display: 'flex', flexDirection: 'column',
          boxShadow: '0 8px 40px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: showTagLegend ? 12 : 20 }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--t1)' }}>🚀 업데이트 내역</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => setShowTagLegend(v => !v)}
              title="태그 설명 보기"
              style={{
                width: 20, height: 20, borderRadius: '50%', border: `1px solid ${showTagLegend ? 'rgba(100,140,255,0.6)' : 'var(--sep2)'}`,
                background: showTagLegend ? 'rgba(100,140,255,0.15)' : 'transparent',
                color: showTagLegend ? 'rgba(100,140,255,0.9)' : 'var(--t4)',
                cursor: 'pointer', fontSize: 'var(--fs-sm)', fontWeight: 700, lineHeight: 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.15s',
              }}
            >?</button>
            <button
              onClick={onClose}
              style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}
            >✕</button>
          </div>
        </div>
        {showTagLegend && (
          <div style={{
            marginBottom: 16, padding: '10px 12px', borderRadius: 8,
            background: 'rgba(255,255,255,0.03)', border: '1px solid var(--sep2)',
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px',
          }}>
            {TAG_LEGEND.map(({ tag, label, style }) => (
              <div key={tag} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{ ...style, padding: '1px 6px', borderRadius: 4, fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.05em', flexShrink: 0 }}>{tag}</span>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>{label}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ overflowY: 'auto', flex: 1, marginBottom: 16 }}>
          {monthOrder.map(mKey => {
            const [y, m] = mKey.split('-')
            const label = `${y}년 ${parseInt(m)}월`
            const isMonthOpen = openMonths.has(mKey)
            return (
              <div key={mKey} style={{ marginBottom: 6 }}>
                <button
                  onClick={() => toggleIn(setOpenMonths, mKey)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'rgba(255,255,255,0.05)', border: 'none',
                    borderRadius: 8, padding: '8px 12px', cursor: 'pointer',
                    color: 'var(--t1)', fontSize: 'var(--fs-lg)', fontWeight: 700,
                    textAlign: 'left',
                  }}
                >
                  <span>{label}</span>
                  <span style={{ fontSize: 'var(--fs-xs)', opacity: 0.5 }}>{isMonthOpen ? '▾' : '▸'}</span>
                </button>
                {isMonthOpen && (
                  <div style={{ paddingLeft: 8, marginTop: 4 }}>
                    {monthGroups[mKey].map(entry => {
                      const [, em, ed] = entry.date.split('-')
                      const dateLabel = `${parseInt(em)}월 ${parseInt(ed)}일`
                      const isDateOpen = openDates.has(entry.date)
                      return (
                        <div key={entry.date} style={{ marginBottom: 3 }}>
                          <button
                            onClick={() => toggleIn(setOpenDates, entry.date)}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center',
                              justifyContent: 'space-between',
                              background: 'none', border: 'none',
                              borderRadius: 6, padding: '5px 10px', cursor: 'pointer',
                              color: 'var(--t3)', fontSize: 'var(--fs-sm)', fontWeight: 600,
                              textAlign: 'left', letterSpacing: '0.04em',
                            }}
                          >
                            <span>{dateLabel}</span>
                            <span style={{ fontSize: 'var(--fs-xs)', opacity: 0.5 }}>{isDateOpen ? '▾' : '▸'}</span>
                          </button>
                          {isDateOpen && (
                            <div style={{ margin: '2px 0 6px', paddingLeft: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <EntryItems items={entry.items} showNewBadge={showNewBadge} />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <button
          onClick={() => window.location.reload()}
          style={{
            width: '100%', padding: '10px 0', flexShrink: 0,
            background: '#3b82f6', border: 'none', borderRadius: 9,
            color: '#fff', fontSize: 'var(--fs-xl)', fontWeight: 700, cursor: 'pointer',
          }}
        >새로고침하여 적용</button>
      </div>
    </div>
  )
}
