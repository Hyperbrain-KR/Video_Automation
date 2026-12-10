import { supabase } from './supabase'
import { SETTING_NAMES, planInitialSync } from './settingsMerge'

// 브라우저마다 따로 있던 기록을 계정(Supabase user_settings 표)에 저장한다.
// → 데스크톱 앱·다른 컴퓨터·다른 브라우저에서도 같은 제품 이미지 목록·폴더가 보인다.
// localStorage 는 바로 읽기 위한 사본으로 계속 쓰고, 값이 바뀔 때마다 서버에 올린다.
// 표가 없거나 서버가 안 되면 예전처럼 이 브라우저 안에서만 동작한다.

const TABLE = 'user_settings'
const LS_KEY = {
  assets: uid => `canvas-global-assets-${uid}`,
  folders: () => 'canvas-folders',
  projectCredits: () => 'canvas-project-credits',
}
const syncedFlag = uid => `canvas-settings-synced-${uid}`

let currentUid = null
let enabled = false
let syncPromise = null
const lastPushed = {}
const timers = {}

function readLocal(name, uid) {
  try {
    const raw = localStorage.getItem(LS_KEY[name](uid))
    return raw == null ? undefined : JSON.parse(raw)
  } catch { return undefined }
}
function writeLocal(name, uid, value) {
  try { localStorage.setItem(LS_KEY[name](uid), JSON.stringify(value)) } catch { /* 저장 불가 환경 */ }
}

async function doSync(uid) {
  const { data, error } = await supabase.from(TABLE).select('data').eq('user_id', uid).maybeSingle()
  if (error) { console.warn('[settings] 서버 기록을 못 읽어 이 브라우저 기록만 사용:', error.message); return }

  const server = data?.data ?? {}
  const local = Object.fromEntries(SETTING_NAMES.map(n => [n, readLocal(n, uid)]))
  const firstTime = !localStorage.getItem(syncedFlag(uid))
  const { next, changed } = planInitialSync(server, local, firstTime)

  for (const name of SETTING_NAMES) {
    if (next[name] !== undefined) writeLocal(name, uid, next[name])
    lastPushed[name] = JSON.stringify(next[name])
  }
  if (changed) {
    const { error: e2 } = await supabase.from(TABLE).upsert({ user_id: uid, data: next, updated_at: new Date().toISOString() })
    if (e2) { console.warn('[settings] 첫 업로드 실패:', e2.message); return }
  }
  try { localStorage.setItem(syncedFlag(uid), new Date().toISOString()) } catch { /* noop */ }
  currentUid = uid
  enabled = true
}

// 로그인 직후 한 번: 서버 기록을 받아 localStorage 에 채운다 (화면이 읽기 전에)
export function syncUserSettings(user) {
  if (!user?.id) return Promise.resolve()
  if (syncPromise && currentUid === user.id) return syncPromise
  if (currentUid !== user.id) { enabled = false; currentUid = user.id }
  syncPromise = doSync(user.id).catch(e => console.warn('[settings] 동기화 실패:', e?.message ?? e))
  return syncPromise
}

// localStorage 에 저장한 뒤 호출 — 잠시 모았다가 서버에 올린다
export function pushSetting(name) {
  if (!enabled || !currentUid || !LS_KEY[name]) return
  clearTimeout(timers[name])
  timers[name] = setTimeout(() => { delete timers[name]; track(upload(name, currentUid)) }, 800)
}

const pending = new Set()
let uploadFailed = false
function track(p) {
  pending.add(p)
  p.finally(() => pending.delete(p))
}

async function upload(name, uid) {
  const value = readLocal(name, uid)
  const json = JSON.stringify(value)
  if (json === lastPushed[name]) return
  // 다른 기기에서 바꾼 다른 항목을 덮어쓰지 않도록 이 항목만 바꿔 저장
  const { data, error } = await supabase.from(TABLE).select('data').eq('user_id', uid).maybeSingle()
  const { error: e2 } = error ? { error } : await supabase.from(TABLE).upsert({
    user_id: uid, data: { ...(data?.data ?? {}), [name]: value }, updated_at: new Date().toISOString(),
  })
  if (e2) { uploadFailed = true; console.warn('[settings] 저장 실패:', e2.message); return }
  uploadFailed = false
  lastPushed[name] = json
}

// 로그아웃 직전: 모아 둔 저장을 바로 올리고 끝날 때까지 기다린다.
// 반환: 이 계정 기록이 서버에 안전하게 있는지 (false 면 브라우저 기록을 지우면 안 됨)
export async function flushSettings() {
  if (!enabled) return false
  for (const name of Object.keys(timers)) {
    clearTimeout(timers[name]); delete timers[name]
    track(upload(name, currentUid))
  }
  await Promise.allSettled([...pending])
  return !uploadFailed
}
