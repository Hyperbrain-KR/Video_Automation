import { supabase } from './supabase'
import { flushSettings } from './userSettings'

// 구글 로그인. 웹에서는 그 자리에서 구글로 이동하고,
// 데스크톱 앱(desktop/)에서는 구글이 앱 안 로그인을 막으므로 기본 브라우저에서 로그인한 뒤 앱으로 돌아온다.
// 매번 구글 계정 선택 창을 띄운다 — 다른 계정으로 잘못 로그인했을 때 그 계정이 자동으로 다시 잡히지 않게.
const QUERY = { prompt: 'select_account' }

export async function googleLogin(redirectTo) {
  const desktop = window.canvasDesktop
  if (!desktop) {
    return supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: QUERY } })
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: await desktop.beginLogin(), skipBrowserRedirect: true, queryParams: QUERY },
  })
  if (error) throw error
  await desktop.openLogin(data.url)
}

// 계정마다 다른 브라우저 기록 — 다른 계정으로 로그인했을 때 섞이지 않게 로그아웃 때 비운다.
// (계정에 저장된 기록은 다음 로그인 때 다시 받아온다)
const ACCOUNT_LOCAL_KEYS = ['canvas-active-project', 'canvas-folders', 'canvas-project-credits']

export async function signOutAndReset() {
  // 폴더·크레딧은 계정에 안전하게 올라간 경우에만 지운다 (못 올렸으면 이 브라우저 기록을 지키도록 남김)
  const saved = await flushSettings()
  const keys = saved ? ACCOUNT_LOCAL_KEYS : ['canvas-active-project']
  for (const k of keys) {
    try { localStorage.removeItem(k) } catch { /* noop */ }
  }
  await supabase.auth.signOut().catch(() => {})
  // 캔버스·노드 상태가 메모리에 남지 않도록 처음부터 다시 연다
  window.location.replace(window.location.pathname)
}
