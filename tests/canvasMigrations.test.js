import { describe, expect, it } from 'vitest'
import { normalizeNodes, normalizeEdges, stripLargeData } from '../src/lib/canvasMigrations'
import { nodes0, edges0 } from '../src/lib/initialCanvas'

const node = (id, extra = {}) => ({ id, position: { x: 0, y: 100 }, data: {}, ...extra })

describe('저장된 노드 변환', () => {
  it('지금 형식의 기본 캔버스는 섹션 외에는 그대로 둔다', () => {
    const out = normalizeNodes(nodes0)
    expect(out.map(n => n.id)).toEqual(nodes0.map(n => n.id))
    out.filter(n => n.type !== 'sectionBackground').forEach((n, i) => {
      expect(n).toBe(nodes0.filter(m => m.type !== 'sectionBackground')[i])
    })
  })

  it('헤더가 없던 옛 섹션은 30px 위로 올리고 높이를 늘린다 (한 번만)', () => {
    const old = node('bg-s1', { type: 'sectionBackground', data: { height: 500 } })
    const [once] = normalizeNodes([old])
    expect(once.position.y).toBe(70)
    expect(once.data).toMatchObject({ height: 530, headerIncluded: true, isDragging: false })
    expect(once).toMatchObject({ draggable: true, dragHandle: '.section-drag-handle', zIndex: 0 })
    const [twice] = normalizeNodes([once])
    expect(twice.position.y).toBe(70)
    expect(twice.data.height).toBe(530)
  })

  it('옛 검토 노드·스크립트 노드는 지우고, 승인 상태는 결과 노드로 옮긴다', () => {
    const out = normalizeNodes([
      node('reviewImageResult-s2', { type: 'reviewGate', data: { approved: true } }),
      node('reviewVideoResult', { type: 'reviewGate', data: { approved: true } }),
      node('reviewCharResult', { type: 'reviewGate' }),
      node('imp', { type: 'scriptImport' }),
      node('higgsfieldImage-s2', { type: 'higgsfieldNode' }),
      node('higgsfieldVideo', { type: 'higgsfieldNode' }),
    ])
    expect(out.map(n => n.id)).toEqual(['higgsfieldImage-s2', 'higgsfieldVideo'])
    expect(out.every(n => n.data.approved === true)).toBe(true)
  })

  it('옛 비디오 연출 textInput 은 videoDirectionInput 으로 바꾼다', () => {
    const [n] = normalizeNodes([node('videoDirection', { type: 'textInput', data: { label: '비디오 연출' } })])
    expect(n.type).toBe('videoDirectionInput')
  })

  it('캐릭터 결과로 덮어써진 씬 이미지는 이전 자기 결과로 되돌린다', () => {
    const out = normalizeNodes([
      node('higgsfieldChar', { data: { resultUrl: 'C', resultHistory: ['C0'] } }),
      node('higgsfieldImage', { data: { resultUrl: 'C', resultHistory: ['S1', 'C', 'S2'], resultIndex: 0, jobId: 'j' } }),
      node('higgsfieldImage-s2', { data: { resultUrl: 'C0', resultHistory: ['C0'], jobId: 'j2' } }),
      node('higgsfieldImage-s3', { data: { resultUrl: 'S3', jobId: 'j3' } }),
    ])
    expect(out[1].data).toMatchObject({ resultUrl: 'S1', jobId: 'j' })
    expect(out[2].data).toMatchObject({ resultUrl: null, jobId: null })
    expect(out[3].data).toMatchObject({ resultUrl: 'S3', jobId: 'j3' })
  })
})

describe('저장된 연결선 변환', () => {
  it('기본 캔버스는 추가·삭제 없이 그대로', () => {
    expect(normalizeEdges(edges0, normalizeNodes(nodes0)).map(e => e.id)).toEqual(edges0.map(e => e.id))
  })

  it('검토 노드 연결선을 지우고, 빠진 첫 프레임·캐릭터 참조 연결을 채운다', () => {
    const nodes = [node('higgsfieldChar'), node('higgsfieldImage'), node('higgsfieldImage-s2')]
    const out = normalizeEdges([
      { id: 'x', source: 'higgsfieldImage', target: 'reviewImageResult' },
      { id: 'keep', source: 'a', target: 'b' },
    ], nodes)
    expect(out.map(e => e.id)).toEqual(['keep', 'e-hi-hv', 'e-hi-hv-s2', 'e-hc-hi'])
    expect(out[2]).toMatchObject({ source: 'higgsfieldImage-s2', target: 'higgsfieldVideo-s2', targetHandle: 'image', label: '첫 프레임' })
    expect(out[3]).toMatchObject({ source: 'higgsfieldChar', target: 'higgsfieldImage', targetHandle: 'ref' })
  })

  it('이미 같은 연결이 있으면 다시 추가하지 않는다', () => {
    const nodes = [node('higgsfieldImage')]
    const existing = [{ id: 'other', source: 'higgsfieldImage', target: 'higgsfieldVideo', targetHandle: 'image' }]
    expect(normalizeEdges(existing, nodes)).toEqual(existing)
  })
})

describe('저장 전 정리', () => {
  it('큰 base64 이미지만 비우고 나머지 노드는 그대로 둔다', () => {
    const plain = node('a', { data: { resultUrl: 'u' } })
    const big = node('b', { data: { imageDataUrl: 'data:image/png;base64,AAA', name: 'x' } })
    const [a, b] = stripLargeData([plain, big])
    expect(a).toBe(plain)
    expect(b.data).toEqual({ imageDataUrl: null, name: 'x' })
    expect(big.data.imageDataUrl).toBe('data:image/png;base64,AAA')
  })
})
