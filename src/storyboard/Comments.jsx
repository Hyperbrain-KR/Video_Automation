import { useState } from 'react'

const when = iso => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

// 팀원(보드 주인이 아닌 사람)이 단 댓글 = 피드백. 주인이 확인하지 않은 것 = 수정 필요
function feedbackOf(comments, ownerId) {
  const feedback = comments.filter(c => c.author_id !== ownerId)
  return { total: feedback.length, pending: feedback.filter(c => !c.checked_at).length }
}

export function FeedbackBadge({ comments, ownerId, onClick }) {
  const { total, pending } = feedbackOf(comments, ownerId)
  if (!total) return null
  return pending
    ? <button className="sb-feedback is-pending" onClick={onClick} title="보드 주인이 아직 확인하지 않은 팀원 댓글">⚠ 수정 필요 {pending}</button>
    : <button className="sb-feedback is-done" onClick={onClick} title="팀원 댓글을 모두 확인함">✓ 확인 완료</button>
}

export function CommentToggle({ comments, open, onToggle }) {
  return (
    <button className={`sb-comment-toggle${comments.length ? ' has' : ''}`} onClick={onToggle} aria-expanded={open}>
      💬 댓글 {comments.length}
    </button>
  )
}

function Comment({ c, thread }) {
  const { userId, ownerId, onDelete, onEdit, onCheck } = thread
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(c.body)
  const [busy, setBusy] = useState(false)
  const mine = c.author_id === userId
  const isFeedback = c.author_id !== ownerId
  const iAmOwner = userId === ownerId

  const save = async () => {
    const body = text.trim()
    if (!body || busy) return
    if (body === c.body) { setEditing(false); return }
    setBusy(true)
    try { await onEdit(c.id, body); setEditing(false) } finally { setBusy(false) }
  }
  const toggleCheck = async () => {
    setBusy(true)
    try { await onCheck(c.id, !c.checked_at) } finally { setBusy(false) }
  }

  return (
    <div className={`sb-comment${isFeedback && c.checked_at ? ' is-checked' : ''}`}>
      <div className="sb-comment-head">
        {isFeedback && iAmOwner && (
          <button className={`sb-check${c.checked_at ? ' is-on' : ''}`} onClick={toggleCheck} disabled={busy}
            role="checkbox" aria-checked={!!c.checked_at} title={c.checked_at ? '확인 취소' : '확인했어요'}>{c.checked_at ? '✓' : ''}</button>
        )}
        <b>{c.author_name}</b>
        <span>{when(c.created_at)}{c.edited_at ? ' · 수정됨' : ''}</span>
        {mine && !editing && (
          <span className="sb-comment-tools">
            <button className="sb-link" onClick={() => { setText(c.body); setEditing(true) }}>수정</button>
            <button className="sb-link" onClick={() => onDelete(c.id)} title="댓글 삭제">삭제</button>
          </span>
        )}
      </div>
      {editing ? (
        <div className="sb-comment-new">
          <textarea rows={3} value={text} maxLength={2000} autoFocus
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); if (e.key === 'Escape') setEditing(false) }} />
          <span className="sb-comment-edit-actions">
            <button className="sb-btn sb-btn-sm" onClick={() => setEditing(false)} disabled={busy}>취소</button>
            <button className="sb-btn sb-btn-primary sb-btn-sm" onClick={save} disabled={busy || !text.trim()}>저장</button>
          </span>
        </div>
      ) : <div className="sb-comment-body">{c.body}</div>}
      {isFeedback && c.checked_at && <div className="sb-comment-checked">✓ 보드 주인이 확인함</div>}
    </div>
  )
}

// thread: { comments, userId, ownerId, onAdd, onDelete, onEdit, onCheck }
export default function Comments({ thread }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    try { await thread.onAdd(body); setText('') } finally { setBusy(false) }
  }
  return (
    <div className="sb-comments">
      {thread.comments.map(c => <Comment key={c.id} c={c} thread={thread} />)}
      <div className="sb-comment-new">
        <textarea rows={2} value={text} maxLength={2000} placeholder="댓글 달기 (⌘↵ 등록)"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }} />
        <button className="sb-btn sb-btn-primary sb-btn-sm" onClick={submit} disabled={busy || !text.trim()}>등록</button>
      </div>
    </div>
  )
}
