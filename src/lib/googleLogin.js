import { supabase } from './supabase'

// 구글 로그인. 웹에서는 그 자리에서 구글로 이동하고,
// 데스크톱 앱(desktop/)에서는 구글이 앱 안 로그인을 막으므로 기본 브라우저에서 로그인한 뒤 앱으로 돌아온다.
export async function googleLogin(redirectTo) {
  const desktop = window.canvasDesktop
  if (!desktop) {
    return supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: await desktop.beginLogin(), skipBrowserRedirect: true },
  })
  if (error) throw error
  await desktop.openLogin(data.url)
}
