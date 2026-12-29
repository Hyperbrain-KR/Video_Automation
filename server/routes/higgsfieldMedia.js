// 참조 이미지 업로드와 엘리먼트 등록
import { Router } from 'express'
import { decodeImage, uploadImage } from '../higgsfieldUpload.js'
import { blockMessage } from '../higgsfieldBlock.js'
import { extractMediaId } from '../higgsfieldResult.js'
import { callHiggsfieldMCP, createElement } from '../higgsfieldMcp.js'

const router = Router()

// ── Higgsfield: 레퍼런스 이미지 업로드/임포트 ──────────────
router.post('/api/higgsfield/upload-reference', async (req, res) => {
  const { url, fileBase64, filename, contentType } = req.body
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  if (!url && !fileBase64) return res.status(400).json({ error: 'url 또는 fileBase64 필요' })

  const t0 = Date.now()
  const ts = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`

  try {
    let mediaId

    if (url) {
      console.log(`[upload-ref] ① media_import_url 호출 중... (url: ${url.slice(0, 60)})`)
      const importResult = await callHiggsfieldMCP('media_import_url', { url, type: 'image' })
      const importText = importResult.content?.[0]?.text ?? ''
      const importLower = importText.toLowerCase()
      if (importLower.includes('violates') || importLower.includes('guidelines') || importLower.includes('not allowed')) {
        throw new Error('이미지가 Higgsfield 콘텐츠 정책에 위반되어 사용할 수 없습니다. 다른 이미지를 사용해보세요.')
      }
      const importOk = !importResult.isError && !importLower.includes('something went wrong')
      if (importOk) {
        mediaId = extractMediaId(importResult)
        console.log(`[upload-ref] ② mediaId 획득: ${mediaId} (${ts()})`)
      } else {
        console.warn(`[upload-ref] URL import 실패 (${importText.slice(0, 80)}), 직접 다운로드 후 업로드로 fallback... (${ts()})`)
        const imgRes = await fetch(url)
        if (!imgRes.ok) throw new Error(`이미지 다운로드 실패: ${imgRes.status}`)
        const imgBuf = Buffer.from(await imgRes.arrayBuffer())
        const rawType = imgRes.headers.get('content-type') || 'image/jpeg'
        const imgContentType = rawType.split(';')[0].trim()
        mediaId = await uploadImage(callHiggsfieldMCP, imgBuf, imgContentType)
        await new Promise(r => setTimeout(r, 1500))
        console.log(`[upload-ref] ② fallback 업로드 완료, mediaId: ${mediaId} (${ts()})`)
      }
    } else {
      const image = decodeImage(fileBase64, contentType)
      console.log(`[upload-ref] ① 업로드 중... (${filename}, ${image.contentType}, ${image.buffer.length} bytes)`)
      mediaId = await uploadImage(callHiggsfieldMCP, image.buffer, image.contentType)
      console.log(`[upload-ref] ② 업로드 완료, mediaId: ${mediaId} (${ts()})`)
    }

    if (!mediaId) throw new Error('mediaId 획득 실패')

    console.log(`[upload-ref] ⑤ media_confirm 호출 중... (mediaId: ${mediaId})`)
    let confirmResult
    for (let attempt = 1; attempt <= 4; attempt++) {
      confirmResult = await callHiggsfieldMCP('media_confirm', { type: 'image', media_id: mediaId })
      const confirmText = confirmResult.content?.[0]?.text ?? ''
      console.log(`[upload-ref] confirm 시도 ${attempt} (${ts()}):`, confirmText.slice(0, 100))
      if (!confirmResult.isError && !confirmText.toLowerCase().includes('something went wrong')) break
      if (attempt < 4) {
        console.warn(`[upload-ref] confirm 실패, ${attempt * 2000}ms 후 재시도...`)
        await new Promise(r => setTimeout(r, attempt * 2000))
      }
    }
    const finalConfirmText = confirmResult.content?.[0]?.text ?? ''
    if (confirmResult.isError || finalConfirmText.toLowerCase().includes('something went wrong')) {
      const errText = confirmResult.content?.map(c => c.text).join(' ') ?? 'confirm 실패'
      throw new Error(`media_confirm 실패: ${errText}`)
    }

    if (confirmResult.structuredContent?.results?.[0]?.status === 'nsfw') {
      console.warn(`[upload-ref] nsfw 로 분류된 이미지: ${mediaId} (${ts()})`)
      return res.status(422).json({ error: blockMessage('IMAGE_NSFW'), code: 'IMAGE_NSFW' })
    }

    console.log(`[upload-ref] 완료 → mediaId: ${mediaId} (총 ${ts()})`)
    res.json({ mediaId })
  } catch (err) {
    console.error(`[upload-ref] 실패 (${ts()}):`, err.message)
    res.status(500).json({ error: err.message })
  }
})

// ── Higgsfield: Element 등록 (업로드 → manage_reference_elements create) ──
router.post('/api/higgsfield/register-element', async (req, res) => {
  const { fileBase64, filename, contentType, imageUrl, name, category = 'auto' } = req.body
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  if (!imageUrl && !fileBase64) return res.status(400).json({ error: 'imageUrl 또는 fileBase64 필요' })

  const t0 = Date.now()
  const ts = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`

  try {
    let mediaId

    if (imageUrl) {
      console.log(`[register-elem] ① media_import_url 호출... (${imageUrl.slice(0, 60)})`)
      const importResult = await callHiggsfieldMCP('media_import_url', { url: imageUrl, type: 'image' })
      const importText = importResult.content?.[0]?.text ?? ''
      const importLower = importText.toLowerCase()
      const importOk = !importResult.isError && !importLower.includes('something went wrong') && !importLower.includes('violates')
      if (importOk) {
        mediaId = extractMediaId(importResult)
        console.log(`[register-elem] ② mediaId 획득: ${mediaId} (${ts()})`)
      } else {
        console.warn(`[register-elem] URL import 실패, 직접 다운로드 fallback... (${ts()})`)
        const imgRes = await fetch(imageUrl)
        if (!imgRes.ok) throw new Error(`이미지 다운로드 실패: ${imgRes.status}`)
        const imgBuf = Buffer.from(await imgRes.arrayBuffer())
        const rawType = imgRes.headers.get('content-type') || 'image/jpeg'
        const imgContentType = rawType.split(';')[0].trim()
        mediaId = await uploadImage(callHiggsfieldMCP, imgBuf, imgContentType)
        await new Promise(r => setTimeout(r, 1500))
        console.log(`[register-elem] ② fallback 업로드 완료, mediaId: ${mediaId} (${ts()})`)
      }
    } else {
      const image = decodeImage(fileBase64, contentType)
      console.log(`[register-elem] ① 업로드 중... (${filename}, ${image.contentType})`)
      mediaId = await uploadImage(callHiggsfieldMCP, image.buffer, image.contentType)
      console.log(`[register-elem] ② 업로드 완료, mediaId: ${mediaId} (${ts()})`)
    }

    if (!mediaId) throw new Error('mediaId 획득 실패')

    console.log(`[register-elem] ③ media_confirm... (${mediaId})`)
    let confirmResult
    for (let attempt = 1; attempt <= 4; attempt++) {
      confirmResult = await callHiggsfieldMCP('media_confirm', { type: 'image', media_id: mediaId })
      const confirmText = confirmResult.content?.[0]?.text ?? ''
      console.log(`[register-elem] confirm 시도 ${attempt} (${ts()}):`, confirmText.slice(0, 100))
      if (!confirmResult.isError && !confirmText.toLowerCase().includes('something went wrong')) break
      if (attempt < 4) await new Promise(r => setTimeout(r, attempt * 2000))
    }
    const confirmText = confirmResult.content?.[0]?.text ?? ''
    if (confirmResult.isError || confirmText.toLowerCase().includes('something went wrong')) {
      throw new Error(`media_confirm 실패: ${confirmText}`)
    }

    console.log(`[register-elem] ④ elements_create... (${ts()})`)
    const displayName = (filename || 'element').replace(/\.[^.]+$/, '')
    const element = await createElement({ name, displayName, category, mediaId })
    console.log(`[register-elem] 완료 → @${element.name} (요청한 이름: ${name || '-'}) (${ts()})`)
    const createdCat = element.category || category
    res.json({
      elementId: element.id,
      name: `@${element.name}`,
      category: createdCat.charAt(0).toUpperCase() + createdCat.slice(1),
    })
  } catch (err) {
    console.error(`[register-elem] 실패 (${ts()}):`, err.message)
    res.status(500).json({ error: err.message })
  }
})

export default router
