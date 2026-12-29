import { describe, expect, it } from 'vitest'
import { appendTurn, buildFeedbackMessage, earlierRequests, feedbackBase } from '../src/lib/feedbackChat'

const chat = [
  { role: 'user', text: '더 가까이' }, { role: 'claude', text: 'S1' },
  { role: 'user', text: '', retry: true }, { role: 'claude', text: 'S2' },
]

describe('feedbackBase', () => {
  it('대화가 없으면 지금 프롬프트를 고친다', () => expect(feedbackBase([], undefined, 'P')).toBe('P'))
  it('적용하지 않고 이어서 말하면 직전 제안을 고친다', () => expect(feedbackBase(chat, { prompt: 'P' }, 'P')).toBe('S2'))
  it('예전 제안을 적용했으면 적용한 것을 고친다', () => expect(feedbackBase(chat, { prompt: 'P' }, 'S1')).toBe('S1'))
  it('프롬프트를 직접 고쳤으면 고친 프롬프트를 쓴다', () => expect(feedbackBase(chat, { prompt: 'P' }, 'P 수정')).toBe('P 수정'))
})

describe('earlierRequests', () => {
  it('이어지는 대화면 이전 요청을 보내고 "다시 제안"은 뺀다', () => expect(earlierRequests(chat, { prompt: 'P' }, 'P')).toEqual(['더 가까이']))
  it('제안을 적용한 뒤에도 이어진다', () => expect(earlierRequests(chat, { prompt: 'P' }, 'S1')).toEqual(['더 가까이']))
  it('프롬프트가 따로 바뀌었으면 보내지 않는다', () => expect(earlierRequests(chat, { prompt: 'P' }, 'X')).toEqual([]))
})

describe('buildFeedbackMessage', () => {
  it('없는 항목은 빼고 만든다', () =>
    expect(buildFeedbackMessage({ base: 'P', text: 'F' })).toBe('Original prompt:\nP\n\nUser feedback:\nF'))
  it('다시 제안이면 직전 제안과 글자 수 제한을 알려준다', () => {
    const m = buildFeedbackMessage({ base: 'P', text: '', previous: 'S1', charLimit: 2500 })
    expect(m).toContain('(see the attached reference images)')
    expect(m).toContain('S1')
    expect(m).toContain('2500')
  })
})

it('appendTurn 은 최근 12개만 남긴다', () => {
  let c = []
  for (let i = 0; i < 10; i++) c = appendTurn(c, { role: 'user', text: `q${i}` }, `a${i}`)
  expect(c).toHaveLength(12)
  expect(c.at(-1)).toEqual({ role: 'claude', text: 'a9' })
  expect(c[0].text).toBe('q4')
})
