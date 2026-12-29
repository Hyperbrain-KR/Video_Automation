import { describe, expect, it } from 'vitest'
import { mergeReviewIntoClaude, relayoutOldSections, normalizeCanvas } from '../src/lib/canvasMigrations'
import { nodes0, edges0, buildScene, SECTION_W, OLD_SECTION_W, S01_X, S02_X, S03_X, X_DIR, X_CLAUDE, X_HF } from '../src/lib/initialCanvas'

// 2026-12-29 이전 형식: Claude → 리뷰 → 생성, 섹션 폭 1420, Step 간격 넓음
const OLD_S = { s1: 350, s2: 2050, s3: 3750 }
const oldBg = (id, x, y = -30) => ({ id, type: 'sectionBackground', position: { x, y }, data: { width: OLD_SECTION_W, height: 700, headerIncluded: true } })
const node = (id, type, x, y, data = {}) => ({ id, type, position: { x, y }, data })

function oldScene(uid = null, yOff = 0) {
  const sfx = uid ? `-${uid}` : ''
  const nodes = [
    oldBg(`bg-s2${sfx}`, OLD_S.s2, -30 + yOff),
    oldBg(`bg-s3${sfx}`, OLD_S.s3, -30 + yOff),
    node(`imageDirection${sfx}`, 'textInput', OLD_S.s2 + 20, 20 + yOff, { label: '이미지 연출', value: '카페' }),
    node(`claudeImage${sfx}`, 'claudeNode', OLD_S.s2 + 310, 20 + yOff, { promptType: 'claudeImage', status: 'done', result: 'claude original', generatedAt: 100 }),
    node(`reviewImagePrompt${sfx}`, 'reviewGate', OLD_S.s2 + 630, 20 + yOff, { label: '이미지 프롬프트 리뷰', prompt: 'edited by hand', approved: true, generatedAt: 100 }),
    node(`higgsfieldImage${sfx}`, 'higgsfieldNode', OLD_S.s2 + 1100, 20 + yOff, { type: 'image', approved: true, resultUrl: 'https://x/img.png' }),
    node(`vidDirection${sfx}`, 'videoDirectionInput', OLD_S.s3 + 20, 20 + yOff, {}),
    node(`claudeVideo${sfx}`, 'claudeNode', OLD_S.s3 + 310, 20 + yOff, { promptType: 'claudeVideo' }),
    node(`reviewVideoPrompt${sfx}`, 'reviewGate', OLD_S.s3 + 630, 20 + yOff, { prompt: '(Claude가 생성한 비디오 프롬프트)', charLimit: 2500 }),
    node(`higgsfieldVideo${sfx}`, 'higgsfieldNode', OLD_S.s3 + 1100, 20 + yOff, { type: 'video' }),
  ]
  const edges = [
    { id: `e-ci-rip${sfx}`, source: `claudeImage${sfx}`, target: `reviewImagePrompt${sfx}`, targetHandle: 'left' },
    { id: `e-rip-hi${sfx}`, source: `reviewImagePrompt${sfx}`, target: `higgsfieldImage${sfx}`, targetHandle: 'prompt', label: '승인' },
    { id: `e-rip-ci${sfx}`, source: `reviewImagePrompt${sfx}`, target: `claudeImage${sfx}`, label: '재생성', animated: true },
    { id: `e-id-ci${sfx}`, source: `imageDirection${sfx}`, target: `claudeImage${sfx}`, targetHandle: 'command' },
    { id: `e-cv-rvp${sfx}`, source: `claudeVideo${sfx}`, target: `reviewVideoPrompt${sfx}`, targetHandle: 'left' },
    { id: `e-rvp-hv${sfx}`, source: `reviewVideoPrompt${sfx}`, target: `higgsfieldVideo${sfx}`, targetHandle: 'prompt', label: '승인' },
    { id: `e-hi-hv${sfx}`, source: `higgsfieldImage${sfx}`, target: `higgsfieldVideo${sfx}`, targetHandle: 'image' },
  ]
  return { nodes, edges }
}

const byId = (nodes, id) => nodes.find(n => n.id === id)

describe('mergeReviewIntoClaude', () => {
  it('리뷰 노드가 사라지고, 직접 고친 프롬프트가 Claude 노드로 옮겨진다', () => {
    const { nodes, edges } = mergeReviewIntoClaude(...Object.values(oldScene()))
    expect(nodes.some(n => n.type === 'reviewGate')).toBe(false)
    const c = byId(nodes, 'claudeImage')
    expect(c.data.prompt).toBe('edited by hand')
    expect(c.data.result).toBeUndefined()
    expect(c.data.generatedAt).toBe(100)
    // 생성 노드의 결과 승인은 그대로
    expect(byId(nodes, 'higgsfieldImage').data.approved).toBe(true)
    // Claude → 생성 노드로 바로 이어지고, 재생성 표시 선·리뷰로 가는 선은 없다
    const toHi = edges.filter(e => e.target === 'higgsfieldImage' && e.targetHandle === 'prompt')
    expect(toHi).toHaveLength(1)
    expect(toHi[0].source).toBe('claudeImage')
    expect(toHi[0].label).toBeUndefined()
    expect(edges.some(e => e.source.startsWith('review') || e.target.startsWith('review'))).toBe(false)
    expect(edges.some(e => e.source === 'imageDirection' && e.target === 'claudeImage')).toBe(true)
  })

  it('리뷰 노드가 안내 문구뿐이면 Claude 결과를 쓰고, 둘 다 없으면 빈 프롬프트', () => {
    const { nodes } = mergeReviewIntoClaude(...Object.values(oldScene()))
    expect(byId(nodes, 'claudeVideo').data.prompt).toBe('')
    const s = oldScene()
    s.nodes = s.nodes.map(n => n.id === 'reviewImagePrompt' ? { ...n, data: { prompt: '(Claude가 생성한 이미지 프롬프트)' } } : n)
    expect(byId(mergeReviewIntoClaude(s.nodes, s.edges).nodes, 'claudeImage').data.prompt).toBe('claude original')
  })

  it('안전 수정 기록도 옮긴다', () => {
    const s = oldScene()
    const fix = { before: 'a', after: 'edited by hand', segments: [], count: 1 }
    s.nodes = s.nodes.map(n => n.id === 'reviewImagePrompt' ? { ...n, data: { ...n.data, safetyFix: fix } } : n)
    expect(byId(mergeReviewIntoClaude(s.nodes, s.edges).nodes, 'claudeImage').data.safetyFix).toEqual(fix)
  })

  it('앞에 Claude 노드가 없는 리뷰 노드는 내용을 살려 텍스트 입력으로 바꾼다', () => {
    const nodes = [
      node('reviewX', 'reviewGate', 0, 0, { label: '내 리뷰', prompt: 'keep me' }),
      node('hf', 'higgsfieldNode', 400, 0, { type: 'image' }),
      node('ref', 'referenceImage', -300, 0),
    ]
    const edges = [
      { id: 'a', source: 'ref', target: 'reviewX', targetHandle: 'left' },
      { id: 'b', source: 'reviewX', target: 'hf', targetHandle: 'prompt' },
    ]
    const out = mergeReviewIntoClaude(nodes, edges)
    const t = byId(out.nodes, 'reviewX')
    expect(t.type).toBe('textInput')
    expect(t.data.value).toBe('keep me')
    expect(out.edges.map(e => e.id)).toEqual(['b'])  // 들어오던 선은 지우고 나가는 선은 유지
  })

  it('이미 새 형식이면 그대로 돌려준다', () => {
    const out = mergeReviewIntoClaude(nodes0, edges0)
    expect(out.nodes).toBe(nodes0)
    expect(out.edges).toBe(edges0)
  })
})

describe('relayoutOldSections', () => {
  it('예전 폭 섹션을 새 자리·폭으로 옮기고 노드를 표준 열에 놓는다 (세로는 유지)', () => {
    const { nodes } = mergeReviewIntoClaude(...Object.values(oldScene('sc1', 1000)))
    const out = relayoutOldSections(nodes)
    const bg2 = byId(out, 'bg-s2-sc1')
    expect(bg2.position).toEqual({ x: S02_X, y: 970 })
    expect(bg2.data.width).toBe(SECTION_W)
    expect(byId(out, 'bg-s3-sc1').position.x).toBe(S03_X)
    expect(byId(out, 'imageDirection-sc1').position).toEqual({ x: S02_X + X_DIR, y: 1020 })
    expect(byId(out, 'claudeImage-sc1').position.x).toBe(S02_X + X_CLAUDE)
    expect(byId(out, 'higgsfieldVideo-sc1').position.x).toBe(S03_X + X_HF)
  })

  it('섹션 안에 사용자가 넣은 다른 노드는 섹션과 같이 움직인다', () => {
    const nodes = [oldBg('bg-s1', OLD_S.s1), node('myRef', 'referenceImage', OLD_S.s1 + 900, 300)]
    const out = relayoutOldSections(nodes)
    expect(byId(out, 'myRef').position.x).toBe(OLD_S.s1 + 900 + (S01_X - OLD_S.s1))
  })

  it('새 폭 섹션은 건드리지 않는다 (한 번만 정렬)', () => {
    const { nodes } = buildScene(2)
    expect(relayoutOldSections(nodes)).toBe(nodes)
  })
})

describe('normalizeCanvas', () => {
  it('예전 프로젝트 전체를 새 구조로 바꾸고, 두 번 돌려도 같다', () => {
    const old = oldScene()
    const once = normalizeCanvas(old.nodes, old.edges)
    const twice = normalizeCanvas(once.nodes, once.edges)
    expect(twice).toEqual(once)
    expect(byId(once.nodes, 'claudeImage').position.x).toBe(S02_X + X_CLAUDE)
    expect(once.edges.some(e => e.source === 'claudeVideo' && e.target === 'higgsfieldVideo' && e.targetHandle === 'prompt')).toBe(true)
  })

  it('새 레이아웃: Step 사이가 겹치지 않고 노드가 섹션 안에 들어간다', () => {
    expect(S02_X).toBeGreaterThan(S01_X + SECTION_W)
    expect(S03_X).toBeGreaterThan(S02_X + SECTION_W)
    expect(X_HF + 260).toBeLessThanOrEqual(SECTION_W)
    expect(X_CLAUDE + 380).toBeLessThan(X_HF)
  })
})
