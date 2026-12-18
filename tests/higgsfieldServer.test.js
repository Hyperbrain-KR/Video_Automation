import { describe, expect, it, vi } from 'vitest'
import {
  extractJobId, extractMediaId, extractResultUrl, isHiggsfieldAuthError, isHiggsfieldCreditError,
  referenceLimitError,
  toKling45ImageRefs,
} from '../server/higgsfieldResult.js'
import { createElementResolver, truncateKeepingPlaceholders } from '../server/higgsfieldElements.js'
import { blockCode, blockMessage } from '../server/higgsfieldBlock.js'

const text = t => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t) }] })
const UUID = '123e4567-e89b-42d3-a456-426614174000'

describe('Higgsfield 오류 구분', () => {
  it('로그인 만료 문구', () => {
    expect(isHiggsfieldAuthError('Error: Invalid or expired token')).toBe(true)
    expect(isHiggsfieldAuthError('Please re-authorize')).toBe(true)
    expect(isHiggsfieldAuthError('timeout')).toBe(false)
  })
  it('크레딧 부족 문구', () => {
    expect(isHiggsfieldCreditError('Insufficient credits for this job')).toBe(true)
    expect(isHiggsfieldCreditError('402 Payment Required')).toBe(true)
    expect(isHiggsfieldCreditError('nsfw')).toBe(false)
  })
})

describe('작업 id 읽기', () => {
  it('JSON 의 job_id 를 id 보다 먼저 본다', () => {
    expect(extractJobId(text({ id: 'x', job_id: 'job-1' }))).toBe('job-1')
    expect(extractJobId(text({ id: 'x' }))).toBe('x')
  })
  it('JSON 이 아니면 글 속의 UUID 를 찾는다', () => {
    expect(extractJobId(text(`Job started: ${UUID}`))).toBe(UUID)
  })
  it('JSON 인데 id 가 없으면 다른 필드의 UUID 를 잘못 집지 않는다', () => {
    expect(extractJobId(text({ user: UUID }))).toBeNull()
  })
  it('미디어 id 는 id 를 media_id 보다 먼저 본다', () => {
    expect(extractMediaId(text({ media_id: 'm', id: 'i' }))).toBe('i')
    expect(extractMediaId(text({ media_id: 'm' }))).toBe('m')
    expect(extractMediaId({ content: [{ type: 'image', url: 'x' }] })).toBeNull()
  })
})

describe('결과 주소 읽기', () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})

  it('image/video 항목의 url', () => {
    expect(extractResultUrl({ content: [{ type: 'video', url: 'https://a/v.mp4' }] })).toBe('https://a/v.mp4')
  })
  it('JSON 의 여러 필드 이름 중 하나', () => {
    expect(extractResultUrl(text({ result: { media_url: 'https://cdn.x/y' } }))).toBe('https://cdn.x/y')
    expect(extractResultUrl(text({ outputs: [{ url: 'https://o/1.png' }] }))).toBe('https://o/1.png')
  })
  it('http 로 시작하지 않는 값은 무시하고 정규식으로 찾는다', () => {
    expect(extractResultUrl(text('done → https://d8j0.cloudfront.net/abc/out.mp4?sig=1 end'))).toBe('https://d8j0.cloudfront.net/abc/out.mp4?sig=1')
  })
  it('없으면 null', () => {
    expect(extractResultUrl(text({ status: 'queued' }))).toBeNull()
  })
})

describe('참조 개수 제한', () => {
  it('Kling 3.0 은 엘리먼트 3개까지', () => {
    expect(referenceLimitError('kling3_0', 2, 3)).toBeNull()
    expect(referenceLimitError('kling3_0', 0, 4)).toMatch(/최대 3개.*지금 4개.*1개를 빼거나/)
  })
  it('Seedance 는 이미지+엘리먼트 합쳐 9개까지', () => {
    expect(referenceLimitError('seedance_2_0', 5, 4)).toBeNull()
    expect(referenceLimitError('seedance_2_0', 6, 4)).toMatch(/지금 10개입니다 \(레퍼런스 이미지 6개 \+ 엘리먼트 4개\)\. 1개를/)
  })
  it('Happy Wan 은 이미지+엘리먼트 합쳐 50개까지', () => {
    expect(referenceLimitError('happy_wan', 45, 5)).toBeNull()
    expect(referenceLimitError('happy_wan', 48, 3)).toMatch(/Happy Wan.*지금 51개.*1개를/)
  })
  it('Kling 4.5 는 레퍼런스 이미지 10개까지', () => {
    expect(referenceLimitError('kling_4_5_preview', 10, 5)).toBeNull()
    expect(referenceLimitError('kling_4_5_preview', 11, 0)).toMatch(/Kling 4\.5.*지금 11개.*1개를 끈/)
  })
  it('Kling 4.5: @imageN 을 <<<image_N>>> 로, 엘리먼트 이름은 그대로', () => {
    expect(toKling45ImageRefs('@image1 hugs @image12 near @imageBox and @image2-cat'))
      .toBe('<<<image_1>>> hugs <<<image_12>>> near @imageBox and @image2-cat')
  })
  it('다른 모델은 제한하지 않는다', () => {
    expect(referenceLimitError('veo', 20, 20)).toBeNull()
  })
})

describe('차단 사유', () => {
  it('저작권과 안전 차단을 구분한다', () => {
    expect(blockCode('status: ip_detected')).toBe('IP')
    expect(blockCode('nsfw')).toBe('SAFETY')
    expect(blockCode('failed')).toBeNull()
    expect(blockMessage('IP')).toMatch(/저작권/)
    expect(blockMessage('IMAGE_NSFW')).toMatch(/이미지가 원인/)
    expect(blockMessage('SAFETY')).toMatch(/안전 시스템/)
  })
})

describe('엘리먼트 @이름 → <<<id>>>', () => {
  const page = items => ({ structuredContent: { items, next_cursor: null } })
  const resolver = items => createElementResolver(vi.fn(async () => page(items)))

  it('이름을 id 자리표시자로 바꾸고, 프레임 참조는 그대로 둔다', async () => {
    const { resolveElementMentions } = resolver([{ id: 'E1', name: 'mina' }])
    const r = await resolveElementMentions('@Mina walks. @image1 @StartFrame')
    expect(r.prompt).toBe('<<<E1>>> walks. @image1 @StartFrame')
    expect(r.resolved).toEqual(['Mina'])
    expect(r.unresolved).toEqual([])
  })
  it('예전 밑줄 형식 @start_frame 은 @StartFrame 으로 바꾸고 엘리먼트로 찾지 않는다', async () => {
    const { resolveElementMentions } = resolver([{ id: 'E1', name: 'mina' }])
    const r = await resolveElementMentions('From @start_frame, @Mina turns. End on @end_frame.')
    expect(r.prompt).toBe('From @StartFrame, <<<E1>>> turns. End on @EndFrame.')
    expect(r.unresolved).toEqual([])
  })
  it('예전 @Start Frame 은 @StartFrame 으로 바꾸고 "Start" 를 엘리먼트로 오인하지 않는다', async () => {
    const { resolveElementMentions } = resolver([{ id: 'E9', name: 'start' }])
    const r = await resolveElementMentions('@Start Frame then @start walks')
    expect(r.prompt).toBe('@StartFrame then <<<E9>>> walks')
  })
  it('하이픈 뒤에 붙은 말은 떼어 찾고 뒤에 다시 붙인다', async () => {
    const { resolveElementMentions } = resolver([{ id: 'E2', name: 'mm_c_01' }])
    expect((await resolveElementMentions('@mm_c_01-style')).prompt).toBe('<<<E2>>>-style')
  })
  it('같은 이름이 여럿이면 가장 최근 것', async () => {
    const { resolveElementMentions } = resolver([
      { id: 'OLD', name: 'mina', created_at: 1 }, { id: 'NEW', name: 'mina', created_at: 2 },
    ])
    expect((await resolveElementMentions('@mina')).prompt).toBe('<<<NEW>>>')
  })
  it('못 찾은 이름은 남겨 두고 알려 준다 (한 번 새로 받아 본 뒤)', async () => {
    const call = vi.fn(async () => page([]))
    const { resolveElementMentions } = createElementResolver(call)
    const r = await resolveElementMentions('@ghost and @ghost')
    expect(r.prompt).toBe('@ghost and @ghost')
    expect(r.unresolved).toEqual(['ghost'])
    expect(call).toHaveBeenCalledTimes(2)
  })
})

describe('자리표시자를 깨지 않고 자르기', () => {
  it('짧으면 그대로', () => {
    expect(truncateKeepingPlaceholders('abc', 10)).toBe('abc')
  })
  it('<<<id>>> 중간에서 잘리면 그 자리표시자 앞까지만 남긴다', () => {
    expect(truncateKeepingPlaceholders('hello <<<ELEMENT>>> world', 12)).toBe('hello ')
  })
  it('온전한 자리표시자 뒤에서 자르면 그대로 둔다', () => {
    expect(truncateKeepingPlaceholders('<<<E>>> world', 9)).toBe('<<<E>>> w')
  })
})
