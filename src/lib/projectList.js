// 프로젝트 목록·폴더·씬 상태 계산 (화면과 무관한 순수 함수 — tests/projectList.test.js)

// 씬 카드의 상태 점: 비디오가 끝났으면 완료, 아니면 진행 중 > 오류 > 이미지 완료 순으로 본다
export function sceneStatus(imgStatus, vidStatus) {
  if (vidStatus === 'done') return 'done'
  if (imgStatus === 'generating' || vidStatus === 'generating') return 'generating'
  if (imgStatus === 'loading'    || vidStatus === 'loading')    return 'loading'
  if (imgStatus === 'error'      || vidStatus === 'error')      return 'error'
  if (imgStatus === 'auth_error' || vidStatus === 'auth_error') return 'auth_error'
  if (imgStatus === 'done') return 'done'
  return 'idle'
}

// ── 폴더 ─────────────────────────────────────────────────────────────
export function buildFolderTree(folders, parentId = null) {
  return folders
    .filter(f => (f.parentId ?? null) === parentId)
    .sort((a, b) => b.name.localeCompare(a.name, 'ko', { numeric: true }))
    .map(f => ({ ...f, children: buildFolderTree(folders, f.id) }))
}

export function getFolderDepth(folderId, folders) {
  let depth = 1, curr = folders.find(f => f.id === folderId)
  while (curr?.parentId) { curr = folders.find(f => f.id === curr.parentId); depth++ }
  return depth
}

export function maxSubtreeDepth(folderId, folders) {
  const children = folders.filter(f => f.parentId === folderId)
  if (children.length === 0) return 1
  return 1 + Math.max(...children.map(c => maxSubtreeDepth(c.id, folders)))
}

export function subtreeIds(folderId, folders) {
  const ids = new Set([folderId])
  const queue = [folderId]
  while (queue.length) {
    const cur = queue.shift()
    for (const f of folders) if (f.parentId === cur) { ids.add(f.id); queue.push(f.id) }
  }
  return ids
}

// ── 날짜별 묶기: 오늘 / 어제 / 이번 주 / 그 이전은 월별 ──────────────────
export function groupByDate(projects, now = new Date()) {
  const todayStart     = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayStart = new Date(todayStart.getTime() - 86400000)
  const weekStart      = new Date(todayStart.getTime() - 6 * 86400000)
  const ORDER = ['오늘', '어제', '이번 주']
  const grouped = {}

  for (const p of projects) {
    const d    = new Date(p.updatedAt)
    const pDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    let key
    if      (pDay >= todayStart)     key = '오늘'
    else if (pDay >= yesterdayStart) key = '어제'
    else if (pDay >= weekStart)      key = '이번 주'
    else {
      const showYear = d.getFullYear() !== now.getFullYear()
      key = d.toLocaleDateString('ko-KR', { ...(showYear ? { year: 'numeric' } : {}), month: 'long' })
    }
    if (!grouped[key]) grouped[key] = []
    grouped[key].push(p)
  }

  const result = []
  for (const k of ORDER) if (grouped[k]) result.push({ label: k, projects: grouped[k] })
  for (const k of Object.keys(grouped)) {
    if (!ORDER.includes(k)) result.push({ label: k, projects: grouped[k] })
  }
  return result
}
