import { describe, it, expect } from 'vitest'
import { charImageKey, refImageKey, directionImageKey } from '../src/lib/imageKeys'
import { projectImagePaths } from '../server/storageCleanup.js'

describe('이미지 키 규칙', () => {
  it('캐릭터: imageKey 우선, 없으면 char-{id}', () => {
    expect(charImageKey({ id: 'char-1' })).toBe('char-char-1')
    expect(charImageKey({ id: 'char-1', imageKey: 'char-char-0' })).toBe('char-char-0')
  })
  it('참조 노드: imageKey 우선, 없으면 노드 id', () => {
    expect(refImageKey({ id: 'n1', data: {} })).toBe('n1')
    expect(refImageKey({ id: 'n1', data: { imageKey: 'ref-n1-5' } })).toBe('ref-n1-5')
  })
  it('연출 이미지: directionKey 우선, 없으면 direction-{프로젝트}-{노드}', () => {
    expect(directionImageKey({ id: 'n2', data: {} }, 'p1')).toBe('direction-p1-n2')
    expect(directionImageKey({ id: 'n2', data: { directionKey: 'direction-p0-n9-1' } }, 'p1')).toBe('direction-p0-n9-1')
  })
})

describe('서버 청소가 보는 경로 = 화면이 읽는 경로', () => {
  const p = {
    id: 'p1', user_id: 'u',
    nodes: [
      { id: 'a', type: 'referenceImage', data: { hasLocalImage: true } },
      { id: 'b', type: 'referenceImage', data: { hasLocalImage: true, imageKey: 'char-char-9' } },
      { id: 'c', type: 'textInput', data: { hasDirectionImage: true } },
      { id: 'd', type: 'textInput', data: { hasDirectionImage: true, directionKey: 'direction-p0-x-1' } },
      { id: 'e', type: 'textInput', data: { hasDirectionImage: false, directionKey: 'direction-old' } },
    ],
    characters: [
      { id: 'char-1', hasLocalImage: true },
      { id: 'char-2', hasLocalImage: true, imageKey: 'ref-a-1' },
      { id: 'char-3', resultUrl: 'https://x' },
    ],
  }
  it('모든 참조 경로를 화면 규칙과 똑같이 계산', () => {
    const expected = [
      refImageKey(p.nodes[0]), refImageKey(p.nodes[1]),
      directionImageKey(p.nodes[2], 'p1'), directionImageKey(p.nodes[3], 'p1'),
      charImageKey(p.characters[0]), charImageKey(p.characters[1]),
    ].map(k => `u/${k}`)
    expect(projectImagePaths(p).sort()).toEqual(expected.sort())
  })
})
