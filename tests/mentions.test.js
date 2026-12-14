import { describe, it, expect } from 'vitest'
import { mentionRegex, mentionTokens, normalizeFrameMentions } from '../src/lib/mentions'

describe('@멘션 규칙', () => {
  it('@Start Frame 은 띄어쓰기 포함 한 덩어리', () => {
    expect('From @Start Frame, @mina walks'.match(mentionRegex())).toEqual(['@Start Frame', '@mina'])
  })
  it('Claude 에 넘길 목록: 예전 밑줄 형식은 바른 표기로, @ 가 들어간 엘리먼트 이름은 한 덩어리', () => {
    expect(mentionTokens('@start_frame 에서 @10@4_pixel_mm 이 @Start Frame 으로')).toEqual(['@Start Frame', '@10@4_pixel_mm'])
  })
  it('normalizeFrameMentions', () => {
    expect(normalizeFrameMentions('@start_frame @END_FRAME @start frame')).toBe('@Start Frame @End Frame @Start Frame')
  })
})
