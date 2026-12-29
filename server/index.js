import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import fs from 'fs'
import { ALLOWED_EMAILS, MODEL, supabase } from './config.js'
import { requireLogin } from './auth.js'
import { loadTokensFromSupabase } from './higgsfieldAuth.js'
import { loadUsageCache } from './claudeUsage.js'
import { startOrphanSweep } from './storageCleanup.js'
import higgsfieldOAuthRoutes from './routes/higgsfieldOAuth.js'
import claudeRoutes from './routes/claude.js'
import higgsfieldInfoRoutes from './routes/higgsfieldInfo.js'
import higgsfieldGenerateRoutes from './routes/higgsfieldGenerate.js'
import higgsfieldMediaRoutes from './routes/higgsfieldMedia.js'
import downloadRoutes from './routes/download.js'

const CHANGELOG = JSON.parse(fs.readFileSync(new URL('./changelog.json', import.meta.url), 'utf8'))

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' }))

// 아래에 등록하는 /api 주소는 모두 로그인 확인을 거친다 — 이 줄보다 위로 옮기지 말 것
app.use('/api', requireLogin)

// ── Health ────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', model: MODEL }))

// ── 이메일 허용 목록 체크 ──────────────────────────────────
app.post('/api/auth/check', (req, res) => {
  if (!ALLOWED_EMAILS.length) return res.json({ allowed: true })
  const email = req.body.email?.toLowerCase()
  res.json({ allowed: !!email && ALLOWED_EMAILS.includes(email) })
})

// ── 버전 / 업데이트 내역 ──────────────────────────────────
const SERVER_START_TIME = new Date().toISOString()

app.get('/api/version', (_, res) => res.json({ startTime: SERVER_START_TIME, changelog: CHANGELOG }))

app.use(higgsfieldOAuthRoutes)
app.use(claudeRoutes)
app.use(higgsfieldInfoRoutes)
app.use(higgsfieldGenerateRoutes)
app.use(higgsfieldMediaRoutes)
app.use(downloadRoutes)

const PORT = process.env.PORT || 3002

Promise.all([loadTokensFromSupabase(), loadUsageCache()]).finally(() => {
  app.listen(PORT, () => {
    console.log(`\n🎨 Canvas 서버 시작: http://localhost:${PORT}`)
    console.log(`   Claude 모델: ${MODEL}`)
    console.log(`   API 키: ${process.env.ANTHROPIC_API_KEY ? '✓ 설정됨' : '✗ 미설정 (.env 파일 확인 필요)'}`)
    console.log(`   Supabase: ${supabase ? '✓ 연결됨' : '✗ 미설정 (토큰 영속성 없음)'}`)
    startOrphanSweep(supabase)
  })
})
