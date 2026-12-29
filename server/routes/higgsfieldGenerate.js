// 이미지·비디오 생성 요청과 상태 조회
import { Router } from 'express'
import { truncateKeepingPlaceholders } from '../higgsfieldElements.js'
import { blockCode, blockMessage } from '../higgsfieldBlock.js'
import { extractJobId, extractResultUrl, isHiggsfieldAuthError, isHiggsfieldCreditError, referenceLimitError, toKling45ImageRefs } from '../higgsfieldResult.js'
import { refreshHiggsfieldToken } from '../higgsfieldAuth.js'
import { callHiggsfieldMCP, resolveElementMentions } from '../higgsfieldMcp.js'

const router = Router()

// ── Higgsfield: 이미지 생성 ────────────────────────────────
router.post('/api/higgsfield/image', async (req, res) => {
  const { prompt: rawPrompt, model = 'nano_banana_pro', quality, aspectRatio,
          referenceMediaIds = [], referenceJobIds = [] } = req.body
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  if (!rawPrompt) return res.status(400).json({ error: 'prompt 필요' })

  let prompt, unresolvedElements = []
  try {
    const r = await resolveElementMentions(rawPrompt)
    prompt = r.prompt
    unresolvedElements = r.unresolved
    if (r.resolved.length || r.unresolved.length) console.log(`[higgsfield/image] 엘리먼트 변환: ${r.resolved.join(', ') || '-'} | 못 찾음: ${r.unresolved.join(', ') || '-'}`)
  } catch (err) {
    console.error('[higgsfield/image] 엘리먼트 조회 실패:', err.message)
    return res.status(502).json({ error: `엘리먼트 목록을 불러오지 못해 생성을 중단했습니다: ${err.message}` })
  }

  const isGptImage = model === 'gpt_image_2'
  const supportsResolution = ['nano_banana_2', 'nano_banana_pro', 'nano_banana_2_shots', 'cinematic_studio_2_5', 'marketing_studio_image', 'ms_image', 'flux_2'].includes(model)
  // Nano Banana 계열은 참조 이미지 역할 이름이 image_references (GPT 이미지는 image)
  const refRole = model.startsWith('nano_banana') ? 'image_references' : 'image'
  const useAspect = aspectRatio && aspectRatio !== 'auto'

  const medias = [
    ...referenceMediaIds.map(id => ({ value: id, role: refRole })),
    ...referenceJobIds.map(id => ({ value: id, role: refRole })),
  ]

  const args = {
    params: {
      model,
      prompt,
      ...(useAspect ? { aspect_ratio: aspectRatio } : {}),
      ...(isGptImage && quality ? { quality } : {}),
      ...(quality && supportsResolution ? { resolution: quality } : {}),
      ...(medias.length > 0 ? { medias } : {}),
    },
  }

  console.log('[higgsfield/image] MCP args:', JSON.stringify(args, null, 2))
  const runImage = async () => callHiggsfieldMCP('generate_image', args)
  try {
    let result = await runImage()
    // 인증 오류 시 자동 갱신 후 재시도
    if (result.isError) {
      const msg = result.content?.[0]?.text || ''
      console.error('[higgsfield/image] isError:', msg)
      if (isHiggsfieldAuthError(msg)) {
        const refreshed = await refreshHiggsfieldToken()
        if (refreshed) result = await runImage()
        else return res.status(401).json({ error: 'Higgsfield 토큰 만료 — http://localhost:3002/auth/higgsfield/start 에서 재로그인' })
      } else if (isHiggsfieldCreditError(msg)) {
        return res.status(402).json({ error: 'insufficient credits' })
      } else {
        const code = blockCode(msg)
        return res.status(code ? 422 : 500).json({ error: code ? blockMessage(code) : msg, code })
      }
    }
    if (result.isError) return res.status(500).json({ error: result.content?.[0]?.text || '생성 오류' })
    const jobId = extractJobId(result)
    console.log('[higgsfield/image] jobId:', jobId)
    res.json({ jobId, content: result.content, unresolvedElements })
  } catch (err) {
    console.error('[higgsfield/image]', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ── Higgsfield: 비디오 생성 ────────────────────────────────
router.post('/api/higgsfield/video', async (req, res) => {
  const {
    prompt: rawPrompt,
    videoModel: rawVideoModel = 'kling3_0',
    duration = '5',
    videoMode = 'std',
    sound = 'on',
    videoAspect = '16:9',
    firstFrameJobId,
    firstFrameMediaId,
    endFrameJobId,
    endFrameMediaId,
    resolution: rawResolution,
    mediasPayload: rawMediasPayload,
    seedanceMediasPayload, // 예전 화면이 보내는 이름 (배포 직후 새로고침 전 탭)
  } = req.body
  const mediasPayload = rawMediasPayload ?? seedanceMediasPayload
  const VALID_VIDEO_MODELS = ['kling3_0', 'seedance_2_0', 'happy_wan', 'kling_4_5_preview']
  const videoModel = VALID_VIDEO_MODELS.includes(rawVideoModel) ? rawVideoModel : 'kling3_0'
  // 모델마다 받는 화질이 다르다 (Kling 4.5 는 720p 가 없음)
  const RESOLUTIONS = { happy_wan: ['480p', '720p', '1080p'], kling_4_5_preview: ['480p', '1080p'] }
  const DEFAULT_RESOLUTIONS = { happy_wan: '720p', kling_4_5_preview: '1080p' }
  const resolution = RESOLUTIONS[videoModel]?.includes(rawResolution) ? rawResolution : DEFAULT_RESOLUTIONS[videoModel]
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })
  if (!rawPrompt) return res.status(400).json({ error: 'prompt 필요' })
  let resolvedPrompt, unresolvedElements = [], resolvedElementCount = 0
  try {
    const r = await resolveElementMentions(rawPrompt)
    resolvedPrompt = r.prompt
    unresolvedElements = r.unresolved
    resolvedElementCount = r.resolved.length
    if (r.resolved.length || r.unresolved.length) console.log(`[higgsfield/video] 엘리먼트 변환: ${r.resolved.join(', ') || '-'} | 못 찾음: ${r.unresolved.join(', ') || '-'}`)
  } catch (err) {
    console.error('[higgsfield/video] 엘리먼트 조회 실패:', err.message)
    return res.status(502).json({ error: `엘리먼트 목록을 불러오지 못해 생성을 중단했습니다: ${err.message}` })
  }
  const trimmed = truncateKeepingPlaceholders(resolvedPrompt, 2490)
  if (trimmed.length < resolvedPrompt.length) console.warn(`[higgsfield/video] prompt truncated ${resolvedPrompt.length} → ${trimmed.length}`)
  // dedup 방지: Higgsfield가 동일 프롬프트 재사용 시 실패 job을 반환하는 문제 우회
  const prompt = trimmed + ` [${Date.now()}]`

  // medias 배열 구성
  const medias = []
  if (mediasPayload?.length > 0) {
    // Seedance·Happy Wan 레퍼런스 방식: role별 지정 medias
    for (const { mediaId, role } of mediasPayload) {
      if (mediaId && role) medias.push({ value: mediaId, role })
    }
  } else {
    // Kling·Happy Wan 첫 프레임 방식: 첫프레임/끝프레임
    if (firstFrameMediaId) medias.push({ value: firstFrameMediaId, role: 'start_image' })
    else if (firstFrameJobId) medias.push({ value: firstFrameJobId, role: 'start_image' })
    if (endFrameMediaId) medias.push({ value: endFrameMediaId, role: 'end_image' })
    else if (endFrameJobId) medias.push({ value: endFrameJobId, role: 'end_image' })
  }

  const limitError = referenceLimitError(videoModel, medias.length, resolvedElementCount)
  if (limitError) return res.status(400).json({ error: limitError })

  // Kling 4.5 는 레퍼런스 이미지를 프롬프트에서 <<<image_N>>> 로 불러야 한다
  const finalPrompt = videoModel === 'kling_4_5_preview' && medias.some(m => m.role === 'image_references')
    ? toKling45ImageRefs(prompt) : prompt

  const args = {
    params: {
      model: videoModel,
      prompt: finalPrompt,
      duration: Number(duration),
      ...(videoModel === 'kling3_0'
        ? { mode: videoMode, sound }
        : videoModel === 'seedance_2_0'
          ? { mode: 'fast', resolution: '720p', generate_audio: sound === 'on' }
          : videoModel === 'happy_wan'
            ? { mode: 'generate', resolution, generate_audio: sound === 'on' }
            : videoModel === 'kling_4_5_preview'
              ? { resolution } // 오디오 설정 없음
              : { sound }),
      aspect_ratio: videoAspect,
      seed: Math.floor(Math.random() * 2_147_483_647),
      ...(medias.length > 0 ? { medias } : {}),
    },
  }

  console.log('[higgsfield/video] params:', JSON.stringify(args.params, null, 2))

  const t0 = Date.now()
  const ts = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`

  try {
    console.log('[higgsfield/video] ① generate_video MCP 호출 중...')
    let result, rawContent
    // "Media input not found" 오류는 media_confirm 후 인덱싱 지연으로 발생 → 재시도
    // callHiggsfieldMCP가 JSON-RPC error를 throw할 수 있으므로 try/catch로 감쌈
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        result = await callHiggsfieldMCP('generate_video', args)
        rawContent = result.content?.map(c => c.text).join(' ') ?? ''
      } catch (e) {
        rawContent = e.message
        result = { isError: true, content: [{ type: 'text', text: e.message }] }
      }
      const lower = rawContent.toLowerCase()
      if (lower.includes('media input not found') || lower.includes('media not found')) {
        if (attempt < 4) {
          console.warn(`[higgsfield/video] 미디어 미인식 (시도 ${attempt}), ${attempt * 3}s 후 재시도...`)
          await new Promise(r => setTimeout(r, attempt * 3000))
          continue
        }
      }
      break
    }
    console.log(`[higgsfield/video] ② MCP 응답 수신 (${ts()})`)
    console.log('[higgsfield/video] content:', rawContent.slice(0, 300))

    // Higgsfield가 프리셋을 제안하는 경우 → 자동으로 declined_preset_id 붙여 재시도
    if (rawContent.includes('declined_preset_id')) {
      const m = rawContent.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
      const presetId = m?.[0]
      console.log(`[higgsfield/video] 프리셋 감지 (${presetId}), 리터럴 생성으로 재시도...`)
      const retryArgs = {
        params: { ...args.params, declined_preset_id: presetId },
      }
      result = await callHiggsfieldMCP('generate_video', retryArgs)
      rawContent = result.content?.map(c => c.text).join(' ') ?? ''
      console.log('[higgsfield/video] 재시도 content:', rawContent.slice(0, 300))
    }

    const rawLower = rawContent.toLowerCase()
    if (rawLower.includes('media input not found') || rawLower.includes('media not found')) {
      return res.status(500).json({ error: '참조 이미지를 Higgsfield에서 찾을 수 없습니다. 이미지가 콘텐츠 정책에 위반되거나 업로드에 실패했을 수 있습니다. 다른 이미지를 사용해보세요.' })
    }
    if (result.isError || rawLower.includes('something went wrong')) {
      console.error('[higgsfield/video] 에러 응답:', rawContent)
      if (isHiggsfieldAuthError(rawContent)) {
        const refreshed = await refreshHiggsfieldToken()
        if (refreshed) {
          result = await callHiggsfieldMCP('generate_video', args)
          rawContent = result.content?.map(c => c.text).join(' ') ?? ''
          if (result.isError) return res.status(500).json({ error: rawContent || 'generate_video 실패' })
        } else {
          return res.status(401).json({ error: 'Higgsfield 토큰 만료 — http://localhost:3002/auth/higgsfield/start 에서 재로그인' })
        }
      } else if (isHiggsfieldCreditError(rawContent)) {
        return res.status(402).json({ error: 'insufficient credits' })
      } else {
        const code = blockCode(rawContent)
        return res.status(code ? 422 : 500).json({ error: code ? blockMessage(code) : rawContent || 'generate_video 실패', code })
      }
    }
    const jobId = extractJobId(result)
    console.log(`[higgsfield/video] ③ jobId: ${jobId} (${ts()})`)
    if (!jobId) {
      console.error('[higgsfield/video] jobId 추출 실패, content:', rawContent)
      return res.status(500).json({ error: `jobId 추출 실패: ${rawContent.slice(0, 200)}` })
    }
    res.json({ jobId, content: result.content, unresolvedElements })
  } catch (err) {
    console.error(`[higgsfield/video] 실패 (${ts()}):`, err.message)
    res.status(500).json({ error: err.message })
  }
})

// ── Higgsfield: 상태 조회 ──────────────────────────────────
router.get('/api/higgsfield/status/:jobId', async (req, res) => {
  if (!process.env.HIGGSFIELD_API_KEY) return res.status(500).json({ error: 'HIGGSFIELD_API_KEY 미설정' })

  try {
    const result = await callHiggsfieldMCP('job_status', { jobId: req.params.jobId })
    const resultUrl = extractResultUrl(result)
    const statusText = result.content?.[0]?.text ?? '(no text)'
    const lower = statusText.toLowerCase()

    const jobStatus = result.structuredContent?.generation?.status ?? ''
    const code = blockCode(`${jobStatus} ${statusText}`)
    const isFailed =
      result.isError ||
      !!code ||
      /fail|cancel/i.test(jobStatus) ||
      lower.includes('something went wrong') ||
      lower.includes('failed') ||
      lower.includes('error')

    console.log(`[higgsfield/status] ${req.params.jobId.slice(0, 8)}… → ${resultUrl ? '✅ URL' : isFailed ? '❌ 실패' : '⏳ 대기'} | ${statusText.slice(0, 120)}`)

    if (isFailed && !resultUrl) {
      const errorMsg = code ? blockMessage(code) : '힉스필드 서버 오류. 힉스필드 웹에서 확인해보세요.'
      return res.json({ jobId: req.params.jobId, resultUrl: null, error: errorMsg, code, content: result.content })
    }

    res.json({ jobId: req.params.jobId, resultUrl, content: result.content })
  } catch (err) {
    console.error('[higgsfield/status]', err.message)
    res.status(500).json({ error: err.message })
  }
})

export default router
