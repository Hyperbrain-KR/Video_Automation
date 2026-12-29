// 키보드 Delete/Backspace로 노드를 지울 때 뜨는 확인 창
export default function ConfirmDeleteModal({ onCancel, onConfirm }) {
  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 10001,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--node-bg, #12131f)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 12, padding: '24px 28px',
          display: 'flex', flexDirection: 'column', gap: 16,
          boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
          minWidth: 260,
        }}
      >
        <div style={{ fontSize: 'var(--fs-xl)', fontWeight: 700, color: 'var(--t1)' }}>선택한 항목을 삭제할까요?</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '7px 16px', borderRadius: 7,
              border: '1px solid rgba(255,255,255,0.15)',
              background: 'transparent', color: 'var(--t2)',
              cursor: 'pointer', fontSize: 'var(--fs-lg)', fontWeight: 600,
            }}
          >취소</button>
          <button
            onClick={onConfirm}
            autoFocus
            style={{
              padding: '7px 16px', borderRadius: 7, border: 'none',
              background: '#E34054', color: '#fff',
              cursor: 'pointer', fontSize: 'var(--fs-lg)', fontWeight: 700,
            }}
          >삭제</button>
        </div>
      </div>
    </div>
  )
}
