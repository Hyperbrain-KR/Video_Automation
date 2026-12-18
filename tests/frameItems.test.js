import { describe, expect, it } from 'vitest'
import { imageFrameItems, videoFrameItems } from '../src/lib/frameItems'

const characters = [
  { id: 'c1', name: '민아', resultUrl: 'https://x/c1.png' },
  { id: 'c2', name: '준호', resultUrl: null },
]
const assets = [{ id: 'a1', name: '텀블러' }, { id: 'a2', name: '가방' }]

describe('이미지 연출의 @image 목록', () => {
  it('선택한 캐릭터 → 제품 순서로 번호를 매긴다', () => {
    const items = imageFrameItems({ charIds: ['c2', 'c1'], assetIds: ['a2'] }, characters, assets)
    expect(items.map(i => `${i.name}=${i.label}`)).toEqual(['@image1=준호', '@image2=민아', '@image3=가방'])
  })
  it('캐릭터 참조를 끄면 제품이 @image1 부터', () => {
    const items = imageFrameItems({ charIds: ['c1'], assetIds: ['a1'], noCharRef: true }, characters, assets)
    expect(items).toEqual([{ name: '@image1', label: '텀블러', thumbUrl: null }])
  })
  it('지워진 캐릭터·제품은 건너뛰고 번호를 당긴다', () => {
    const items = imageFrameItems({ charIds: ['gone', 'c1'], assetIds: ['gone', 'a1'] }, characters, assets)
    expect(items.map(i => i.name)).toEqual(['@image1', '@image2'])
  })
  it('썸네일: 저장된 것 > 생성 결과 > 없음', () => {
    const items = imageFrameItems({ charIds: ['c1', 'c2'] }, characters, assets, { c2: 'data:c2' })
    expect(items.map(i => i.thumbUrl)).toEqual(['https://x/c1.png', 'data:c2'])
  })
})

describe('비디오 연출의 프레임 목록', () => {
  it('Kling: 씬 이미지가 있으면 @StartFrame 하나, 없으면 없음', () => {
    expect(videoFrameItems({ step02Url: 'https://x/s.png' }, characters, assets))
      .toEqual([{ name: '@StartFrame', label: '시작 프레임', thumbUrl: 'https://x/s.png' }])
    expect(videoFrameItems({}, characters, assets)).toEqual([])
  })
  it('Seedance: @image1 은 시작 프레임, 그 뒤로 켠 캐릭터 → 제품 (목록 순서)', () => {
    const items = videoFrameItems({
      videoModel: 'seedance_2_0',
      seedanceMediaRoles: { c2: 'reference', 'asset-a1': 'reference' },
      step02Url: '',
    }, characters, assets, {}, { a1: 'data:a1' })
    expect(items.map(i => `${i.name}=${i.label}`)).toEqual(['@image1=시작 프레임 (자동)', '@image2=준호', '@image3=텀블러'])
    expect(items[0].thumbUrl).toBeNull()
    expect(items[2].thumbUrl).toBe('data:a1')
  })
  it('Happy Wan·Kling 4.5 첫 프레임 방식: 멘션 없음 (씬 이미지는 자동 첨부)', () => {
    expect(videoFrameItems({ videoModel: 'happy_wan', step02Url: 'https://x/s.png' }, characters, assets)).toEqual([])
    expect(videoFrameItems({ videoModel: 'kling_4_5_preview', step02Url: 'https://x/s.png' }, characters, assets)).toEqual([])
  })
  it('Kling 4.5 레퍼런스 방식도 @image1 부터', () => {
    const items = videoFrameItems({ videoModel: 'kling_4_5_preview', wanFrameMode: 'ref', wanRefRoles: { c1: 'image' }, step02Url: 'https://x/s.png' }, characters, assets)
    expect(items.map(i => i.name)).toEqual(['@image1', '@image2'])
  })
  it('Happy Wan 레퍼런스 방식: 씬 이미지가 있으면 @image1, 없으면 캐릭터부터 @image1', () => {
    const base = { videoModel: 'happy_wan', wanFrameMode: 'ref', wanRefRoles: { c2: 'image', 'asset-a1': 'image' },
      seedanceMediaRoles: { c1: 'image' } }
    expect(videoFrameItems({ ...base, step02Url: 'https://x/s.png' }, characters, assets).map(i => `${i.name}=${i.label}`))
      .toEqual(['@image1=씬 이미지 (자동)', '@image2=준호', '@image3=텀블러'])
    expect(videoFrameItems({ ...base, step02Url: '' }, characters, assets).map(i => `${i.name}=${i.label}`))
      .toEqual(['@image1=준호', '@image2=텀블러'])
  })
})
