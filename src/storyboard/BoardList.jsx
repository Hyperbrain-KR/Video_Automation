import { useEffect, useState } from 'react'
import { copyBoard, createBoard, deleteBoard, listBoards, listCommentActivity } from './api'
import { lastSeen } from './seen'
import { openBoard } from './nav'
import ThemeToggle from './ThemeToggle'
import { fetchChangelog, stripTags } from './updates'

// 스토리보드 업데이트 내역 — 캔버스 앱(server/changelog.json)과 따로 관리
function Changelog() {
  const [changelog, setChangelog] = useState(null)
  const [error, setError] = useState('')
  const load = e => { if (e.currentTarget.open && !changelog) fetchChangelog().then(setChangelog).catch(err => setError(err.message)) }
  return (
    <details className="sb-changelog" onToggle={load}>
      <summary>업데이트 내역</summary>
      {error && <div className="sb-changelog-day">{error}</div>}
      {changelog?.map(day => (
        <div key={day.date} className="sb-changelog-day">
          <div className="sb-changelog-date">{day.date}</div>
          <ul>{day.items.map(item => <li key={item}>{stripTags(item)}</li>)}</ul>
        </div>
      ))}
    </details>
  )
}

const when = iso => new Date(iso).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function BoardCard({ board, mine, activity, onDelete, onCopy, copying }) {
  return (
    <div className="sb-card" role="link" tabIndex={0}
      onClick={() => openBoard(board.id)} onKeyDown={e => { if (e.target === e.currentTarget && e.key === 'Enter') openBoard(board.id) }}>
      <div className="sb-card-title">
        {activity?.unseen > 0 && <span className="sb-dot" title={`새 댓글 ${activity.unseen}개`} aria-label={`새 댓글 ${activity.unseen}개`} />}
        {board.title}
      </div>
      <div className="sb-card-meta">
        {board.frames?.length ?? 0}개 프레임 · {when(board.updated_at)}{mine ? '' : ` · ${board.owner_name}`}
      </div>
      {activity?.pending > 0 && <div className="sb-feedback is-pending is-static">⚠ 수정 필요 {activity.pending}</div>}
      <div className="sb-card-actions">
        <button className="sb-card-action" title="이 보드를 복사해 내 스토리보드에 추가" disabled={copying}
          onClick={e => { e.stopPropagation(); onCopy(board) }}>{copying ? '복사 중…' : '복사'}</button>
        {mine && (
          <button className="sb-card-action sb-card-delete" title="보드 삭제"
            onClick={e => { e.stopPropagation(); onDelete(board) }}>삭제</button>
        )}
      </div>
    </div>
  )
}

export default function BoardList({ user }) {
  const [boards, setBoards] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [comments, setComments] = useState([])

  useEffect(() => {
    listBoards().then(setBoards).catch(e => setError(e.message))
    listCommentActivity().then(setComments)
  }, [])

  // 보드별: 주인이 확인 안 한 팀원 댓글 수(수정 필요), 마지막으로 연 뒤 남이 달거나 고친 댓글 수(빨간 점)
  const activityOf = board => {
    const cs = comments.filter(c => c.storyboard_id === board.id)
    const seen = new Date(lastSeen(board.id))
    return {
      pending: cs.filter(c => c.author_id !== board.owner_id && !c.checked_at).length,
      unseen: cs.filter(c => c.author_id !== user.id && new Date(c.edited_at ?? c.created_at) > seen).length,
    }
  }

  const create = async () => {
    setBusy(true)
    try { openBoard((await createBoard(user)).id) } catch (e) { setError(e.message); setBusy(false) }
  }
  const remove = async board => {
    if (!window.confirm(`"${board.title}" 보드를 삭제할까요? 이미지와 댓글도 함께 지워지며 되돌릴 수 없습니다.`)) return
    try {
      await deleteBoard(board)
      setBoards(bs => bs.filter(b => b.id !== board.id))
    } catch (e) { setError(e.message) }
  }

  const [copyingId, setCopyingId] = useState(null)
  const copy = async board => {
    if (copyingId) return
    setCopyingId(board.id); setError('')
    try {
      const { board: made, imagesFailed, commentsFailed } = await copyBoard(board.id, user)
      setBoards(bs => [made, ...bs])
      const missed = [imagesFailed && `이미지 ${imagesFailed}개`, commentsFailed && '댓글'].filter(Boolean)
      if (missed.length) setError(`"${made.title}"을 만들었지만 ${missed.join('과 ')}는 복사하지 못했습니다.`)
    } catch (e) { setError(`복사하지 못했습니다: ${e.message}`) }
    setCopyingId(null)
  }

  const mine = boards?.filter(b => b.owner_id === user.id) ?? []
  const team = boards?.filter(b => b.owner_id !== user.id) ?? []

  return (
    <div className="sb-page">
      <header className="sb-header">
        <div className="sb-brand"><img src="/logo-square.png" alt="" width="22" height="22" /> Storyboard</div>
        <div className="sb-header-actions">
          <ThemeToggle />
          <button className="sb-btn sb-btn-primary" onClick={create} disabled={busy}>+ 새 스토리보드</button>
        </div>
      </header>
      <main className="sb-list">
        {error && <div className="sb-alert" role="alert">⚠ {error}</div>}
        {!boards && !error && <div className="sb-muted">불러오는 중…</div>}
        {boards && (
          <>
            <section>
              <h2>내 스토리보드</h2>
              {mine.length ? <div className="sb-grid">{mine.map(b => <BoardCard key={b.id} board={b} mine activity={activityOf(b)} onDelete={remove} onCopy={copy} copying={copyingId === b.id} />)}</div>
                : <div className="sb-muted">아직 없습니다. 오른쪽 위 "새 스토리보드"로 시작하세요.</div>}
            </section>
            <section>
              <h2>팀 스토리보드 <span className="sb-muted">보기·댓글만 가능</span></h2>
              {team.length ? <div className="sb-grid">{team.map(b => <BoardCard key={b.id} board={b} activity={activityOf(b)} onCopy={copy} copying={copyingId === b.id} />)}</div>
                : <div className="sb-muted">팀원이 만든 보드가 없습니다.</div>}
            </section>
          </>
        )}
        <Changelog />
      </main>
    </div>
  )
}
