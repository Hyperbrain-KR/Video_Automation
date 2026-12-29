import { ALLOWED_EMAILS, supabase } from './config.js'

// ── API 인증 ─────────────────────────────────────────────
// 로그인 토큰(Supabase JWT)으로 사용자를 확인하고, 허용 이메일 목록도 서버에서 검사한다.
const _verifiedTokens = new Map() // token -> { email, expires }

// 토큰이 진짜로 무효면 null, Supabase 호출 자체가 실패했으면 예외 — 둘을 구분해야 일시 장애를 로그아웃으로 오인하지 않는다
async function verifyLoginToken(token) {
  const cached = _verifiedTokens.get(token)
  if (cached && cached.expires > Date.now()) return cached.email
  const { data, error } = await supabase.auth.getUser(token)
  if (error && ![400, 401, 403].includes(error.status)) {
    throw new Error(`로그인 확인 실패: ${error.message}`)
  }
  const email = error ? null : data?.user?.email?.toLowerCase() ?? null
  if (!email) return null
  if (_verifiedTokens.size > 500) _verifiedTokens.clear()
  _verifiedTokens.set(token, { email, expires: Date.now() + 60 * 1000 })
  return email
}

// /api 전체에 거는 로그인 확인
export async function requireLogin(req, res, next) {
  if (req.path === '/version' || req.path === '/download' || req.path === '/auth/check') return next()

  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (token && supabase) {
    let email
    try {
      email = await verifyLoginToken(token)
    } catch (err) {
      console.warn('[auth]', err.message)
      return res.status(503).json({ error: '로그인 확인 서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해주세요.' })
    }
    const allowed = email && (!ALLOWED_EMAILS.length || ALLOWED_EMAILS.includes(email))
    if (allowed) {
      req.userEmail = email
      return next()
    }
    if (email) {
      console.warn(`[auth] 서버 ALLOWED_EMAILS 에 없는 계정: ${email}`)
      return res.status(403).json({ error: '이 계정은 사용 권한이 없습니다. 관리자에게 문의해주세요.', code: 'NOT_ALLOWED' })
    }
  }

  res.status(401).json({ error: '로그인이 만료됐습니다. 페이지를 새로고침한 뒤 다시 시도해주세요.', code: 'LOGIN_REQUIRED' })
}
