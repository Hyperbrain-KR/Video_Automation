import { Router } from 'express'
import '../config.js'

const router = Router()

// ── 다운로드 프록시 ───────────────────────────────────────
// 링크 클릭으로 호출돼 인증 헤더를 붙일 수 없으므로, 받아올 수 있는 주소를 생성 결과 CDN 으로 제한한다.
const DOWNLOAD_ALLOWED_HOSTS = (process.env.DOWNLOAD_ALLOWED_HOSTS ?? 'd8j0ntlcm91z4.cloudfront.net')
  .split(',').map(h => h.trim().toLowerCase()).filter(Boolean)

router.get('/api/download', async (req, res) => {
  const { url, filename: reqFilename } = req.query
  if (typeof url !== 'string' || !url) return res.status(400).json({ error: 'url 필요' })
  let target
  try { target = new URL(url) } catch { return res.status(400).json({ error: '잘못된 url' }) }
  if (target.protocol !== 'https:' || !DOWNLOAD_ALLOWED_HOSTS.includes(target.hostname.toLowerCase())) {
    return res.status(403).json({ error: '허용되지 않은 다운로드 주소' })
  }
  try {
    const upstream = await fetch(target, { redirect: 'error' })
    if (!upstream.ok) return res.status(502).json({ error: `원본 응답 오류 (${upstream.status})` })
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
    const rawName = (typeof reqFilename === 'string' && reqFilename) || target.pathname.split('/').pop() || 'download'
    const filename = rawName.replace(/["\\\r\n]/g, '')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.setHeader('Content-Type', contentType)
    // 크기를 알려 줘야 데스크톱 앱이 진행률(%)을 보여 줄 수 있다
    const length = upstream.headers.get('content-length')
    if (length && /^\d+$/.test(length)) res.setHeader('Content-Length', length)
    const { Readable } = await import('stream')
    Readable.fromWeb(upstream.body).pipe(res)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
