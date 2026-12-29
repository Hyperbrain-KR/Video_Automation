// Claude 표시용 아이콘 (주황 햇살 모양). 크기는 size, 색은 color 로 바꾼다
const RAYS = [
  [0, 10], [30, 7.5], [58, 9.5], [90, 8], [118, 10], [150, 7],
  [180, 9.5], [210, 8], [238, 10], [270, 7.5], [300, 9.5], [330, 8],
]

export default function ClaudeIcon({ size = 14, color = '#D97757', style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', ...style }}>
      <g stroke={color} strokeWidth="2.4" strokeLinecap="round">
        {RAYS.map(([deg, len]) => {
          const r = (deg * Math.PI) / 180
          const x = 12 + Math.cos(r) * len
          const y = 12 + Math.sin(r) * len
          return <line key={deg} x1="12" y1="12" x2={x.toFixed(2)} y2={y.toFixed(2)} />
        })}
      </g>
    </svg>
  )
}
