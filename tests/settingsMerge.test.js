import { describe, it, expect } from 'vitest'
import { mergeSetting, planInitialSync, isEmptySetting } from '../src/lib/settingsMerge'

describe('mergeSetting', () => {
  it('한쪽이 비면 다른 쪽을 그대로', () => {
    expect(mergeSetting('assets', undefined, [{ id: 'a' }])).toEqual([{ id: 'a' }])
    expect(mergeSetting('assets', [{ id: 'a' }], [])).toEqual([{ id: 'a' }])
  })
  it('제품 이미지는 id 로 합치고 서버 순서·값 우선', () => {
    const s = [{ id: '1', name: '서버' }, { id: '2', name: 'B' }]
    const l = [{ id: '1', name: '로컬' }, { id: '3', name: 'C' }]
    expect(mergeSetting('assets', s, l)).toEqual([{ id: '1', name: '서버' }, { id: '2', name: 'B' }, { id: '3', name: 'C' }])
  })
  it('엘리먼트는 이름으로 합침', () => {
    const r = mergeSetting('elements', [{ id: 'x', name: '@철수' }], [{ id: 'y', name: '@철수' }, { id: 'z', name: '@영희' }])
    expect(r.map(e => e.name)).toEqual(['@철수', '@영희'])
  })
  it('폴더는 폴더 id 로 합치고 배정은 서버 우선', () => {
    const s = { folders: [{ id: 'f1' }], assignments: { p1: 'f1' } }
    const l = { folders: [{ id: 'f1' }, { id: 'f2' }], assignments: { p1: 'f2', p2: 'f2' } }
    expect(mergeSetting('folders', s, l)).toEqual({ folders: [{ id: 'f1' }, { id: 'f2' }], assignments: { p1: 'f1', p2: 'f2' } })
  })
  it('빈 폴더 구조는 비어 있는 것으로 봄', () => {
    expect(isEmptySetting({ folders: [], assignments: {} })).toBe(true)
    expect(mergeSetting('folders', { folders: [{ id: 'f' }], assignments: {} }, { folders: [], assignments: {} }))
      .toEqual({ folders: [{ id: 'f' }], assignments: {} })
  })
})

describe('planInitialSync', () => {
  it('처음이면 이 브라우저 값을 합쳐 올림', () => {
    const { next, changed } = planInitialSync({}, { elements: [{ name: '@a' }], assets: undefined }, true)
    expect(changed).toBe(true)
    expect(next.elements).toEqual([{ name: '@a' }])
    expect('assets' in next).toBe(false)
  })
  it('처음이 아니면 서버 값을 그대로 (로컬 무시)', () => {
    const { next, changed } = planInitialSync({ elements: [] }, { elements: [{ name: '@옛것' }] }, false)
    expect(changed).toBe(false)
    expect(next.elements).toEqual([])
  })
  it('합친 결과가 서버와 같으면 올리지 않음', () => {
    const s = { projectCredits: { p: 3 } }
    expect(planInitialSync(s, { projectCredits: { p: 1 } }, true).changed).toBe(false)
  })
})
