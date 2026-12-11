// 여러 창(브라우저 탭·데스크톱 앱)에서 같은 프로젝트를 열었을 때 서로 덮어쓰지 않기 위한 버전 비교

// 이 창이 불러온 뒤 다른 창이 먼저 저장해서 저장을 멈춘 경우
export class ProjectConflictError extends Error {
  constructor(projectId) {
    super('다른 창에서 이 프로젝트를 먼저 저장했습니다')
    this.name = 'ProjectConflictError'
    this.projectId = projectId
  }
}

// updated_at 두 값이 같은 시각인지 — 서버는 "+00:00", 브라우저는 "Z" 형식이라 글자 대신 시각으로 비교
export function sameVersion(a, b) {
  if (a === b) return true
  if (!a || !b) return false
  const ta = Date.parse(a), tb = Date.parse(b)
  return Number.isFinite(ta) && ta === tb
}
