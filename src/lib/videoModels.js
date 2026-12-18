// 영상 모델별 설정을 한 곳에 모은다 — 노드 화면·기본값 창·크레딧·프롬프트 종류가 모두 이 표를 읽는다
// (서버는 따로 배포되므로 server/index.js 의 VALID_VIDEO_MODELS 도 같이 고칠 것)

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
    promptType: 'claudeSeedance',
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

// Happy Wan: 'frame' = 씬 이미지가 첫 프레임 (기본), 'ref' = 씬 이미지·캐릭터·제품을 레퍼런스로
export const wanFrameMode = data => (data?.wanFrameMode === 'ref' ? 'ref' : 'frame')
