import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { dbSetConfig, supabase } from './config.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ── Claude 사용량 누적 ─────────────────────────────────────
// In-memory cache loaded from Supabase at startup; writes are async (non-blocking).
// Falls back to local usage.json when Supabase is unavailable (local dev).
const USAGE_PATH = path.join(__dirname, 'usage.json')
let _usageCache = null

export async function loadUsageCache() {
  if (supabase) {
    const { data } = await supabase.from('app_config').select('value').eq('key', 'claude_usage').single()
    if (data?.value) { _usageCache = JSON.parse(data.value); return }
  }
  try { _usageCache = JSON.parse(fs.readFileSync(USAGE_PATH, 'utf8')) } catch { _usageCache = {} }
}

export function readUsage() {
  return _usageCache ?? {}
}

function writeUsage(data) {
  _usageCache = data
  // Persist to Supabase asynchronously (non-blocking)
  dbSetConfig('claude_usage', JSON.stringify(data))
    .catch(e => console.warn('[usage] Supabase 저장 실패:', e))
  // Also write local file as fallback
  try { fs.writeFileSync(USAGE_PATH, JSON.stringify(data, null, 2)) } catch {}
}

export function accumulateUsage(projectId, u) {
  const pid = projectId || '__default__'
  // claude-sonnet-4-6 pricing (USD per token)
  const INPUT_PRICE     = 3    / 1_000_000
  const OUTPUT_PRICE    = 15   / 1_000_000
  const CACHE_READ      = 0.30 / 1_000_000
  const CACHE_WRITE     = 3.75 / 1_000_000
  const inp  = u?.input_tokens              ?? 0
  const out  = u?.output_tokens             ?? 0
  const cr   = u?.cache_read_input_tokens   ?? 0
  const cw   = u?.cache_creation_input_tokens ?? 0
  const cost = inp * INPUT_PRICE + out * OUTPUT_PRICE + cr * CACHE_READ + cw * CACHE_WRITE

  const all = readUsage()
  const cur = all[pid] ?? { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, cost: 0 }
  all[pid] = {
    inputTokens:      cur.inputTokens      + inp,
    outputTokens:     cur.outputTokens     + out,
    cacheReadTokens:  cur.cacheReadTokens  + cr,
    cacheWriteTokens: cur.cacheWriteTokens + cw,
    cost:             parseFloat((cur.cost + cost).toFixed(6)),
  }
  writeUsage(all)
  return cost
}
