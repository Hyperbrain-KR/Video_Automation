import { describe, expect, it } from 'vitest'
import { nextSectionIndex, inSection, sectionCaptiveIds, applyDefaultsToNodes, resetGeneratedResults } from '../src/lib/sceneOps'
import { nodes0, buildScene, BG_Y, SCENE_Y_STEP } from '../src/lib/initialCanvas'

const at = (id, y, extra = {}) => ({ id, position: { x: 0, y }, data: {}, ...extra })

describe('다음 섹션 번호', () => {
  it('기본 캔버스(씬 1개)에서 다음 씬은 2번', () => {
    expect(nextSectionIndex(nodes0, 'bg-s2', SCENE_Y_STEP)).toBe(2)
  })
  it('가장 아래 섹션 기준이라 중간 삭제로 생긴 빈 자리는 건너뛴다', () => {
    const nodes = [at('bg-s2', BG_Y), at('bg-s2-a', BG_Y + 2 * SCENE_Y_STEP)]  // 2번 지워진 상태(1, 3번만)
    expect(nextSectionIndex(nodes, 'bg-s2', SCENE_Y_STEP)).toBe(4)
  })
  it('배경이 하나도 없으면 1번', () => {
    expect(nextSectionIndex([], 'bg-s1', 1000)).toBe(1)
  })
  it('이름이 비슷한 다른 섹션(bg-s20 등)은 세지 않는다', () => {
    expect(nextSectionIndex([at('bg-s2', BG_Y), at('bg-s20', BG_Y + 9000)], 'bg-s2', SCENE_Y_STEP)).toBe(2)
  })
  it('buildScene 으로 만든 씬의 배경 위치와 맞물린다', () => {
    const { nodes } = buildScene(2)
    const all = [...nodes0, ...nodes]
    expect(nextSectionIndex(all, 'bg-s2', SCENE_Y_STEP)).toBe(3)
  })
})

describe('섹션 소속', () => {
  it('uid 로 끝나는 id 만 해당', () => {
    const m = inSection('sc1')
    expect(['bg-s2-sc1', 'higgsfieldImage-sc1', 'e-hi-hv-sc1'].every(id => m({ id }))).toBe(true)
    expect(['higgsfieldImage', 'x-sc12', 'sc1'].some(id => m({ id }))).toBe(false)
  })
})

describe('섹션 끌 때 같이 움직일 노드', () => {
  it('배경 영역 안(경계 포함)의 일반 노드만', () => {
    const bg = at('bg', 0, { type: 'sectionBackground', position: { x: 0, y: 0 }, data: { width: 100, height: 50 } })
    const nodes = [
      bg,
      at('in', 10, { position: { x: 100, y: 50 } }),
      at('out', 0, { position: { x: 101, y: 10 } }),
      at('otherBg', 0, { type: 'sectionBackground', position: { x: 5, y: 5 } }),
    ]
    expect(sectionCaptiveIds(nodes, bg)).toEqual(['in'])
  })
  it('크기가 없으면 940×500', () => {
    const bg = { id: 'bg', type: 'sectionBackground', position: { x: 0, y: 0 }, data: {} }
    expect(sectionCaptiveIds([at('a', 0, { position: { x: 940, y: 500 } }), at('b', 0, { position: { x: 941, y: 0 } })], bg)).toEqual(['a'])
  })
})

describe('기본값 전체 적용', () => {
  const d = { image: { model: 'gpt_image_2', quality: 'high' }, video: { videoModel: 'seedance_2_0', duration: 8 } }
  const nodes = [
    { id: 'hi', type: 'higgsfieldNode', data: { type: 'image', label: '씬 이미지', model: 'x', prompt: 'p' } },
    { id: 'hc', type: 'higgsfieldNode', data: { type: 'image', label: '캐릭터 생성', model: 'x' } },
    { id: 'hv', type: 'higgsfieldNode', data: { type: 'video', duration: 5 } },
    { id: 'cv', type: 'claudeNode', data: { promptType: 'claudeVideo' } },
    { id: 'ci', type: 'claudeNode', data: { promptType: 'claudeImage' } },
  ]
  it('씬 이미지·비디오에 덮어쓰고 캐릭터 생성은 건드리지 않음, 비디오 프롬프트는 모델에 맞춤', () => {
    const [hi, hc, hv, cv, ci] = applyDefaultsToNodes(nodes, d)
    expect(hi.data).toEqual({ type: 'image', label: '씬 이미지', model: 'gpt_image_2', quality: 'high', prompt: 'p' })
    expect(hc).toBe(nodes[1])
    expect(hv.data).toMatchObject({ videoModel: 'seedance_2_0', duration: 8 })
    expect(cv.data.promptType).toBe('claudeSeedance')
    expect(ci).toBe(nodes[4])
  })
  it('Happy Wan 이면 Seedance 프롬프트를 씀', () => {
    const out = applyDefaultsToNodes([{ id: 'c', type: 'claudeNode', data: { promptType: 'claudeVideo' } }], { image: {}, video: { videoModel: 'happy_wan' } })
    expect(out[0].data.promptType).toBe('claudeSeedance')
  })
  it('Happy Wan 방식: 고른 값을 덮어쓰고, 기본값에 방식이 없으면 레퍼런스', () => {
    const vid = [{ id: 'v', type: 'higgsfieldNode', data: { type: 'video', wanFrameMode: 'ref' } }]
    const mode = video => applyDefaultsToNodes(vid, { image: {}, video })[0].data.wanFrameMode
    expect(mode({ videoModel: 'happy_wan', wanFrameMode: 'frame' })).toBe('frame')
    expect(mode({ videoModel: 'happy_wan' })).toBe('ref')
    expect(mode({ videoModel: 'kling_4_5_preview' })).toBe('frame')
  })
  it('새 씬: Happy Wan 이면 레퍼런스로 시작하고, 고른 방식이 있으면 따름', () => {
    const mode = video => buildScene(2, {}, video).nodes.find(n => n.data.type === 'video').data.wanFrameMode
    expect(mode({ videoModel: 'happy_wan' })).toBe('ref')
    expect(mode({ videoModel: 'happy_wan', wanFrameMode: 'frame' })).toBe('frame')
    expect(mode({ videoModel: 'kling3_0' })).toBeUndefined()
  })
  it('Kling 이면 claudeVideo 로 되돌림', () => {
    const out = applyDefaultsToNodes([{ id: 'c', type: 'claudeNode', data: { promptType: 'claudeSeedance' } }], { image: {}, video: { videoModel: 'kling3_0' } })
    expect(out[0].data.promptType).toBe('claudeVideo')
  })
})

describe('프로젝트 초기화', () => {
  it('생성 노드의 결과·상태만 지우고 입력값과 다른 노드는 그대로', () => {
    const other = { id: 't', type: 'textInput', data: { value: 'v', status: 'x' } }
    const gen = { id: 'h', type: 'higgsfieldNode', data: { prompt: 'p', model: 'm', resultUrl: 'u', resultHistory: ['u'], resultIndex: 0, status: 'done', jobId: 'j', approved: true, error: 'e', generatedAt: 1 } }
    const [o, g] = resetGeneratedResults([other, gen])
    expect(o).toBe(other)
    expect(g.data).toEqual({ prompt: 'p', model: 'm', status: 'idle' })
    expect(gen.data.resultUrl).toBe('u')
  })
})
