import { describe, it, expect } from 'vitest'
import { videoModelId, clampDuration, promptTypeFor, wanFrameMode, VIDEO_MODEL_OPTIONS } from '../src/lib/videoModels'

describe('영상 모델 설정', () => {
  it('모르는 모델은 Kling 3.0 으로 본다', () => {
    expect(videoModelId('happy_wan')).toBe('happy_wan')
    expect(videoModelId('veo')).toBe('kling3_0')
    expect(videoModelId(undefined)).toBe('kling3_0')
  })
  it('길이를 모델 범위 안으로 맞춘다', () => {
    expect(clampDuration('kling3_0', 40)).toBe(15)
    expect(clampDuration('seedance_2_0', 3)).toBe(4)
    expect(clampDuration('happy_wan', 2)).toBe(2)
    expect(clampDuration('happy_wan', 60)).toBe(45)
    expect(clampDuration('happy_wan', '12')).toBe(12)
  })
  it('프롬프트 종류: Kling 만 claudeVideo, 나머지는 Seedance 규칙', () => {
    expect(promptTypeFor('kling3_0')).toBe('claudeVideo')
    expect(promptTypeFor('seedance_2_0')).toBe('claudeSeedance')
    expect(promptTypeFor('happy_wan')).toBe('claudeSeedance')
  })
  it('Happy Wan 방식은 기본이 첫 프레임', () => {
    expect(wanFrameMode({})).toBe('frame')
    expect(wanFrameMode({ wanFrameMode: 'ref' })).toBe('ref')
  })
  it('모델 선택지 순서', () => {
    expect(VIDEO_MODEL_OPTIONS.map(([id]) => id)).toEqual(['kling3_0', 'seedance_2_0', 'happy_wan'])
  })
})
