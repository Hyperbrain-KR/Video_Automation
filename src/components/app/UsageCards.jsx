// 우상단 HF 크레딧 / Claude 사용량 카드 (숫자가 슬롯처럼 굴러가며 바뀜)

function SlotDigit({ char }) {
  if (!/\d/.test(char)) {
    return <span style={{ display: 'inline-flex', alignItems: 'center', height: '1em' }}>{char}</span>
  }
  const n = parseInt(char, 10)
  return (
    <span style={{ display: 'inline-block', overflow: 'hidden', height: '1em', lineHeight: '1em' }}>
      <span style={{
        display: 'flex', flexDirection: 'column',
        transform: `translateY(${-n}em)`,
        transition: 'transform 0.45s cubic-bezier(0.22,1,0.36,1)',
        willChange: 'transform',
      }}>
        {[0,1,2,3,4,5,6,7,8,9].map(d => (
          <span key={d} style={{ display: 'block', height: '1em', lineHeight: '1em', textAlign: 'center' }}>{d}</span>
        ))}
      </span>
    </span>
  )
}

function SlotCounter({ value }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      {String(value).split('').map((ch, i) => <SlotDigit key={i} char={ch} />)}
    </span>
  )
}

export default function UsageCards({ hfCredits, hfCreditsRaw, onRefreshHf, claudeCost, onRefreshClaude }) {
  const cards = [
    {
      label: hfCredits === 'error' ? '🔐 HF 세션 상태' : '💎 HF 크레딧',
      value: hfCredits === 'error' ? '세션 만료' : hfCredits === null ? '——' : String(hfCredits),
      isError: hfCredits === 'error',
      onClick: onRefreshHf,
      title: hfCredits === 'error' ? '재연결 버튼을 눌러 재인증하세요' : (hfCreditsRaw ?? '클릭하여 새로고침'),
    },
    {
      label: '🤖 Claude API usage',
      value: claudeCost === 'error' ? 'Error' : claudeCost === null ? '——' : `$ ${claudeCost.toFixed(4)}`,
      isError: claudeCost === 'error',
      onClick: onRefreshClaude,
      title: '이 프로젝트의 Claude API 누적 비용',
    },
  ]
  return (
    <div style={{ position: 'fixed', top: 82, right: 16, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {cards.map(({ label, value, isError, onClick, title }) => (
        <button key={label} onClick={onClick} title={title} style={{
          width: 164, padding: '9px 13px', borderRadius: 11, textAlign: 'left',
          border: '1px solid var(--controls-border)',
          background: 'var(--controls-bg)',
          backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
        }}>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t1)', opacity: 0.45, marginBottom: 5, letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
            {label}
          </div>
          <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1, color: isError ? '#E34054' : 'var(--t1)', letterSpacing: '-0.02em' }}>
            <SlotCounter value={value} />
          </div>
        </button>
      ))}
    </div>
  )
}
