import { resolutionFor } from './videoModels'

// Seedance 2.0 Fast 크레딧 (4s~15s), 오디오 무관
// 세일 종료 시 SEEDANCE_CREDITS = SEEDANCE_CREDITS_NORMAL 로 교체
// eslint-disable-next-line no-unused-vars
const SEEDANCE_CREDITS_NORMAL = [14, 18, 21, 25, 28, 32, 35, 39, 42, 46, 49, 53]
const SEEDANCE_CREDITS_SALE   = [10, 13, 15, 18, 20, 23, 25, 28, 30, 33, 35, 38]
const SEEDANCE_CREDITS = SEEDANCE_CREDITS_SALE

// Happy Wan 1초당 크레딧 (2s~45s), 오디오 무관 — 2초 기준 480p 2 / 720p 4 / 1080p 8
const HAPPY_WAN_PER_SEC = { '480p': 1, '720p': 2, '1080p': 4 }

// Kling 4.5 Preview 1초당 크레딧 (3s~45s), 오디오 설정 없음 — 3초 기준 480p 3 / 1080p 7.5
const KLING45_PER_SEC = { '480p': 1, '1080p': 2.5 }

export function calcHiggsfieldCredits(data) {
  if (data.type === 'video') {
    const duration = Number(data.duration ?? 5)
    const videoModel = data.videoModel ?? 'kling3_0'

    if (videoModel === 'seedance_2_0') {
      const idx = Math.min(Math.max(duration - 4, 0), SEEDANCE_CREDITS.length - 1)
      return SEEDANCE_CREDITS[idx]
    }

    if (videoModel === 'happy_wan') {
      return duration * HAPPY_WAN_PER_SEC[resolutionFor(videoModel, data.resolution)]
    }

    if (videoModel === 'kling_4_5_preview') {
      return duration * KLING45_PER_SEC[resolutionFor(videoModel, data.resolution)]
    }

    // Kling 3.0
    const sound = data.sound ?? 'off'
    return sound === 'on'
      ? 6 + (duration - 3) * 2
      : 4.5 + (duration - 3) * 1.5
  }
  // image
  const model = data.model ?? 'gpt_image_2'
  const quality = data.quality ?? 'high'
  if (model === 'gpt_image_2') {
    return { low: 0.5, medium: 2, high: 4 }[quality] ?? 2
  }
  return { '1k': 0.5, '2k': 2, '4k': 4 }[quality] ?? 0.5
}
