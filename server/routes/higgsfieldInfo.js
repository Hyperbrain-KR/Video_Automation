// 모델·툴·엘리먼트 목록과 크레딧 조회
import { Router } from 'express'
import { refreshHiggsfieldToken } from '../higgsfieldAuth.js'
import { callHiggsfieldMCP, listHiggsfieldTools, loadAllElements } from '../higgsfieldMcp.js'

const router = Router()

// ── Higgsfield: 모델 목록 조회 (디버그용) ─────────────────
// 쿼리를 그대로 models_explore 인자로 넘긴다 (예: ?page_token=20 으로 다음 페이지)
router.get('/api/higgsfield/models', async (req, res) => {
  try {
    const result = await callHiggsfieldMCP('models_explore', { action: 'list', ...req.query })
    res.json({ raw: result.content?.map(c => c.text).join('\n') })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ── Higgsfield: 사용 가능한 MCP 툴 목록 (디버그) ──────────
router.get('/api/higgsfield/tools', async (req, res) => {
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  try {
    const tools = await listHiggsfieldTools()
    const schema = req.query.tool
      ? tools.find(t => t.name === req.query.tool)
      : null
    if (schema) return res.json(schema)
    res.json({ tools: tools.map(t => ({ name: t.name, description: t.description })) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── Higgsfield: Elements 목록 조회 ────────────────────────
router.get('/api/higgsfield/elements', async (req, res) => {
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  try {
    const items = await loadAllElements({ fresh: true })
    const elements = items.filter(el => el?.name).map(el => {
      const category = el.category || 'auto'
      return {
        name: `@${el.name}`,
        category: category.charAt(0).toUpperCase() + category.slice(1),
        thumbUrl: el.medias?.[0]?.url ?? null,
      }
    })
    res.json({ elements })
  } catch (err) {
    console.error('[higgsfield/elements] 오류:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ── Higgsfield: 크레딧 조회 ────────────────────────────────
router.get('/api/higgsfield/credits', async (req, res) => {
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  try {
    const tools = await listHiggsfieldTools()
    const toolNames = tools.map(t => t.name)
    console.log('[higgsfield/credits] 사용 가능한 툴:', toolNames)

    let result = await callHiggsfieldMCP('balance', {}, 10_000)
    let text = result.content?.[0]?.text ?? ''
    if (text.includes('expired') || text.includes('no longer valid')) {
      const refreshed = await refreshHiggsfieldToken()
      if (refreshed) {
        result = await callHiggsfieldMCP('balance', {}, 10_000)
        text = result.content?.[0]?.text ?? ''
      } else {
        return res.status(401).json({ error: 'Higgsfield 세션 만료 — 재로그인 필요' })
      }
    }
    console.log('[higgsfield/credits] balance 응답:', text)
    const match = text.match(/[\d,]+(\.\d+)?/)
    const credits = match ? parseFloat(match[0].replace(/,/g, '')) : null
    res.json({ credits, raw: text })
  } catch (err) {
    console.error('[higgsfield/credits]', err.message)
    res.status(500).json({ error: err.message })
  }
})

export default router
