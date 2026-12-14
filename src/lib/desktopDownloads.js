// 데스크톱 앱에서 생성 결과를 앱이 직접 내려받게 하고, 진행 상황을 모아 둔다.
// 브라우저에서는 쓰이지 않는다 (예전처럼 브라우저 다운로드).
import { useSyncExternalStore } from 'react'

const desktop = () => (typeof window !== 'undefined' ? window.canvasDesktop : undefined)

export const canDesktopDownload = () => !!desktop()?.features?.includes('download')

export function startDesktopDownload(url) {
  return desktop().download(url)
}

export const showDownloadInFolder = id => desktop()?.showDownload(id)
export const cancelDownload = id => desktop()?.cancelDownload(id)

// ── 진행 상황 목록 (순수 함수: 테스트용으로 따로 둔다) ─────────────────────────
const FINISHED = new Set(['completed', 'failed', 'cancelled'])

export function applyDownloadEvent(list, ev) {
  const i = list.findIndex(d => d.id === ev.id)
  const prev = i >= 0 ? list[i] : null
  // 끝난 항목에 늦게 도착한 진행 이벤트는 무시
  if (prev && FINISHED.has(prev.state) && !FINISHED.has(ev.state)) return list
  const next = { ...prev, ...ev }
  if (i < 0) return [...list, next]
  const copy = list.slice()
  copy[i] = next
  return copy
}

export function downloadPercent(d) {
  if (!d.total) return null
  return Math.min(100, Math.floor((d.received / d.total) * 100))
}

// ── 화면용 저장소 ─────────────────────────────────────────────────────────────
const HIDE_AFTER = { completed: 6000, cancelled: 1500 }
let items = []
const listeners = new Set()
let unsubscribe = null

function set(nextItems) {
  items = nextItems
  listeners.forEach(l => l())
}

export function dismissDownload(id) {
  set(items.filter(d => d.id !== id))
}

function onEvent(ev) {
  set(applyDownloadEvent(items, ev))
  const delay = HIDE_AFTER[ev.state]
  if (delay) setTimeout(() => dismissDownload(ev.id), delay)
}

function subscribe(listener) {
  listeners.add(listener)
  if (!unsubscribe && desktop()?.onDownloadEvent) unsubscribe = desktop().onDownloadEvent(onEvent)
  return () => {
    listeners.delete(listener)
    if (!listeners.size && unsubscribe) { unsubscribe(); unsubscribe = null }
  }
}

export function useDesktopDownloads() {
  return useSyncExternalStore(subscribe, () => items, () => items)
}
