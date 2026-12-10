// 프로젝트 폴더 구조와 프로젝트별 크레딧 — localStorage 사본 + 계정 저장(userSettings)
import { pushSetting } from '../../lib/userSettings'

const FOLDER_KEY = 'canvas-folders'
const CREDITS_KEY = 'canvas-project-credits'
export const genFolderId = () => `fld_${Date.now()}`

export function loadCreditsByProject() {
  try {
    const raw = localStorage.getItem(CREDITS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

export function saveCreditsByProject(map) {
  try { localStorage.setItem(CREDITS_KEY, JSON.stringify(map)) } catch { /* noop */ }
  pushSetting('projectCredits')
}

export function loadFolderData() {
  try {
    const raw = localStorage.getItem(FOLDER_KEY)
    return raw ? JSON.parse(raw) : { folders: [], assignments: {} }
  } catch { return { folders: [], assignments: {} } }
}

export function saveFolderData(data) {
  try { localStorage.setItem(FOLDER_KEY, JSON.stringify(data)) } catch { /* noop */ }
  pushSetting('folders')
}
