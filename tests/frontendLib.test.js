import { describe, expect, it } from 'vitest'
import { friendlyError } from '../src/lib/friendlyError'
import { appendResult, ownHistory, ownJobIdOf, ownResultUrl } from '../src/lib/nodeResult'
import { calcHiggsfieldCredits } from '../src/lib/higgsfieldCredits'
import { applyEdits, checkFix, parseEdits, wordDiff } from '../src/lib/safetyFix'
import { buildScene, resetInProgressNodes } from '../src/lib/initialCanvas'

describe('friendlyError', () => {
  it('빈 메시지', () => {
    expect(friendlyError('')).toMatch(/알 수 없는 오류/)
  })
  it('Kling 엘리먼트 초과는 과부하가 아니라 실제 이유를 보여준다', () => {
    const msg = 'kling3_0 backend request failed (422): kling_element_ids: List should have at most 3 items after validation, not 4'
    expect(friendlyError(msg)).toBe('이 모델은 엘리먼트(@이름)를 최대 3개까지 넣을 수 있습니다. 지금 4개입니다. 줄이거나 다른 모델로 다시 생성해주세요.')
  })
  it('그 밖의 4xx 거절도 이유를 그대로', () => {
    expect(friendlyError('Error starting generation: request failed (400): prompt too long')).toBe('Higgsfield가 요청을 거절했습니다 (400): prompt too long')
  })
  it('5xx·시작 실패는 과부하', () => {
    expect(friendlyError('Error starting generation')).toMatch(/과부하/)
    expect(friendlyError('HTTP 520')).toMatch(/일시적으로 응답하지/)
  })
  it('로그인·권한·크레딧·네트워크', () => {
    expect(friendlyError('Unauthorized')).toMatch(/로그인이 만료/)
    expect(friendlyError('Forbidden')).toMatch(/사용 권한이 없/)
    expect(friendlyError('insufficient credits')).toMatch(/크레딧이 부족/)
    expect(friendlyError('Failed to fetch')).toMatch(/네트워크/)
  })
  it('모르는 메시지는 그대로', () => {
    expect(friendlyError('뭔가 이상함')).toBe('뭔가 이상함')
  })
})

describe('노드 결과 이력', () => {
  const img = 'https://x/a.png', img2 = 'https://x/b.png', vid = 'https://x/v.mp4'

  it('비디오 노드에 섞여 들어온 이미지(첫 프레임)는 자기 결과가 아니다', () => {
    expect(ownHistory({ type: 'video', resultUrl: img })).toEqual([])
    expect(ownResultUrl({ type: 'video', resultUrl: img })).toBeNull()
  })
  it('이력이 없던 옛 노드는 현재 결과를 이력으로 본다', () => {
    expect(ownHistory({ type: 'image', resultUrl: img })).toEqual([img])
  })
  it('resultUrl 이 이력에 없으면 resultIndex, 그것도 없으면 마지막', () => {
    const data = { type: 'image', resultUrl: vid, resultHistory: [img, img2], resultIndex: 0 }
    expect(ownResultUrl(data)).toBe(img)
    expect(ownResultUrl({ ...data, resultIndex: 9 })).toBe(img2)
  })
  it('새 결과를 붙이면 최근 5개만 남기고 마지막을 고른다', () => {
    const history = [1, 2, 3, 4, 5].map(n => `https://x/${n}.png`)
    const next = appendResult({ type: 'image', resultHistory: history }, img)
    expect(next.resultHistory).toHaveLength(5)
    expect(next.resultHistory.at(-1)).toBe(img)
    expect(next.resultHistory[0]).toBe('https://x/2.png')
    expect(next.resultIndex).toBe(4)
  })
  it('자기가 제출한 작업 id: ownJobId 우선, 없으면 생성 시작 기록이 있을 때만 jobId', () => {
    expect(ownJobIdOf({ ownJobId: 'a', jobId: 'b' })).toBe('a')
    expect(ownJobIdOf({ jobId: 'b', generatingStartedAt: 1 })).toBe('b')
    expect(ownJobIdOf({ jobId: 'b' })).toBeNull()
  })
})

describe('크레딧 계산', () => {
  it('Kling 3.0: 소리 켜면 더 비싸다', () => {
    expect(calcHiggsfieldCredits({ type: 'video', duration: 5 })).toBe(7.5)
    expect(calcHiggsfieldCredits({ type: 'video', duration: 5, sound: 'on' })).toBe(10)
  })
  it('Seedance: 4초가 첫 칸, 15초를 넘으면 마지막 칸', () => {
    const at = d => calcHiggsfieldCredits({ type: 'video', videoModel: 'seedance_2_0', duration: d })
    expect(at(4)).toBe(at(1))
    expect(at(20)).toBe(at(15))
    expect(at(5)).toBeGreaterThan(at(4))
  })
  it('Happy Wan: 1초당 480p 1 / 720p 2 / 1080p 4, 오디오 무관, 화질 없으면 720p', () => {
    const at = (duration, resolution, sound) => calcHiggsfieldCredits({ type: 'video', videoModel: 'happy_wan', duration, resolution, sound })
    expect(at(2, '480p')).toBe(2)
    expect(at(2, '720p')).toBe(4)
    expect(at(2, '1080p')).toBe(8)
    expect(at(45, '1080p')).toBe(180)
    expect(at(10, '720p', 'on')).toBe(at(10, '720p', 'off'))
    expect(at(10)).toBe(20)
  })
  it('Kling 4.5: 1초당 480p 1 / 1080p 2.5, 화질 없거나 720p 면 1080p', () => {
    const at = (duration, resolution) => calcHiggsfieldCredits({ type: 'video', videoModel: 'kling_4_5_preview', duration, resolution })
    expect(at(3, '480p')).toBe(3)
    expect(at(45, '480p')).toBe(45)
    expect(at(3, '1080p')).toBe(7.5)
    expect(at(4, '1080p')).toBe(10)
    expect(at(45, '1080p')).toBe(112.5)
    expect(at(10)).toBe(25)
    expect(at(10, '720p')).toBe(25)
  })
  it('이미지: GPT Image 2 는 품질별, 나노바나나는 해상도별', () => {
    expect(calcHiggsfieldCredits({ type: 'image' })).toBe(4)
    expect(calcHiggsfieldCredits({ type: 'image', quality: 'low' })).toBe(0.5)
    expect(calcHiggsfieldCredits({ type: 'image', model: 'nano_banana_pro', quality: '2k' })).toBe(2)
    expect(calcHiggsfieldCredits({ type: 'image', model: 'nano_banana_pro' })).toBe(0.5)
  })
})

describe('프롬프트 안전 수정', () => {
  it('JSON 앞뒤 잡담을 무시하고 edits 를 읽는다', () => {
    const edits = parseEdits('Sure!\n{"edits":[{"find":"bath","replace":"towel","reason":"노출"}]}\nDone')
    expect(edits).toHaveLength(1)
    expect(edits[0].replace).toBe('towel')
  })
  it('원래 없던 @멘션을 새로 넣으면 일반 표현으로 바꾼다', () => {
    const [e] = parseEdits('{"edits":[{"find":"a kid","replace":"@mina","replace_ko":"@mina"}]}')
    expect(e.replace).toBe('the character')
    expect(e.replace_ko).toBe('캐릭터')
  })
  it('읽을 수 없으면 오류', () => {
    expect(() => parseEdits('no json')).toThrow('수정 결과를 읽지 못했습니다')
    expect(() => parseEdits('{"edits": 3}')).toThrow()
  })
  it('같은 표현이 여러 번 나오면 모두 바꾸고, 못 찾은 것은 알려 준다', () => {
    const r = applyEdits('a bath, then a bath.', [{ find: 'bath', replace: 'walk' }, { find: 'zzz', replace: 'y' }])
    expect(r.after).toBe('a walk, then a walk.')
    expect(r.notFound).toEqual(['zzz'])
    expect(r.segments.map(g => g.same ?? g.del).join('')).toBe('a bath, then a bath.')
  })
  it('겹치는 편집은 먼저 온 것만 적용', () => {
    const r = applyEdits('red car', [{ find: 'red car', replace: 'blue van' }, { find: 'car', replace: 'bike' }])
    expect(r.after).toBe('blue van')
  })
  it('@멘션·대사·글자 수가 바뀌면 막는다', () => {
    expect(checkFix('@mina runs', 'she runs')).toMatch(/@멘션/)
    expect(checkFix('Dialogue: "안녕"', 'Dialogue: "잘 가"')).toMatch(/대사/)
    expect(checkFix('abc', 'abcdef', 4)).toMatch(/글자 수/)
    expect(checkFix('@mina in a bath', '@mina in a park', 100)).toBeNull()
  })
  it('바뀐 단어만 표시하고, 사이에 낀 짧은 말은 한 덩어리로 합친다', () => {
    expect(wordDiff('a red car', 'a blue car')).toEqual([
      { type: 'same', text: 'a ' }, { type: 'del', text: 'red' }, { type: 'add', text: 'blue' }, { type: 'same', text: ' car' },
    ])
    const parts = wordDiff('girl in the bath', 'boy in the park')
    expect(parts.filter(p => p.type === 'del')).toHaveLength(1)
  })
})

describe('씬 만들기·불러오기', () => {
  it('씬 번호만큼 아래로 내려가고, 모든 노드·연결 id 가 겹치지 않는다', () => {
    const s1 = buildScene(1), s3 = buildScene(3)
    const y = s => s.nodes.find(n => n.type === 'higgsfieldNode').position.y
    expect(y(s3) - y(s1)).toBe(2000)
    const ids = s1.nodes.map(n => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of s1.edges) {
      if (e.source !== 'styleAnchor') expect(ids).toContain(e.source)
      expect(ids).toContain(e.target)
    }
  })
  it('기본값을 넘기면 반영되고, Seedance 면 Seedance 용 프롬프트 노드가 된다', () => {
    const s = buildScene(1, { model: 'gpt_image_2' }, { videoModel: 'seedance_2_0', duration: 8 })
    const img = s.nodes.find(n => n.data.type === 'image')
    const vid = s.nodes.find(n => n.data.type === 'video')
    expect(img.data.model).toBe('gpt_image_2')
    expect(vid.data.duration).toBe(8)
    expect(s.nodes.find(n => n.id.startsWith('claudeVideo-')).data.promptType).toBe('claudeSeedance')
  })
  it('불러올 때 진행 중 상태를 풀되, 작업 id 가 있으면 결과를 다시 기다리도록 남긴다', () => {
    const out = resetInProgressNodes([
      { id: 'a', data: { status: 'generating', jobId: 'j' } },
      { id: 'b', data: { status: 'generating', error: 'x' } },
      { id: 'c', data: { status: 'loading' } },
      { id: 'd', data: { status: 'done' } },
    ])
    expect(out.map(n => n.data.status)).toEqual(['generating', 'idle', 'idle', 'done'])
    expect(out[1].data.error).toBeUndefined()
  })
})
