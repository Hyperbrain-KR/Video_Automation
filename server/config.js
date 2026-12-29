// 서버 공통 설정 — 환경변수, Supabase 연결, app_config 표 읽기·쓰기
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

export const MODEL = globalThis.process?.env?.CLAUDE_MODEL || 'claude-sonnet-4-6'

// ── Supabase (service role — RLS 우회) ───────────────────
export const supabase = (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  : null

export const ALLOWED_EMAILS = process.env.ALLOWED_EMAILS
  ? process.env.ALLOWED_EMAILS.split(',').map(e => e.trim().toLowerCase())
  : []

export async function dbGetConfig(key) {
  if (!supabase) return null
  const { data } = await supabase.from('app_config').select('value').eq('key', key).single()
  return data?.value ?? null
}

export async function dbSetConfig(key, value) {
  if (!supabase) return
  await supabase.from('app_config').upsert({ key, value, updated_at: new Date().toISOString() })
}
