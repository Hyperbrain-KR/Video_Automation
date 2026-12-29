// 노드 안 대화(연출 제안·피드백으로 고치기)가 같이 쓰는 모양
export const smallBtn = {
  fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
  background: 'none', border: 'none', color: 'var(--t3)', padding: '2px 4px',
}

export const chipBtn = {
  fontSize: 'var(--fs-xs)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
  color: '#29D9D9', background: 'rgba(41,217,217,0.08)',
  border: '1px solid rgba(41,217,217,0.3)', borderRadius: 5, padding: '2px 7px',
}

export const quietChip = { ...chipBtn, color: 'var(--t2)', background: 'none', borderColor: 'var(--sep2)' }

export const userBubble = {
  alignSelf: 'flex-end', maxWidth: '85%',
  background: 'rgba(41,217,217,0.12)', border: '1px solid rgba(41,217,217,0.25)',
  borderRadius: '8px 8px 2px 8px', padding: '5px 8px',
  fontSize: 'var(--fs-sm)', lineHeight: 1.5, color: 'var(--t1)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
}

export const claudeBubble = {
  alignSelf: 'flex-start', maxWidth: '92%',
  background: 'var(--node-input)', border: '1px solid var(--sep)',
  borderRadius: '8px 8px 8px 2px', padding: '6px 8px',
}

export const claudeText = {
  fontSize: 'var(--fs-sm)', lineHeight: 1.55, color: 'var(--t1)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
}

export const errorBox = {
  marginTop: 6, fontSize: 'var(--fs-xs)', color: '#E34054', padding: '5px 8px',
  background: 'rgba(227,64,84,0.08)', border: '1px solid rgba(227,64,84,0.2)', borderRadius: 6,
}

export const sendBtn = enabled => ({
  height: 24, padding: '0 12px', borderRadius: 6,
  fontSize: 'var(--fs-sm)', fontWeight: 700, fontFamily: 'inherit',
  cursor: enabled ? 'pointer' : 'not-allowed',
  color: enabled ? '#F4F4F4' : 'var(--t3)',
  background: enabled ? 'linear-gradient(135deg, #1a3090 0%, #29D9D9 100%)' : 'var(--node-input)',
  border: enabled ? '1px solid rgba(41,217,217,0.4)' : '1px solid var(--sep2)',
})
