import { describe, it, expect } from 'vitest'
import { applyDownloadEvent, downloadPercent } from '../src/lib/desktopDownloads'

describe('applyDownloadEvent', () => {
  it('새 다운로드를 추가하고 진행 상황을 갱신한다', () => {
    let list = applyDownloadEvent([], { id: 1, state: 'progressing', filename: '01.mp4', received: 0, total: 100 })
    list = applyDownloadEvent(list, { id: 1, state: 'progressing', received: 40, total: 100 })
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ filename: '01.mp4', received: 40 })
  })

  it('끝난 뒤 늦게 온 진행 이벤트는 무시한다', () => {
    let list = applyDownloadEvent([], { id: 1, state: 'completed', filename: '01.mp4', received: 100, total: 100 })
    list = applyDownloadEvent(list, { id: 1, state: 'progressing', received: 90, total: 100 })
    expect(list[0].state).toBe('completed')
  })

  it('여러 다운로드를 따로 관리한다', () => {
    let list = applyDownloadEvent([], { id: 1, state: 'progressing' })
    list = applyDownloadEvent(list, { id: 2, state: 'failed' })
    expect(list.map(d => [d.id, d.state])).toEqual([[1, 'progressing'], [2, 'failed']])
  })
})

describe('downloadPercent', () => {
  it('크기를 모르면 null', () => expect(downloadPercent({ received: 10, total: 0 })).toBeNull())
  it('백분율을 내림하고 100을 넘지 않는다', () => {
    expect(downloadPercent({ received: 455, total: 1000 })).toBe(45)
    expect(downloadPercent({ received: 2000, total: 1000 })).toBe(100)
  })
})
