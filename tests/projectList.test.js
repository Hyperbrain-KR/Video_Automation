import { describe, expect, it } from 'vitest'
import { buildFolderTree, getFolderDepth, groupByDate, maxSubtreeDepth, sceneStatus, subtreeIds } from '../src/lib/projectList'

describe('sceneStatus', () => {
  it('비디오가 끝났으면 이미지 상태와 상관없이 완료', () => {
    expect(sceneStatus('error', 'done')).toBe('done')
  })
  it('진행 중이 오류보다 먼저 보인다', () => {
    expect(sceneStatus('error', 'generating')).toBe('generating')
    expect(sceneStatus('loading', 'error')).toBe('loading')
  })
  it('이미지만 끝났으면 완료, 아무것도 없으면 대기', () => {
    expect(sceneStatus('done', 'idle')).toBe('done')
    expect(sceneStatus(undefined, undefined)).toBe('idle')
  })
  it('로그인 오류는 일반 오류 다음 순위', () => {
    expect(sceneStatus('auth_error', 'error')).toBe('error')
    expect(sceneStatus('auth_error', 'idle')).toBe('auth_error')
  })
})

// a ─ b ─ c,  d (최상위)
const folders = [
  { id: 'a', name: '2026-10', parentId: null },
  { id: 'b', name: '광고 B', parentId: 'a' },
  { id: 'c', name: '씬 모음', parentId: 'b' },
  { id: 'd', name: '2026-11' },
]

describe('폴더 트리', () => {
  it('최상위 폴더는 이름 역순(최근 날짜가 위), 자식은 children 으로 붙는다', () => {
    const tree = buildFolderTree(folders)
    expect(tree.map(f => f.id)).toEqual(['d', 'a'])
    expect(tree[1].children[0].id).toBe('b')
    expect(tree[1].children[0].children[0].id).toBe('c')
  })
  it('숫자는 숫자 크기로 정렬한다', () => {
    const tree = buildFolderTree([{ id: '1', name: '씬 2' }, { id: '2', name: '씬 10' }])
    expect(tree.map(f => f.name)).toEqual(['씬 10', '씬 2'])
  })
  it('깊이: 최상위 1, 손자 3', () => {
    expect(getFolderDepth('a', folders)).toBe(1)
    expect(getFolderDepth('c', folders)).toBe(3)
  })
  it('아래로 이어진 가장 깊은 단계 수', () => {
    expect(maxSubtreeDepth('a', folders)).toBe(3)
    expect(maxSubtreeDepth('c', folders)).toBe(1)
  })
  it('하위 폴더 id 를 자기 자신 포함해 모두 모은다', () => {
    expect([...subtreeIds('a', folders)].sort()).toEqual(['a', 'b', 'c'])
    expect([...subtreeIds('d', folders)]).toEqual(['d'])
  })
})

describe('groupByDate', () => {
  const now = new Date(2026, 11, 10, 15, 0) // 2026-12-10 15:00
  const at = (y, m, d, h = 12) => ({ updatedAt: new Date(y, m - 1, d, h).toISOString() })

  it('오늘 / 어제 / 이번 주 / 월별 순서로 묶는다', () => {
    const groups = groupByDate([
      { id: 'old', ...at(2026, 10, 3) },
      { id: 'today', ...at(2026, 12, 10, 0) },
      { id: 'week', ...at(2026, 12, 4) },
      { id: 'yday', ...at(2026, 12, 9, 23) },
    ], now)
    expect(groups.map(g => g.label)).toEqual(['오늘', '어제', '이번 주', '10월'])
    expect(groups[0].projects[0].id).toBe('today')
  })
  it('7일 전은 이번 주가 아니라 월별로 간다', () => {
    expect(groupByDate([at(2026, 12, 3)], now)[0].label).toBe('12월')
  })
  it('다른 해는 연도를 붙인다', () => {
    expect(groupByDate([at(2025, 12, 25)], now)[0].label).toBe('2025년 12월')
  })
})
