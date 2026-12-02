// 보드를 마지막으로 연 시각 — 목록의 '새 댓글' 빨간 점에 쓴다. 이 브라우저에만 저장된다
const KEY = 'sb-board-seen'
const SINCE = 'sb-board-seen-since'

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} }
}

// 이 기능을 처음 쓰는 날 이전 댓글로 모든 보드에 점이 뜨지 않도록 기준 시각을 남긴다
function since() {
  try {
    let s = localStorage.getItem(SINCE)
    if (!s) { s = new Date().toISOString(); localStorage.setItem(SINCE, s) }
    return s
  } catch { return new Date(0).toISOString() }
}

export function markBoardSeen(boardId) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [boardId]: new Date().toISOString() })) } catch { /* 저장 못 해도 동작에는 문제없음 */ }
}

export function lastSeen(boardId) {
  return read()[boardId] ?? since()
}
