// 계정에 저장하는 기록(제품 이미지 목록·엘리먼트·폴더·프로젝트별 크레딧)을
// 처음 동기화할 때 서버 값과 이 브라우저 값을 합친다. 겹치면 서버 값이 이긴다.

const unionBy = (key, server = [], local = []) => {
  const seen = new Set(server.map(x => x?.[key]))
  return [...server, ...local.filter(x => !seen.has(x?.[key]))]
}

const MERGERS = {
  assets: (s, l) => unionBy('id', s, l),
  elements: (s, l) => unionBy('name', s, l),
  folders: (s, l) => ({
    folders: unionBy('id', s?.folders, l?.folders),
    assignments: { ...(l?.assignments ?? {}), ...(s?.assignments ?? {}) },
  }),
  projectCredits: (s, l) => ({ ...(l ?? {}), ...(s ?? {}) }),
}

export const SETTING_NAMES = Object.keys(MERGERS)

export function isEmptySetting(v) {
  if (v == null) return true
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'object') {
    if ('folders' in v || 'assignments' in v) return !(v.folders?.length) && !Object.keys(v.assignments ?? {}).length
    return Object.keys(v).length === 0
  }
  return false
}

export function mergeSetting(name, server, local) {
  if (isEmptySetting(local)) return server
  if (isEmptySetting(server)) return local
  return MERGERS[name](server, local)
}

// 처음 동기화: 이 브라우저에 있던 값을 서버 값에 합친다. 이후로는 서버 값을 그대로 쓴다.
// 반환: { next: 서버에 둘 전체 값, changed: 서버에 올려야 하는지 }
export function planInitialSync(server = {}, local = {}, firstTime) {
  const next = { ...server }
  let changed = false
  if (firstTime) {
    for (const name of SETTING_NAMES) {
      const merged = mergeSetting(name, server[name], local[name])
      if (merged !== undefined && JSON.stringify(merged) !== JSON.stringify(server[name])) {
        next[name] = merged
        changed = true
      }
    }
  }
  return { next, changed }
}
