import { describe, it, expect } from 'vitest'
import { videoModelId, clampDuration, promptTypeFor, wanFrameMode, isRefMode, resolutionFor, frameModeData, VIDEO_MODEL_OPTIONS } from '../src/lib/videoModels'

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
    expect(clampDuration('kling_4_5_preview', 2)).toBe(3)
  })
  it('프롬프트 종류: Kling 만 claudeVideo, 나머지는 Seedance 규칙', () => {
    expect(promptTypeFor('kling3_0')).toBe('claudeVideo')
    expect(promptTypeFor('seedance_2_0')).toBe('claudeSeedance')
    expect(promptTypeFor('happy_wan')).toBe('claudeSeedance')
    expect(promptTypeFor('kling_4_5_preview')).toBe('claudeVideo')
  })
  it('화질: 모델에 없는 값이면 모델 기본값, 화질 없는 모델은 undefined', () => {
    expect(resolutionFor('happy_wan', undefined)).toBe('720p')
    expect(resolutionFor('kling_4_5_preview', '720p')).toBe('1080p')
    expect(resolutionFor('kling_4_5_preview', '480p')).toBe('480p')
    expect(resolutionFor('kling3_0', '720p')).toBeUndefined()
  })
  it('레퍼런스 방식은 방식을 고르는 모델에서만', () => {
    expect(isRefMode('kling_4_5_preview', { wanFrameMode: 'ref' })).toBe(true)
    expect(isRefMode('happy_wan', { wanFrameMode: 'ref' })).toBe(true)
    expect(isRefMode('seedance_2_0', { wanFrameMode: 'ref' })).toBe(false)
    expect(isRefMode('kling_4_5_preview', {})).toBe(false)
  })
  it('새로 고를 때 Happy Wan 은 레퍼런스, 이미 고른 방식은 유지', () => {
    expect(frameModeData('happy_wan', {})).toEqual({ wanFrameMode: 'ref' })
    expect(frameModeData('happy_wan', { wanFrameMode: 'frame' })).toEqual({ wanFrameMode: 'frame' })
    expect(frameModeData('kling_4_5_preview', {})).toEqual({})
    expect(frameModeData('kling3_0', { wanFrameMode: 'ref' })).toEqual({})
  })
  it('방식이 저장되지 않은 옛 노드는 첫 프레임으로 본다', () => {
    expect(wanFrameMode({})).toBe('frame')
    expect(wanFrameMode({ wanFrameMode: 'ref' })).toBe('ref')
  })
  it('모델 선택지 순서', () => {
    expect(VIDEO_MODEL_OPTIONS.map(([id]) => id)).toEqual(['kling3_0', 'seedance_2_0', 'happy_wan', 'kling_4_5_preview'])
  })
})
