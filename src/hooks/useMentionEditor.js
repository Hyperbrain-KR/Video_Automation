import { useRef, useState, useEffect, useLayoutEffect, useCallback } from 'react'
import { apiFetch } from '../lib/config'
import { mentionRegex } from '../lib/mentions'

// ── Higgsfield Elements 모듈 레벨 캐시 ──────────────────────────────────────
// @ 를 칠 때 캐시를 바로 보여 주고, 오래됐으면 뒤에서 새로 받아 목록을 갱신한다.
// (Higgsfield 웹에서 새로 등록한 엘리먼트가 새로고침 전까지 안 보이던 문제)
const ELEMS_FRESH_MS = 15_000
let _hfElems = null  // null = 아직 미조회
let _hfAt = 0
let _hfFetching = null

export function invalidateElementsCache() {
  _hfElems = null
  _hfAt = 0
}

function refreshElements() {
  if (_hfFetching) return _hfFetching
  _hfFetching = apiFetch('/api/higgsfield/elements')
    .then(r => r.json())
    .then(d => {
      if (Array.isArray(d.elements)) { _hfElems = d.elements; _hfAt = Date.now() }
      return true
    })
    .catch(() => false)
    .finally(() => { _hfFetching = null })
  return _hfFetching
}

// ── @mention 스팬 CSS 한 번만 주입 ─────────────────────────────────────────
let _stylesInjected = false
function ensureStyles() {
  if (_stylesInjected || typeof document === 'undefined') return
  _stylesInjected = true
  const s = document.createElement('style')
  s.textContent = `
    .rf-mention {
      color: #C8F135;
      background: rgba(200,241,53,0.12);
      border: 1px solid rgba(200,241,53,0.28);
      border-radius: 3px;
      padding: 0 3px 1px;
      font-weight: 700;
      cursor: default;
      user-select: text;
      display: inline;
      line-height: inherit;
      font-size: inherit;
    }
    :root[data-theme="light"] .rf-mention {
      color: #4e7a00;
      background: rgba(78,122,0,0.12);
      border: 1px solid rgba(78,122,0,0.28);
    }
    @media (prefers-color-scheme: light) {
      :root:not([data-theme="dark"]) .rf-mention {
        color: #4e7a00;
        background: rgba(78,122,0,0.12);
        border: 1px solid rgba(78,122,0,0.28);
      }
    }
  `
  document.head.appendChild(s)
}

// ── 텍스트 → innerHTML 변환 (줄바꿈 보존 + @name 하이라이트) ────────────────
function textToHtml(text) {
  if (!text) return ''
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return escaped
    .split('\n')
    .map(line => line.replace(
      mentionRegex(),
      m => `<span class="rf-mention" contenteditable="false">${m}</span>`
    ))
    .join('<br>')
}

// innerText로 순수 텍스트 추출 (줄바꿈 보존, \u00A0 정규화)
function extractText(el) {
  return (el.innerText ?? el.textContent ?? '').replace(/\u00A0/g, ' ')
}

// ── 훅 ────────────────────────────────────────────────────────────────────
export function useMentionEditor({ value, onChange, frameItems = [], resetKey }) {
  const editorRef = useRef(null)
  const _dropActive = useRef(false)  // 드롭다운 내부 클릭(스크롤 포함) 감지용

  const [dropOpen, setDropOpen]       = useState(false)
  const [dropItems, setDropItems]     = useState([])
  const [dropFocused, setDropFocused] = useState(-1)
  const [dropQuery, setDropQuery]     = useState('')
  const [dropLoading, setDropLoading] = useState(false)  // 엘리먼트 목록 받는 중
  const [dropLoadFailed, setDropLoadFailed] = useState(false)

  useEffect(() => { ensureStyles() }, [])

  // 프로젝트 전환 시 DOM을 현재 value로 강제 동기화
  // resetKey === undefined 뿐 아니라 null도 허용 (projectId가 null인 초기 상태 대응)
  useLayoutEffect(() => {
    if (!editorRef.current) return
    editorRef.current.innerHTML = textToHtml(value ?? '')
  }, [resetKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // frameItems 변경(썸네일 로드, 모드 전환)·엘리먼트 목록 새로 받음 → 열린 드롭다운 자동 갱신
  const [elemsVersion, setElemsVersion] = useState(0)
  useEffect(() => {
    if (!dropOpen) return
    const q = dropQuery.toLowerCase()
    const filteredFrames = frameItems.filter(fi =>
      fi.name.slice(1).toLowerCase().includes(q)
    ).map(fi => ({ ...fi, isFrame: true }))
    const filteredElems = (_hfElems ?? []).filter(e =>
      e.name.slice(1).toLowerCase().includes(q)
    )
    const combined = [...filteredFrames, ...filteredElems]
    setDropItems(combined) // eslint-disable-line react-hooks/set-state-in-effect
    setDropFocused(prev => Math.max(0, Math.min(prev, combined.length - 1)))
  }, [frameItems, elemsVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  // 외부 value 변경 → DOM 동기화 (프로젝트 전환, 연출 제안 적용 등) — 페인트 전 실행
  useLayoutEffect(() => {
    const el = editorRef.current
    if (!el) return
    const target = textToHtml(value ?? '')
    if (!target) {
      // value가 빈 문자열 — innerText는 숨겨진 요소에서 ''를 반환하므로 innerHTML로 직접 비교
      if (el.innerHTML !== '') el.innerHTML = ''
      return
    }
    const current = extractText(el)
    if (current === value) return
    el.innerHTML = target
  }, [value])

  // 커서 직전의 @query 정보 반환
  function getCaretInfo() {
    const sel = window.getSelection()
    if (!sel?.rangeCount) return null
    const range = sel.getRangeAt(0)
    let node   = range.startContainer
    let offset = range.startOffset

    // element-level 커서: 앞 형제 텍스트 노드 확인
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (offset === 0) return null
      const prev = node.childNodes[offset - 1]
      if (!prev || prev.nodeType !== Node.TEXT_NODE) return null
      node = prev; offset = prev.textContent.length
    }
    if (node.nodeType !== Node.TEXT_NODE) return null
    // .rf-mention 스팬 내부는 무시
    if (node.parentElement?.classList.contains('rf-mention')) return null

    const text = node.textContent.slice(0, offset)
    const m = text.match(/@([\w-]*)$/)
    if (!m) return null
    return { query: m[1], node, atOffset: offset - m[0].length, cursorOffset: offset }
  }

  // 사용자 입력 처리: value 업데이트 + @ 드롭다운 트리거
  const handleInput = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const text = extractText(el)
    onChange(text)

    const info = getCaretInfo()
    if (!info) { setDropOpen(false); return }

    const q = info.query.toLowerCase()
    const applyFilter = (elems) => {
      const filteredFrames = frameItems.filter(fi =>
        fi.name.slice(1).toLowerCase().includes(q)
      ).map(fi => ({ ...fi, isFrame: true }))
      const filteredElems = (elems ?? []).filter(e =>
        e.name.slice(1).toLowerCase().includes(q)
      )
      const combined = [...filteredFrames, ...filteredElems]
      setDropItems(combined)
      setDropFocused(combined.length > 0 ? 0 : -1)
      setDropQuery(info.query)
      setDropOpen(true)
    }

    // 가진 목록으로 바로 보여 주고, 오래됐으면 새로 받아 드롭다운을 갱신한다
    applyFilter(_hfElems ?? [])
    if (_hfElems === null || Date.now() - _hfAt > ELEMS_FRESH_MS) {
      setDropLoading(true)
      setDropLoadFailed(false)
      refreshElements().then(ok => {
        setDropLoading(false)
        setDropLoadFailed(!ok)
        if (ok) setElemsVersion(v => v + 1)
      })
    }
  }, [onChange, frameItems])

  // 드롭다운에서 element 선택: @query → <span.rf-mention>@name</span> 교체
  const selectItem = useCallback((idx) => {
    if (idx < 0 || idx >= dropItems.length) return
    const element = dropItems[idx]
    const info = getCaretInfo()
    if (!info) { setDropOpen(false); return }

    const { node, atOffset, cursorOffset } = info
    const parent = node.parentNode

    const textBefore = node.textContent.slice(0, atOffset)
    const textAfter  = node.textContent.slice(cursorOffset)

    const beforeNode = textBefore ? document.createTextNode(textBefore) : null
    const span = document.createElement('span')
    span.className = 'rf-mention'
    span.setAttribute('contenteditable', 'false')
    span.textContent = element.name  // 이미 @ 포함
    const spaceNode = document.createTextNode(' ')
    const afterNode = textAfter ? document.createTextNode(textAfter) : null

    // before → span → space → after 순서로 ref 직전에 삽입
    const ref = node.nextSibling
    node.remove()
    const ins = (n) => { if (n) ref ? parent.insertBefore(n, ref) : parent.appendChild(n) }
    ins(beforeNode); ins(span); ins(spaceNode); ins(afterNode)

    // 커서를 삽입된 멘션 직후로 이동
    const sel = window.getSelection()
    const r = document.createRange()
    r.setStart(spaceNode, 1); r.collapse(true)
    sel.removeAllRanges(); sel.addRange(r)
    editorRef.current?.focus()

    onChange(extractText(editorRef.current))
    setDropOpen(false)
    setDropItems([])
    setDropFocused(-1)
  }, [dropItems, onChange])

  // 드롭다운 키보드 처리 — 처리했으면 true 반환 (노드의 keydown이 추가로 실행되지 않도록)
  const handleMentionKeyDown = useCallback((e) => {
    if (!dropOpen) return false
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setDropFocused(f => Math.min(f + 1, dropItems.length - 1))
      return true
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setDropFocused(f => Math.max(f - 1, 0))
      return true
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && dropFocused >= 0 && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      selectItem(dropFocused)
      return true
    }
    if (e.key === 'Escape') {
      setDropOpen(false)
      return true
    }
    return false
  }, [dropOpen, dropFocused, dropItems.length, selectItem])

  // 드롭다운 컨테이너 mousedown → blur 무시 처리
  const handleDropMouseDown = useCallback(() => {
    _dropActive.current = true
  }, [])

  const handleBlur = useCallback(() => {
    setTimeout(() => {
      if (_dropActive.current) {
        _dropActive.current = false
        editorRef.current?.focus()
        return
      }
      setDropOpen(false)
    }, 160)
  }, [])

  return {
    editorRef,
    handleInput,
    handleMentionKeyDown,
    handleDropMouseDown,
    handleBlur,
    dropOpen,
    dropItems,
    dropFocused,
    dropQuery,
    dropLoading,
    dropLoadFailed,
    selectItem,
  }
}
