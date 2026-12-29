// Higgsfield 토큰 보관·자동 갱신
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { dbGetConfig, dbSetConfig, supabase } from './config.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ENV_PATH = path.join(__dirname, '.env')

export const OAUTH_CLIENT_ID = 'HLFkiErFzYPuRQxm'

export function updateEnvKey(key, value) {
  // 로컬 .env 파일 업데이트 (개발 환경)
  if (fs.existsSync(ENV_PATH)) {
    let content = fs.readFileSync(ENV_PATH, 'utf8')
    const re = new RegExp(`^${key}=.*$`, 'm')
    if (re.test(content)) content = content.replace(re, `${key}=${value}`)
    else content += `\n${key}=${value}`
    fs.writeFileSync(ENV_PATH, content)
  }
  process.env[key] = value
  // Supabase에도 저장 (프로덕션 재시작 대비)
  dbSetConfig(key, value).catch(e => console.warn('[config] Supabase 저장 실패:', e))
}

export async function loadTokensFromSupabase() {
  if (!supabase) return
  const [apiKey, refreshToken] = await Promise.all([
    dbGetConfig('HIGGSFIELD_API_KEY'),
    dbGetConfig('HIGGSFIELD_REFRESH_TOKEN'),
  ])
  if (apiKey) process.env.HIGGSFIELD_API_KEY = apiKey
  if (refreshToken) process.env.HIGGSFIELD_REFRESH_TOKEN = refreshToken
  if (apiKey || refreshToken) console.log('[config] Supabase에서 Higgsfield 토큰 로드 완료')
}

export async function refreshHiggsfieldToken() {
  const rt = process.env.HIGGSFIELD_REFRESH_TOKEN
  if (!rt) return false
  try {
    const r = await fetch('https://mcp.higgsfield.ai/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: rt, client_id: OAUTH_CLIENT_ID }),
    })
    const t = await r.json()
    if (!t.access_token) return false
    updateEnvKey('HIGGSFIELD_API_KEY', t.access_token)
    if (t.refresh_token) updateEnvKey('HIGGSFIELD_REFRESH_TOKEN', t.refresh_token)
    console.log('[oauth] Higgsfield 토큰 자동 갱신 완료')
    return true
  } catch { return false }
}
