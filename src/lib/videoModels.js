// 영상 모델별 설정을 한 곳에 모은다 — 노드 화면·기본값 창·크레딧·프롬프트 종류가 모두 이 표를 읽는다
// (서버는 따로 배포되므로 server/routes/higgsfieldGenerate.js 의 VALID_VIDEO_MODELS 도 같이 고칠 것)

export const VIDEO_MODELS = {
  kling3_0: {
    label: 'Kling 3.0',
    minDur: 3, maxDur: 15,
    hasMode: true,              // Standard / Pro / 4K
    promptType: 'claudeVideo',
  },
  seedance_2_0: {
    label: 'Seedance 2.0 Fast',
    minDur: 4, maxDur: 15,
    promptType: 'claudeSeedance',
  },
  happy_wan: {
    label: 'Happy Wan',
    minDur: 2, maxDur: 45,
    resolutions: ['480p', '720p', '1080p'],   // Higgsfield 는 4K 도 받지만 우리 앱에선 안 쓴다
    // 첫 프레임 방식과 레퍼런스 방식 중 고른다 (Higgsfield 가 둘을 한 영상에 같이 받지 않음)
    hasFrameMode: true,
    defaultFrameMode: 'ref',    // 새로 고를 때 레퍼런스로 시작
    promptType: 'claudeSeedance',
  },
  kling_4_5_preview: {
    label: 'Kling 4.5 Preview',
    minDur: 3, maxDur: 45,
    resolutions: ['480p', '1080p'],
    defaultResolution: '1080p',
    hasFrameMode: true,         // 레퍼런스 방식이면 서버가 @imageN → <<<image_N>>> 로 바꿔 보낸다
    noAudio: true,              // Higgsfield 에 오디오 설정이 없음
    promptType: 'claudeVideo',
  },
}

export const DEFAULT_VIDEO_MODEL = 'kling3_0'
export const DEFAULT_RESOLUTION = '720p'
export const VIDEO_MODEL_OPTIONS = Object.entries(VIDEO_MODELS).map(([id, m]) => [id, m.label])

// 저장된 값이 모르는 모델이면 기본 모델로 본다
export const videoModelId = v => (VIDEO_MODELS[v] ? v : DEFAULT_VIDEO_MODEL)
export const videoModelSpec = v => VIDEO_MODELS[videoModelId(v)]

// 모델이 받는 길이 범위 안으로 맞춘다 (모델을 바꿨을 때 등)
export function clampDuration(videoModel, duration) {
  const { minDur, maxDur } = videoModelSpec(videoModel)
  return Math.min(Math.max(Number(duration) || minDur, minDur), maxDur)
}

// 모델이 쓰는 Claude 비디오 프롬프트 종류
export const promptTypeFor = videoModel => videoModelSpec(videoModel).promptType

// 화질이 그 모델에 없는 값이면 모델 기본값으로 (예: Happy Wan 720p → Kling 4.5 1080p)
export function resolutionFor(videoModel, resolution) {
  const { resolutions, defaultResolution = DEFAULT_RESOLUTION } = videoModelSpec(videoModel)
  if (!resolutions) return undefined
  return resolutions.includes(resolution) ? resolution : defaultResolution
}

// 첫 프레임 / 레퍼런스 방식을 고르는 모델 (Happy Wan·Kling 4.5) 공용 값.
// 데이터 이름(wanFrameMode·wanRefRoles)은 Happy Wan 때 붙인 것 — 이미 저장된 프로젝트가 있어 그대로 둔다.
// 값이 없으면 'frame' 으로 본다 — 방식을 고르기 전에 만든 노드가 그렇게 저장돼 있다.
// 'frame' = 씬 이미지가 첫 프레임, 'ref' = 씬 이미지·캐릭터·제품을 레퍼런스로
export const wanFrameMode = data => (data?.wanFrameMode === 'ref' ? 'ref' : 'frame')
export const isRefMode = (videoModel, data) => !!videoModelSpec(videoModel).hasFrameMode && wanFrameMode(data) === 'ref'
export const hasFrameMode = videoModel => !!videoModelSpec(videoModel).hasFrameMode
export const FRAME_MODE_OPTIONS = [['frame', '첫 프레임'], ['ref', '레퍼런스']]

// 모델을 새로 고르거나 새 노드를 만들 때 저장할 방식: 이미 고른 값이 있으면 그대로, 없으면 모델 기본값.
// 저장할 것이 없으면 빈 객체
export function frameModeData(videoModel, data) {
  const { hasFrameMode: has, defaultFrameMode } = videoModelSpec(videoModel)
  const mode = has ? data?.wanFrameMode ?? defaultFrameMode : undefined
  return mode ? { wanFrameMode: mode } : {}
}
