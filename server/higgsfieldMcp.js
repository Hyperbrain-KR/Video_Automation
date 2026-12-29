import { refreshHiggsfieldToken } from './higgsfieldAuth.js'
import { createElementResolver } from './higgsfieldElements.js'

// ── Higgsfield MCP 헬퍼 ───────────────────────────────────
export async function listHiggsfieldTools() {
  const res = await fetch('https://mcp.higgsfield.ai/mcp', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.HIGGSFIELD_API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: Date.now() }),
  })
  const text = await res.text()
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: ')) continue
    try {
      const data = JSON.parse(line.slice(6))
      if (data.result) return data.result.tools ?? []
    } catch {}
  }
  return []
}

export async function callHiggsfieldMCP(toolName, args, timeoutMs = 180_000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let res
  try {
    res = await fetch('https://mcp.higgsfield.ai/mcp', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.HIGGSFIELD_API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        params: { name: toolName, arguments: args },
        id: Date.now(),
      }),
      signal: controller.signal,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`Higgsfield MCP 타임아웃 (${timeoutMs / 1000}s): ${toolName}`)
    throw e
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 401) {
    const refreshed = await refreshHiggsfieldToken()
    if (refreshed) return callHiggsfieldMCP(toolName, args, timeoutMs)
    throw new Error('Higgsfield 인증 실패 — /auth/higgsfield/start 에서 재로그인 필요')
  }
  if (!res.ok) throw new Error(`Higgsfield MCP HTTP ${res.status}: ${toolName}`)

  const text = await res.text()
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: ')) continue
    try {
      const data = JSON.parse(line.slice(6))
      if (data.error) throw new Error(data.error.message || JSON.stringify(data.error))
      if (data.result) return data.result
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
    }
  }
  throw new Error('Higgsfield MCP 응답 파싱 실패')
}

// 엘리먼트 목록 캐시를 라우트들이 같이 쓰도록 여기서 한 번만 만든다
export const { loadAllElements, resolveElementMentions, createElement } = createElementResolver((tool, args) => callHiggsfieldMCP(tool, args, 20_000))
