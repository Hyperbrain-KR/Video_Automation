import { Router } from 'express'
import Anthropic from '@anthropic-ai/sdk'
import { MODEL } from '../config.js'
import { accumulateUsage, readUsage } from '../claudeUsage.js'

const router = Router()
const anthropic = new Anthropic({ apiKey: globalThis.process?.env?.ANTHROPIC_API_KEY })

// ── Claude: 프롬프트 생성 ──────────────────────────────────
router.post('/api/claude/generate', async (req, res) => {
  const { systemPrompt, userMessage, maxTokens = 1500, projectId, images } = req.body
  if (!systemPrompt || !userMessage) {
    return res.status(400).json({ error: 'systemPrompt와 userMessage가 필요합니다' })
  }
  try {
    const userContent = images?.length
      ? [
          ...images.map(({ data, mediaType }) => ({
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data },
          })),
          { type: 'text', text: userMessage },
        ]
      : userMessage
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: userContent }],
    })
    const text = message.content[0]?.text ?? ''

    const u = message.usage
    const hit  = u?.cache_read_input_tokens   ?? 0
    const miss = u?.cache_creation_input_tokens ?? 0
    const callCost = accumulateUsage(projectId, u)
    console.log(
      `[claude] ${hit > 0 ? '✅ 캐시 히트' : '🔄 캐시 생성'} | ` +
      `입력 ${u?.input_tokens ?? '?'} tok | 캐시 읽기 ${hit} | 캐시 생성 ${miss} | ` +
      `비용 $${callCost.toFixed(5)} (프로젝트: ${projectId ?? 'none'})`
    )

    res.json({ text })
  } catch (err) {
    console.error('[claude] 오류:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ── Claude 사용량 조회 ─────────────────────────────────────
router.get('/api/usage/claude', (req, res) => {
  const { projectId } = req.query
  const all = readUsage()
  if (projectId) {
    const entry = all[projectId] ?? { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, cost: 0 }
    return res.json(entry)
  }
  res.json(all)
})

export default router
