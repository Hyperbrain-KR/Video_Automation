// Higgsfield 생성 노드 공통 색·스타일 상수

export const C = {
  lime: '#C8F135',
  cyan: '#29D9D9',
  red: '#E34054',
  light: 'var(--t1)',
  muted: 'var(--t3)',
}

export const nodeBase = {
  background: 'var(--node-bg)',
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
  border: '1px solid rgba(200,241,53,0.3)',
  borderRadius: 12,
  padding: 14,
  width: 260,
  fontFamily: 'inherit',
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.08)',
    '0 8px 32px rgba(0,0,0,0.5)',
    '0 0 0 1px rgba(200,241,53,0.1)',
  ].join(', '),
}

export const selectedGlow = (selected) => selected ? {
  border: '1px solid #29D9D9',
  boxShadow: [
    '0 0 0 1.5px #29D9D9',
    '0 0 16px rgba(41,217,217,0.75)',
    '0 0 40px rgba(41,217,217,0.4)',
    '0 8px 32px rgba(0,0,0,0.55)',
  ].join(', '),
} : {}

export const statusConfigs = {
  idle:       { dot: 'var(--t5)', text: '대기 중',  glow: 'none' },
  loading:    { dot: '#29D9D9', text: '생성 중…', glow: '0 0 8px rgba(41,217,217,0.8)' },
  generating: { dot: '#29D9D9', text: '생성 중…', glow: '0 0 8px rgba(41,217,217,0.8)' },
  slow:       { dot: '#F59E0B', text: '생성 중…', glow: '0 0 8px rgba(245,158,11,0.8)' },
  done:       { dot: '#29D9D9', text: '완료',     glow: '0 0 8px rgba(41,217,217,0.8)' },
  error:      { dot: '#E34054', text: '오류',     glow: '0 0 8px rgba(227,64,84,0.8)' },
  auth_error: { dot: '#F59E0B', text: '재인증 필요', glow: '0 0 8px rgba(245,158,11,0.8)' },
}

// 섹션 상자 (참조·컨트롤 묶음)
export const panelStyle = {
  background: 'var(--node-prompt)', border: '1px solid var(--sep)', borderRadius: 7,
}

export const sectionTitleStyle = {
  fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)',
  letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 5,
}
