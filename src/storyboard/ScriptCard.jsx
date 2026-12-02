import { useState } from 'react'
import AutoText from './AutoText'
import Comments, { CommentToggle, FeedbackBadge } from './Comments'

// 시나리오 카드 밑 — 영상 전체 스크립트를 길게 적어두는 칸
export default function ScriptCard({ value, canEdit, onChange, thread }) {
  const [showComments, setShowComments] = useState(false)
  return (
    <article className="sb-scenario sb-script" aria-label="스크립트">
      <div className="sb-frame-top"><span className="sb-frame-no">스크립트</span><FeedbackBadge comments={thread.comments} ownerId={thread.ownerId} onClick={() => setShowComments(true)} /></div>
      <div className="sb-script-body">
        {canEdit || value?.trim()
          ? <AutoText className="sb-script-input" value={value} readOnly={!canEdit} onChange={onChange}
              placeholder="영상 전체 스크립트를 적어주세요" />
          : <div className="sb-scn-empty">—</div>}
      </div>
      <CommentToggle comments={thread.comments} open={showComments} onToggle={() => setShowComments(v => !v)} />
      {showComments && <Comments thread={thread} />}
    </article>
  )
}
