import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react'
import { useReactFlow } from '@xyflow/react'
import { ownResultUrl } from '../lib/nodeResult'

const STATUS_DOT = {
  done:       { color: '#22c55e', glow: '0 0 6px #22c55e', pulse: false },
  generating: { color: '#F59E0B', glow: '0 0 6px #F59E0B', pulse: true },
  loading:    { color: '#F59E0B', glow: '0 0 6px #F59E0B', pulse: true },
  error:      { color: '#E34054', glow: '0 0 6px #E34054', pulse: false },
  auth_error: { color: '#E34054', glow: '0 0 6px #E34054', pulse: false },
  idle:       { color: 'rgba(180,180,200,0.5)', glow: 'none', pulse: false },
}

function sceneStatus(imgStatus, vidStatus) {
  if (vidStatus === 'done') return 'done'
  if (imgStatus === 'generating' || vidStatus === 'generating') return 'generating'
  if (imgStatus === 'loading'    || vidStatus === 'loading')    return 'loading'
  if (imgStatus === 'error'      || vidStatus === 'error')      return 'error'
  if (imgStatus === 'auth_error' || vidStatus === 'auth_error') return 'auth_error'
  if (imgStatus === 'done') return 'done'
  return 'idle'
}

const fmtTime = (d) => d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
const fmtDate = (iso) => {
  const d = new Date(iso)
  return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })
}

// ── 폴더 헬퍼 ─────────────────────────────────────────────────────────────
const FOLDER_KEY = 'canvas-folders'
const CREDITS_KEY = 'canvas-project-credits'
const genFolderId = () => `fld_${Date.now()}`

function buildFolderTree(folders, parentId = null) {
  return folders
    .filter(f => (f.parentId ?? null) === parentId)
    .sort((a, b) => b.name.localeCompare(a.name, 'ko', { numeric: true }))
    .map(f => ({ ...f, children: buildFolderTree(folders, f.id) }))
}

function getFolderDepth(folderId, folders) {
  let depth = 1, curr = folders.find(f => f.id === folderId)
  while (curr?.parentId) { curr = folders.find(f => f.id === curr.parentId); depth++ }
  return depth
}

function maxSubtreeDepth(folderId, folders) {
  const children = folders.filter(f => f.parentId === folderId)
  if (children.length === 0) return 1
  return 1 + Math.max(...children.map(c => maxSubtreeDepth(c.id, folders)))
}

function subtreeIds(folderId, folders) {
  const ids = new Set([folderId])
  const queue = [folderId]
  while (queue.length) {
    const cur = queue.shift()
    for (const f of folders) if (f.parentId === cur) { ids.add(f.id); queue.push(f.id) }
  }
  return ids
}

function loadCreditsByProject() {
  try {
    const raw = localStorage.getItem(CREDITS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

function saveCreditsByProject(map) {
  try { localStorage.setItem(CREDITS_KEY, JSON.stringify(map)) } catch { /* noop */ }
}

function loadFolderData() {
  try {
    const raw = localStorage.getItem(FOLDER_KEY)
    return raw ? JSON.parse(raw) : { folders: [], assignments: {} }
  } catch { return { folders: [], assignments: {} } }
}

function saveFolderData(data) {
  try { localStorage.setItem(FOLDER_KEY, JSON.stringify(data)) } catch { /* noop */ }
}

function groupByDate(projects) {
  const now = new Date()
  const todayStart     = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayStart = new Date(todayStart.getTime() - 86400000)
  const weekStart      = new Date(todayStart.getTime() - 6 * 86400000)
  const ORDER = ['오늘', '어제', '이번 주']
  const grouped = {}

  for (const p of projects) {
    const d    = new Date(p.updatedAt)
    const pDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    let key
    if      (pDay >= todayStart)     key = '오늘'
    else if (pDay >= yesterdayStart) key = '어제'
    else if (pDay >= weekStart)      key = '이번 주'
    else {
      const showYear = d.getFullYear() !== now.getFullYear()
      key = d.toLocaleDateString('ko-KR', { ...(showYear ? { year: 'numeric' } : {}), month: 'long' })
    }
    if (!grouped[key]) grouped[key] = []
    grouped[key].push(p)
  }

  const result = []
  for (const k of ORDER) if (grouped[k]) result.push({ label: k, projects: grouped[k] })
  for (const k of Object.keys(grouped)) {
    if (!ORDER.includes(k)) result.push({ label: k, projects: grouped[k] })
  }
  return result
}

const STYLES = `
  @keyframes spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  @keyframes sceneDotPulse {
    0%, 100% { opacity: 1;    transform: scale(1);    }
    50%       { opacity: 0.35; transform: scale(0.65); }
  }
  @keyframes sceneIconPulse {
    0%, 100% { opacity: 0.4; }
    50%       { opacity: 0.15; }
  }

  /* ─────────────────────────────────────────────────────
     상단 바 레이아웃
     bar = flex row; left = project area; right = scrollable scenes
     overflow: visible on bar → cards drop below freely
     overflow-x: clip on scenes area → horizontal clip only
  ───────────────────────────────────────────────────── */
  .scene-nav-bar {
    height: 72px;
    flex-shrink: 0;
    display: flex;
    align-items: stretch;
    position: relative;
    z-index: 10;
    overflow: visible;
    backdrop-filter: blur(28px) saturate(190%);
    -webkit-backdrop-filter: blur(28px) saturate(190%);
  }

  [data-theme="dark"] .scene-nav-bar {
    background: rgba(8, 13, 28, 0.85);
    border-bottom: 1px solid rgba(255,255,255,0.07);
    box-shadow: 0 2px 20px rgba(0,0,0,0.45), inset 0 -1px 0 rgba(255,255,255,0.03);
  }

  [data-theme="light"] .scene-nav-bar {
    background: rgba(238, 244, 255, 0.92);
    border-bottom: 1px solid rgba(0,0,0,0.07);
    box-shadow: 0 2px 20px rgba(0,0,0,0.07), inset 0 1px 0 rgba(255,255,255,0.95);
  }

  /* ── 왼쪽 프로젝트 영역 ── */
  .scene-nav-left {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    padding: 0 14px;
    min-width: 160px;
    position: relative;
  }
  [data-theme="dark"]  .scene-nav-left { border-right: 1px solid rgba(255,255,255,0.07); }
  [data-theme="light"] .scene-nav-left { border-right: 1px solid rgba(0,0,0,0.07); }

  /* ── 오른쪽 씬 스크롤 래퍼 (flex 아이템, 72px) ── */
  .scene-nav-scenes-wrap {
    flex: 1;
    position: relative;
    overflow: visible;
  }

  /* ── 실제 스크롤 컨테이너 (absolute, 96px = 72px 보이는 영역 + 24px 카드 확장 여유) ── */
  .scene-nav-scenes {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 96px;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }
  .scene-nav-scenes::-webkit-scrollbar { display: none; }

  /* 씬 내부 행 */
  .scene-nav-inner {
    display: flex;
    align-items: flex-start;
    padding-top: 6px;
    padding-inline: 14px;
    gap: 7px;
    width: max-content;
    min-height: 100%;
  }

  /* ── 씬 카드 래퍼: flex 레이아웃 담당 ── */
  .scene-card-wrap {
    flex-shrink: 0;
    width: 94px;
    height: 54px;
    position: relative;
    transition: width 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .scene-card-wrap:hover { width: 110px; }

  /* ── 씬 카드: absolute → 아래로 overflow ── */
  .scene-card {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 54px;
    border-radius: 9px;
    cursor: pointer;
    padding: 0;
    overflow: hidden;
    z-index: 1;
    transition:
      height       0.24s cubic-bezier(0.34, 1.56, 0.64, 1),
      box-shadow   0.22s ease,
      border-color 0.15s ease;
  }
  .scene-card-wrap:hover .scene-card { height: 80px; z-index: 20; }

  [data-theme="dark"] .scene-card {
    background: rgba(255,255,255,0.07);
    border: 1px solid rgba(255,255,255,0.12);
    box-shadow: 0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.09);
  }
  [data-theme="dark"] .scene-card-wrap:hover .scene-card {
    border-color: rgba(41,217,217,0.55);
    box-shadow: 0 12px 32px rgba(0,0,0,0.55), 0 0 0 1px rgba(41,217,217,0.3), inset 0 1px 0 rgba(255,255,255,0.14);
  }
  [data-theme="light"] .scene-card {
    background: rgba(255,255,255,0.88);
    border: 1px solid rgba(0,0,0,0.09);
    box-shadow: 0 2px 10px rgba(0,0,0,0.09), inset 0 1px 0 rgba(255,255,255,1);
  }
  [data-theme="light"] .scene-card-wrap:hover .scene-card {
    border-color: rgba(41,217,217,0.6);
    box-shadow: 0 12px 32px rgba(0,0,0,0.16), 0 0 0 1px rgba(41,217,217,0.35);
  }

  [data-theme="dark"] .scene-card-approved {
    border-color: rgba(34,197,94,0.7) !important;
    box-shadow: 0 0 0 1px rgba(34,197,94,0.35), 0 0 10px rgba(34,197,94,0.2), 0 2px 8px rgba(0,0,0,0.35) !important;
  }
  [data-theme="light"] .scene-card-approved {
    border-color: rgba(34,197,94,0.8) !important;
    box-shadow: 0 0 0 1px rgba(34,197,94,0.3), 0 0 8px rgba(34,197,94,0.15), 0 2px 10px rgba(0,0,0,0.09) !important;
  }

  .scene-card-empty {
    width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: center;
  }
  [data-theme="dark"]  .scene-card-empty { background: rgba(20, 28, 50, 0.7); }
  [data-theme="light"] .scene-card-empty { background: rgba(215, 224, 245, 0.6); }

  .scene-card-label {
    position: absolute;
    bottom: 0; left: 0; right: 0;
    padding: 3px 6px 4px;
    display: flex; align-items: center; justify-content: space-between;
  }
  [data-theme="dark"]  .scene-card-label { background: linear-gradient(to top, rgba(0,0,0,0.76) 0%, transparent 100%); }
  [data-theme="light"] .scene-card-label { background: rgba(220,228,248,0.92); border-top: 1px solid rgba(0,0,0,0.06); }

  .scene-label-text { font-size: 9px; font-weight: 800; letter-spacing: 0.04em; line-height: 1; }
  [data-theme="dark"]  .scene-label-text { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
  [data-theme="light"] .scene-label-text { color: rgba(20,30,70,0.82); }

  /* ── 씬 삭제 버튼 ── */
  .scene-delete-btn {
    position: absolute; top: 4px; right: 4px; z-index: 30;
    width: 16px; height: 16px; border-radius: 50%;
    border: none; cursor: pointer; font-size: 9px; line-height: 1;
    display: flex; align-items: center; justify-content: center;
    opacity: 0; transition: opacity 0.15s, transform 0.15s;
    pointer-events: none;
    background: rgba(227,64,84,0.85);
    color: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,0.4);
  }
  .scene-card-wrap:hover .scene-delete-btn {
    opacity: 1; pointer-events: auto;
  }
  .scene-delete-btn:hover { transform: scale(1.15); background: #E34054; }

  /* ── 씬 삭제 확인 오버레이 ── */
  .scene-confirm-overlay {
    position: absolute; inset: 0; z-index: 25; border-radius: 8px;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 5px;
    backdrop-filter: blur(4px);
  }
  [data-theme="dark"]  .scene-confirm-overlay { background: rgba(10,15,30,0.88); }
  [data-theme="light"] .scene-confirm-overlay { background: rgba(220,228,248,0.92); }

  /* ── + 씬 추가 버튼 ── */
  .scene-add-btn {
    flex-shrink: 0;
    height: 54px; padding-inline: 16px;
    border-radius: 9px; cursor: pointer;
    font-family: inherit; font-size: 12px; font-weight: 700;
    letter-spacing: 0.03em; color: #29D9D9;
    display: flex; align-items: center; gap: 5px;
    transition:
      height       0.24s cubic-bezier(0.34, 1.56, 0.64, 1),
      box-shadow   0.18s ease,
      background   0.15s ease,
      border-color 0.15s ease;
  }
  .scene-add-btn:hover { height: 80px; }
  [data-theme="dark"] .scene-add-btn {
    border: 1.5px dashed rgba(41,217,217,0.38);
    background: rgba(41,217,217,0.06);
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  }
  [data-theme="dark"] .scene-add-btn:hover {
    background: rgba(41,217,217,0.12); border-color: rgba(41,217,217,0.7);
    box-shadow: 0 8px 20px rgba(41,217,217,0.12), 0 0 0 1px rgba(41,217,217,0.2);
  }
  [data-theme="light"] .scene-add-btn {
    border: 1.5px dashed rgba(41,217,217,0.55);
    background: rgba(255,255,255,0.82);
    box-shadow: 0 2px 8px rgba(0,0,0,0.07), inset 0 1px 0 rgba(255,255,255,1);
  }
  [data-theme="light"] .scene-add-btn:hover {
    background: rgba(41,217,217,0.08); border-color: rgba(41,217,217,0.8);
    box-shadow: 0 8px 20px rgba(41,217,217,0.1), 0 0 0 1px rgba(41,217,217,0.25);
  }

  /* ── 프로젝트 드롭다운 ── */
  .proj-trigger {
    display: flex; align-items: center; gap: 6px;
    background: none; border: none; cursor: pointer;
    padding: 4px 6px; border-radius: 6px;
    font-family: inherit;
    width: 100%;
    transition: background 0.12s;
  }
  .proj-trigger:hover { background: rgba(255,255,255,0.06); }
  [data-theme="light"] .proj-trigger:hover { background: rgba(0,0,0,0.04); }

  .proj-dropdown {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 240px;
    max-height: 440px;
    overflow-y: auto;
    overflow-x: hidden;
    border-radius: 10px;
    z-index: 200;
    box-shadow: 0 16px 40px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06);
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.12) transparent;
  }
  [data-theme="dark"]  .proj-dropdown { background: rgba(14, 20, 40, 0.96); border: 1px solid rgba(255,255,255,0.09); }
  [data-theme="light"] .proj-dropdown { background: rgba(240, 245, 255, 0.97); border: 1px solid rgba(0,0,0,0.09); }

  .proj-item {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 12px;
    cursor: pointer;
    border: none; background: none; width: 100%;
    font-family: inherit; text-align: left;
    transition: background 0.1s;
  }
  .proj-item:hover { background: rgba(41,217,217,0.07); }
  .proj-item.active { background: rgba(41,217,217,0.09); }

  .proj-sep { height: 1px; margin: 4px 10px; }
  [data-theme="dark"]  .proj-sep { background: rgba(255,255,255,0.07); }
  [data-theme="light"] .proj-sep { background: rgba(0,0,0,0.07); }

  .proj-new-btn {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 12px;
    width: 100%; border: none; background: none;
    cursor: pointer; font-family: inherit; text-align: left;
    font-size: 12px; font-weight: 700; color: #29D9D9;
    transition: background 0.1s;
  }
  .proj-new-btn:hover { background: rgba(41,217,217,0.07); }

  /* ── 날짜 그룹 헤더 ── */
  .proj-date-header {
    display: flex; align-items: center; gap: 6px;
    padding: 8px 12px 3px;
    font-size: 9px; font-weight: 800; letter-spacing: 0.07em;
    text-transform: uppercase; pointer-events: none;
  }
  [data-theme="dark"]  .proj-date-header { color: rgba(255,255,255,0.28); }
  [data-theme="light"] .proj-date-header { color: rgba(0,0,0,0.32); }
  .proj-date-header::after {
    content: ''; flex: 1; height: 1px;
  }
  [data-theme="dark"]  .proj-date-header::after { background: rgba(255,255,255,0.07); }
  [data-theme="light"] .proj-date-header::after { background: rgba(0,0,0,0.07); }

  /* ── 폴더 행 ── */
  .proj-folder-row {
    display: flex; align-items: center; gap: 5px;
    padding: 5px 10px 5px 12px;
    cursor: pointer; transition: background 0.1s;
    border: none; background: none; width: 100%; font-family: inherit; text-align: left;
  }
  .proj-folder-row:hover { background: rgba(41,217,217,0.07); }

  /* ── 폴더 / 프로젝트 액션 버튼 (hover 시에만 표시) ── */
  .proj-row-wrap { display: flex; align-items: center; }
  .proj-row-actions { display: none; align-items: center; flex-shrink: 0; }
  .proj-row-wrap:hover .proj-row-actions { display: flex; }
  .proj-row-wrap:hover .proj-folder-row { background: rgba(41,217,217,0.07); }

  /* ── 폴더 이동 피커 ── */
  .proj-move-picker {
    margin: 0 10px 4px;
    border-radius: 7px; padding: 5px 0;
  }
  [data-theme="dark"]  .proj-move-picker { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); }
  [data-theme="light"] .proj-move-picker { background: rgba(0,0,0,0.03); border: 1px solid rgba(0,0,0,0.07); }

  .proj-move-opt {
    display: flex; align-items: center; gap: 6px;
    padding: 5px 10px; cursor: pointer;
    font-size: 11px; color: var(--t2);
    border: none; background: none; width: 100%; font-family: inherit; text-align: left;
    transition: background 0.1s;
  }
  .proj-move-opt:hover { background: rgba(41,217,217,0.09); }
`

// ── ProjectSelector ────────────────────────────────────────────────────────
function ProjectSelector({ projects, activeProject, saveState, savedAt, totalCredits, creditsByProject, onSwitch, onCreate, onDelete, onRename, isSwitching, pendingProjectId }) {
  const [open, setOpen]             = useState(false)
  const [creating, setCreating]     = useState(false)
  const [newName, setNewName]       = useState('')
  const [renamingId, setRenamingId] = useState(null)
  const [renameName, setRenameName] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [editingTrigger, setEditingTrigger] = useState(false)
  const [triggerName, setTriggerName]       = useState('')

  // 폴더 상태
  const [folderData, setFolderData]           = useState(loadFolderData)
  const [creatingFolder, setCreatingFolder]   = useState(false)
  const [newFolderName, setNewFolderName]     = useState('')
  const [collapsedFolders, setCollapsedFolders] = useState({})
  const [movingId, setMovingId]               = useState(null)  // 이동 중인 프로젝트 id
  const [renamingFId, setRenamingFId]         = useState(null)
  const [renameFName, setRenameFName]         = useState('')
  const [deletingFId, setDeletingFId]         = useState(null)
  const [movingFId, setMovingFId]             = useState(null)

  const dropRef         = useRef()
  const triggerInputRef = useRef()

  // 폴더 데이터 → localStorage 동기화
  useEffect(() => { saveFolderData(folderData) }, [folderData])

  // 처음 열 때·프로젝트를 바꿀 때: 지금 보는 프로젝트가 든 폴더(와 그 상위 폴더)만 펼치고 나머지는 접는다
  const activeId = activeProject?.id
  const [collapsedFor, setCollapsedFor] = useState(undefined)
  if (collapsedFor !== activeId) {
    setCollapsedFor(activeId)
    const { folders: fs, assignments: as } = folderData
    const keepOpen = new Set()
    for (let cur = fs.find(f => f.id === as[activeId]); cur && !keepOpen.has(cur.id); cur = fs.find(f => f.id === cur.parentId)) keepOpen.add(cur.id)
    setCollapsedFolders(Object.fromEntries(fs.filter(f => !keepOpen.has(f.id)).map(f => [f.id, true])))
  }

  // Click outside → close
  useEffect(() => {
    if (!open && !editingTrigger) return
    const handler = (e) => {
      if (!dropRef.current?.contains(e.target)) {
        setOpen(false); setCreating(false); setRenamingId(null)
        setDeletingId(null); setMovingId(null); setCreatingFolder(false)
        setRenamingFId(null); setDeletingFId(null); setMovingFId(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open, editingTrigger])

  // 파생 데이터
  const { folders, assignments } = folderData  // assignments: { projId: folderId }
  const folderTree = buildFolderTree(folders)
  const ungrouped  = projects.filter(p => !assignments[p.id])
  const dateGroups = groupByDate(ungrouped)
  const projsInFolder    = (fid) => projects.filter(p => assignments[p.id] === fid)
  const subtreeProjIds   = (fid) => { const ids = subtreeIds(fid, folders); return projects.filter(p => ids.has(assignments[p.id])) }

  // 폴더 액션
  const assignFolder = (projId, folderId) => {
    setFolderData(d => {
      const next = { ...d.assignments }
      if (folderId) next[projId] = folderId
      else delete next[projId]
      return { ...d, assignments: next }
    })
    setMovingId(null)
  }

  const createFolder = () => {
    const rootCount = folders.filter(f => (f.parentId ?? null) === null).length
    const name = newFolderName.trim() || `폴더 ${rootCount + 1}`
    setFolderData(d => ({ ...d, folders: [...d.folders, { id: genFolderId(), name, parentId: null }] }))
    setCreatingFolder(false); setNewFolderName('')
  }

  const renameFolder = (id) => {
    if (!renameFName.trim()) return setRenamingFId(null)
    setFolderData(d => ({ ...d, folders: d.folders.map(f => f.id === id ? { ...f, name: renameFName.trim() } : f) }))
    setRenamingFId(null)
  }

  const deleteFolder = (id) => {
    setFolderData(d => {
      const toDelete = subtreeIds(id, d.folders)
      const next = { ...d.assignments }
      Object.keys(next).forEach(k => { if (toDelete.has(next[k])) delete next[k] })
      return { ...d, folders: d.folders.filter(f => !toDelete.has(f.id)), assignments: next }
    })
    setDeletingFId(null)
  }

  const moveFolderToParent = (folderId, newParentId) => {
    if (newParentId !== null) {
      const sub = subtreeIds(folderId, folders)
      if (sub.has(newParentId)) return
      const targetDepth = getFolderDepth(newParentId, folders)
      if (targetDepth + maxSubtreeDepth(folderId, folders) > 3) return
    }
    setFolderData(d => ({
      ...d,
      folders: d.folders.map(f => f.id === folderId ? { ...f, parentId: newParentId } : f)
    }))
    setMovingFId(null)
  }

  // 트리거 이름 편집
  const startTriggerEdit = (e) => {
    e.stopPropagation()
    if (!activeProject) return
    setTriggerName(activeProject.name); setEditingTrigger(true); setOpen(false)
    setTimeout(() => triggerInputRef.current?.select(), 0)
  }
  const commitTriggerEdit = () => {
    if (triggerName.trim() && activeProject) onRename(activeProject.id, triggerName.trim())
    setEditingTrigger(false)
  }

  // 프로젝트 액션
  const handleCreate = () => {
    const name = newName.trim() || `프로젝트 ${projects.length + 1}`
    onCreate(name); setCreating(false); setNewName(''); setOpen(false)
  }
  const handleRename = (id) => {
    if (renameName.trim()) onRename(id, renameName.trim())
    setRenamingId(null); setRenameName('')
  }

  // ── 프로젝트 행 렌더 (공통) ──
  const renderProject = (p) => {
    if (renamingId === p.id) return (
      <div key={p.id} style={{ display: 'flex', gap: 6, padding: '6px 10px' }}>
        <input autoFocus value={renameName} onChange={e => setRenameName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleRename(p.id); if (e.key === 'Escape') setRenamingId(null) }}
          style={{ flex: 1, background: 'var(--node-input)', border: '1px solid rgba(41,217,217,0.35)',
            borderRadius: 5, padding: '3px 7px', fontSize: 12, color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
        <button onClick={() => handleRename(p.id)} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
          borderRadius: 5, padding: '3px 9px', fontSize: 11, fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>✓</button>
      </div>
    )
    if (deletingId === p.id) return (
      <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 12px', gap: 8, background: 'rgba(227,64,84,0.08)' }}>
        <span style={{ fontSize: 11, color: '#E34054', fontWeight: 600 }}>「{p.name}」 삭제?</span>
        <div style={{ display: 'flex', gap: 5 }}>
          <button onClick={() => setDeletingId(null)} style={{ background: 'none', border: '1px solid var(--sep2)',
            borderRadius: 5, padding: '3px 8px', fontSize: 11, color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}>취소</button>
          <button onClick={() => { onDelete(p.id); setDeletingId(null) }} style={{ background: 'rgba(227,64,84,0.15)',
            border: '1px solid rgba(227,64,84,0.4)', borderRadius: 5, padding: '3px 8px', fontSize: 11,
            fontWeight: 700, color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}>삭제</button>
        </div>
      </div>
    )
    const effectiveActiveId = (isSwitching && pendingProjectId) ? pendingProjectId : activeProject?.id
    const isActive = p.id === effectiveActiveId
    const isMoving = movingId === p.id
    const projCredits = p.id === activeProject?.id ? totalCredits : (creditsByProject[p.id] ?? 0)
    return (
      <div key={p.id}>
        <div className="proj-row-wrap">
          <button className={`proj-item${isActive ? ' active' : ''}`} style={{ flex: 1 }}
            onClick={() => { if (!isActive && !isSwitching) onSwitch(p.id); setOpen(false) }}>
            <span style={{ width: 12, fontSize: 9, color: '#29D9D9', flexShrink: 0 }}>{isActive ? '✓' : ''}</span>
            <span style={{ fontSize: 12, fontWeight: isActive ? 700 : 500, color: 'var(--t1)', flex: 1,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
            {projCredits > 0 && (
              <span style={{ fontSize: 9, color: '#29D9D9', fontWeight: 700, flexShrink: 0, marginLeft: 5 }}>💎{projCredits}</span>
            )}
            <span style={{ fontSize: 9, color: 'var(--t5)', flexShrink: 0, marginLeft: 4 }}>{fmtDate(p.updatedAt)}</span>
          </button>
          <div className="proj-row-actions">
            <button title="폴더로 이동" onClick={e => { e.stopPropagation(); setMovingId(isMoving ? null : p.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11,
                color: isMoving ? '#29D9D9' : 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => { if (!isMoving) e.currentTarget.style.color = '#29D9D9' }}
              onMouseLeave={e => { if (!isMoving) e.currentTarget.style.color = 'var(--t4)' }}>📂</button>
            <button title="이름 변경" onClick={e => { e.stopPropagation(); setRenamingId(p.id); setRenameName(p.name) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11,
                color: 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#29D9D9'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>✎</button>
            <button title="삭제" onClick={e => { e.stopPropagation(); setDeletingId(p.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11,
                color: 'var(--t4)', padding: '0 10px 0 3px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#E34054'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>🗑</button>
          </div>
        </div>

        {/* 폴더 이동 피커 */}
        {isMoving && (
          <div className="proj-move-picker">
            <div style={{ padding: '3px 10px 4px', fontSize: 9, fontWeight: 700, color: 'var(--t5)', letterSpacing: '0.06em' }}>MOVE TO</div>
            {renderProjectFolderPicker(null, p.id, 0)}
            {folders.length === 0 && (
              <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--t5)' }}>폴더 없음</div>
            )}
            {assignments[p.id] && (
              <button className="proj-move-opt" onClick={() => assignFolder(p.id, null)}>
                <span>🗂</span><span>미분류로 이동</span>
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  // ── 프로젝트의 폴더 이동 피커 (계층 트리) ──
  const renderProjectFolderPicker = (parentId, projId, depth) => {
    return folders
      .filter(f => (f.parentId ?? null) === parentId)
      .sort((a, b) => b.name.localeCompare(a.name, 'ko', { numeric: true }))
      .flatMap(f => [
        <button key={f.id} className="proj-move-opt" style={{ paddingLeft: 10 + depth * 14 }}
          onClick={() => assignFolder(projId, f.id)}>
          <span>📂</span>
          <span style={{ flex: 1 }}>{f.name}</span>
          {assignments[projId] === f.id && <span style={{ color: '#29D9D9', fontSize: 9 }}>✓</span>}
        </button>,
        ...renderProjectFolderPicker(f.id, projId, depth + 1),
      ])
  }

  // ── 폴더 이동 피커 (폴더 → 상위 폴더 변경용) ──
  const renderFolderMovePicker = (parentId, movingId, excludeSet, depth = 0) => {
    return folders
      .filter(f => (f.parentId ?? null) === parentId && !excludeSet.has(f.id))
      .sort((a, b) => b.name.localeCompare(a.name, 'ko', { numeric: true }))
      .filter(f => {
        const targetDepth = getFolderDepth(f.id, folders)
        return targetDepth + maxSubtreeDepth(movingId, folders) <= 3
      })
      .flatMap(f => [
        <button key={f.id} className="proj-move-opt" style={{ paddingLeft: 10 + depth * 14 }}
          onClick={() => moveFolderToParent(movingId, f.id)}>
          <span>📂</span>
          <span style={{ flex: 1 }}>{f.name}</span>
        </button>,
        ...renderFolderMovePicker(f.id, movingId, excludeSet, depth + 1),
      ])
  }

  // ── 폴더 트리 재귀 렌더 ──
  const renderFolderTree = (node, depth) => {
    const f = node
    const collapsed      = !!collapsedFolders[f.id]
    const fProjects      = projsInFolder(f.id)
    const treeProjects   = subtreeProjIds(f.id)
    const treeCredits    = treeProjects.reduce((sum, fp) =>
      sum + (fp.id === activeProject?.id ? totalCredits : (creditsByProject[fp.id] ?? 0)), 0)
    const isMovingThis   = movingFId === f.id
    const indent         = (depth - 1) * 14
    const hasChildren    = f.children.length > 0

    if (deletingFId === f.id) return (
      <div key={f.id} style={{ marginLeft: indent, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '6px 12px', gap: 8, background: 'rgba(227,64,84,0.08)' }}>
        <span style={{ fontSize: 11, color: '#E34054', fontWeight: 600 }}>
          「{f.name}」{hasChildren ? ' + 하위 폴더 전체' : ''} 삭제?
        </span>
        <div style={{ display: 'flex', gap: 5 }}>
          <button onClick={() => setDeletingFId(null)} style={{ background: 'none', border: '1px solid var(--sep2)',
            borderRadius: 5, padding: '3px 8px', fontSize: 10, color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}>취소</button>
          <button onClick={() => deleteFolder(f.id)} style={{ background: 'rgba(227,64,84,0.15)',
            border: '1px solid rgba(227,64,84,0.4)', borderRadius: 5, padding: '3px 8px', fontSize: 10,
            fontWeight: 700, color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}>삭제</button>
        </div>
      </div>
    )

    if (renamingFId === f.id) return (
      <div key={f.id} style={{ marginLeft: indent, display: 'flex', gap: 6, padding: '5px 10px' }}>
        <input autoFocus value={renameFName} onChange={e => setRenameFName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') renameFolder(f.id); if (e.key === 'Escape') setRenamingFId(null) }}
          style={{ flex: 1, background: 'var(--node-input)', border: '1px solid rgba(41,217,217,0.35)',
            borderRadius: 5, padding: '3px 7px', fontSize: 12, color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
        <button onClick={() => renameFolder(f.id)} style={{ background: 'rgba(41,217,217,0.15)',
          border: '1px solid rgba(41,217,217,0.4)', borderRadius: 5, padding: '3px 9px',
          fontSize: 11, fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>✓</button>
      </div>
    )

    const excludeSub = subtreeIds(f.id, folders)
    const validTargets = renderFolderMovePicker(null, f.id, excludeSub)

    return (
      <div key={f.id} style={{ marginLeft: indent }}>
        <div className="proj-row-wrap">
          <button className="proj-folder-row" style={{ flex: 1 }}
            onClick={() => setCollapsedFolders(c => ({ ...c, [f.id]: !c[f.id] }))}>
            <span style={{ fontSize: 11, lineHeight: 1 }}>📂</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t1)', flex: 1,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
            {treeCredits > 0 && (
              <span style={{ fontSize: 9, color: '#29D9D9', fontWeight: 700, marginRight: 5 }}>💎{treeCredits}</span>
            )}
            <span style={{ fontSize: 9, color: 'var(--t5)', marginRight: 4 }}>{treeProjects.length}</span>
            <span style={{ fontSize: 8, color: 'var(--t4)', transition: 'transform 0.15s',
              transform: collapsed ? 'rotate(-90deg)' : 'none' }}>▾</span>
          </button>
          <div className="proj-row-actions">
            <button title="폴더 이동" onClick={e => { e.stopPropagation(); setMovingFId(isMovingThis ? null : f.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11,
                color: isMovingThis ? '#29D9D9' : 'var(--t4)', padding: '0 4px' }}>↗</button>
            <button title="폴더 이름 변경" onClick={e => { e.stopPropagation(); setRenamingFId(f.id); setRenameFName(f.name) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10,
                color: 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#29D9D9'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>✎</button>
            <button title="폴더 삭제" onClick={e => { e.stopPropagation(); setDeletingFId(f.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10,
                color: 'var(--t4)', padding: '0 10px 0 3px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#E34054'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>🗑</button>
          </div>
        </div>

        {isMovingThis && (
          <div className="proj-move-picker">
            <div style={{ padding: '3px 10px 4px', fontSize: 9, fontWeight: 700, color: 'var(--t5)', letterSpacing: '0.06em' }}>이동할 위치</div>
            <button className="proj-move-opt" onClick={() => moveFolderToParent(f.id, null)}>
              <span>🗂</span><span style={{ flex: 1 }}>루트로 이동</span>
            </button>
            {validTargets}
            {validTargets.length === 0 && (
              <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--t5)' }}>이동 가능한 폴더 없음</div>
            )}
          </div>
        )}

        {!collapsed && (
          <div style={{ paddingLeft: 12, borderLeft: '2px solid rgba(41,217,217,0.15)', marginLeft: 14, marginBottom: 2 }}>
            {f.children.map(child => renderFolderTree(child, depth + 1))}
            {fProjects.map(renderProject)}
            {fProjects.length === 0 && f.children.length === 0 && (
              <div style={{ padding: '4px 12px', fontSize: 10, color: 'var(--t5)' }}>비어있음</div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div ref={dropRef} className="scene-nav-left">
      <div style={{ width: '100%' }}>
        {/* 트리거 */}
        {editingTrigger ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 6px' }}>
            <span style={{ fontSize: 13, lineHeight: 1 }}>📁</span>
            <input ref={triggerInputRef} autoFocus value={triggerName}
              onChange={e => setTriggerName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') commitTriggerEdit(); if (e.key === 'Escape') setEditingTrigger(false) }}
              onBlur={commitTriggerEdit}
              style={{ flex: 1, background: 'transparent', border: 'none',
                borderBottom: '1.5px solid rgba(41,217,217,0.6)',
                fontSize: 12, fontWeight: 700, color: 'var(--t1)',
                outline: 'none', fontFamily: 'inherit', padding: '1px 2px' }} />
          </div>
        ) : (
          <button className="proj-trigger"
            onClick={() => { if (!isSwitching) { setOpen(o => !o); setCreating(false); setRenamingId(null) } }}>
            <span style={{ fontSize: 13, lineHeight: 1 }}>📁</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--t1)',
              maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              flex: 1, textAlign: 'left' }}
              onDoubleClick={isSwitching ? undefined : startTriggerEdit} title="더블클릭으로 이름 변경">
              {isSwitching
                ? (projects.find(p => p.id === pendingProjectId)?.name ?? activeProject?.name ?? '전환 중...')
                : (activeProject?.name ?? '새 프로젝트')}
            </span>
            {isSwitching
              ? <span style={{ fontSize: 9, color: '#29D9D9', flexShrink: 0, animation: 'spin 1s linear infinite' }}>⟳</span>
              : <span style={{ fontSize: 8, color: 'var(--t4)', flexShrink: 0 }}>▾</span>
            }
          </button>
        )}

        {/* 저장 상태 + 크레딧 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 7, marginTop: 1 }}>
          <span style={{ fontSize: 9, color: isSwitching ? '#29D9D9' : 'var(--t5)' }}>
            {isSwitching && '전환 중...'}
            {!isSwitching && saveState === 'pending' && '저장 중…'}
            {!isSwitching && saveState === 'saved' && savedAt && `저장됨 ${fmtTime(savedAt)}`}
          </span>
          {totalCredits > 0 && (
            <span style={{ fontSize: 9, color: 'var(--t2)', fontWeight: 700 }}>💎 {totalCredits}cr</span>
          )}
        </div>
      </div>

      {/* 드롭다운 */}
      {open && (
        <div className="proj-dropdown">

          {/* ── 폴더 섹션 (재귀 트리) ── */}
          {folderTree.length > 0 && (
            <>
              {folderTree.map(node => renderFolderTree(node, 1))}
              <div className="proj-sep" />
            </>
          )}

          {/* ── 날짜 그룹 섹션 ── */}
          {projects.length === 0 && (
            <div style={{ padding: '9px 14px', fontSize: 11, color: 'var(--t5)' }}>저장된 프로젝트 없음</div>
          )}
          {dateGroups.map(({ label, projects: gProjects }) => (
            <div key={label}>
              <div className="proj-date-header">{label}</div>
              {gProjects.map(renderProject)}
            </div>
          ))}

          <div className="proj-sep" />

          {/* ── 새 폴더 ── */}
          {creatingFolder ? (
            <div style={{ display: 'flex', gap: 6, padding: '6px 10px 4px' }}>
              <input autoFocus value={newFolderName} placeholder={`폴더 ${folders.length + 1}`}
                onChange={e => setNewFolderName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') createFolder(); if (e.key === 'Escape') setCreatingFolder(false) }}
                style={{ flex: 1, background: 'var(--node-input)', border: '1px solid rgba(41,217,217,0.35)',
                  borderRadius: 5, padding: '4px 8px', fontSize: 12, color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={createFolder} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
                borderRadius: 5, padding: '4px 10px', fontSize: 11, fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>확인</button>
            </div>
          ) : (
            <button className="proj-new-btn" style={{ color: 'var(--t3)', fontSize: 11 }} onClick={() => setCreatingFolder(true)}>
              <span style={{ fontSize: 14, lineHeight: 1 }}>+</span>
              새 폴더
            </button>
          )}

          {/* ── 새 프로젝트 ── */}
          {creating ? (
            <div style={{ display: 'flex', gap: 6, padding: '4px 10px 8px' }}>
              <input autoFocus value={newName} placeholder={`프로젝트 ${projects.length + 1}`}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setCreating(false) }}
                style={{ flex: 1, background: 'var(--node-input)', border: '1px solid rgba(41,217,217,0.35)',
                  borderRadius: 5, padding: '4px 8px', fontSize: 12, color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={handleCreate} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
                borderRadius: 5, padding: '4px 10px', fontSize: 11, fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>확인</button>
            </div>
          ) : (
            <button className="proj-new-btn" onClick={() => setCreating(true)}>
              <span style={{ fontSize: 15, lineHeight: 1 }}>+</span>
              새 프로젝트
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── SceneCard ──────────────────────────────────────────────────────────────
function SceneCard({ scene, onClick, onDelete }) {
  const { imgStatus, vidStatus, imgResultUrl, vidResultUrl, vidApproved } = scene
  const overallStatus = sceneStatus(imgStatus, vidStatus)
  const dot = STATUS_DOT[overallStatus] ?? STATUS_DOT.idle
  const isVidDone    = vidStatus === 'done'
  const isGenerating = overallStatus === 'generating' || overallStatus === 'loading'
  const [confirm, setConfirm] = useState(false)
  const canDelete = scene.uid !== null  // 씬 1은 삭제 불가

  // 스텝2 이미지 없고 스텝3 비디오만 있을 때 첫 프레임을 캔버스로 추출
  const [vidThumb, setVidThumb] = useState(null)
  const thumbAttempted = React.useRef(false)
  React.useEffect(() => {
    if (!vidResultUrl || imgResultUrl) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVidThumb(null)
      thumbAttempted.current = false
      return
    }
    if (thumbAttempted.current) return
    thumbAttempted.current = true
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'metadata'
    video.src = vidResultUrl
    const capture = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 320
        canvas.height = video.videoHeight || 180
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
        setVidThumb(canvas.toDataURL('image/jpeg', 0.75))
      } catch {
        // CORS 등으로 추출 실패 시 video 엘리먼트로 폴백
        setVidThumb('__video__')
      }
    }
    video.addEventListener('seeked', capture, { once: true })
    video.addEventListener('loadedmetadata', () => { video.currentTime = 0.01 }, { once: true })
    video.addEventListener('error', () => setVidThumb('__video__'), { once: true })
    video.load()
  }, [imgResultUrl, vidResultUrl])

  const thumbSrc = imgResultUrl || (vidThumb && vidThumb !== '__video__' ? vidThumb : null)
  const showVideoFallback = !imgResultUrl && vidResultUrl && vidThumb === '__video__'

  return (
    <div className="scene-card-wrap">
      <button
        className={`scene-card${vidApproved ? ' scene-card-approved' : ''}`}
        onClick={confirm ? undefined : onClick}
      >
        {thumbSrc ? (
          <>
            <img
              src={thumbSrc} alt={`씬 ${scene.index}`}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            {isVidDone && (
              <div style={{
                position: 'absolute', inset: 0,
                background: 'rgba(70,20,150,0.50)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 18, opacity: 0.9, filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.5))' }}>▶</span>
              </div>
            )}
          </>
        ) : showVideoFallback ? (
          <>
            <video
              src={vidResultUrl} muted preload="metadata"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              onLoadedMetadata={e => { e.target.currentTime = 0.01 }}
            />
            <div style={{
              position: 'absolute', inset: 0,
              background: 'rgba(70,20,150,0.50)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: 18, opacity: 0.9, filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.5))' }}>▶</span>
            </div>
          </>
        ) : (
          <div className="scene-card-empty">
            <span style={{
              fontSize: 20,
              opacity: isGenerating ? 0.45 : 0.2,
              animation: isGenerating ? 'sceneIconPulse 1.4s ease-in-out infinite' : 'none',
            }}>🎬</span>
          </div>
        )}

        {vidApproved && (
          <div style={{
            position: 'absolute', top: 4, right: 4, zIndex: 10,
            width: 14, height: 14, borderRadius: '50%',
            background: '#22c55e',
            boxShadow: '0 0 6px rgba(34,197,94,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 8, fontWeight: 900, color: '#fff', lineHeight: 1,
          }}>✓</div>
        )}

        <div className="scene-card-label">
          <span className="scene-label-text">씬 {scene.index}</span>
          <span style={{
            width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
            background: dot.color, boxShadow: dot.glow,
            animation: dot.pulse ? 'sceneDotPulse 1.2s ease-in-out infinite' : 'none',
          }} />
        </div>

        {/* 삭제 확인 오버레이 */}
        {confirm && (
          <div className="scene-confirm-overlay" onClick={e => e.stopPropagation()}>
            <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.04em' }}>씬 삭제?</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                onClick={e => { e.stopPropagation(); setConfirm(false) }}
                style={{ fontSize: 9, fontWeight: 700, padding: '3px 7px', borderRadius: 4,
                  border: '1px solid var(--sep2)', background: 'var(--node-section)',
                  color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}
              >취소</button>
              <button
                onClick={e => { e.stopPropagation(); onDelete(scene.uid) }}
                style={{ fontSize: 9, fontWeight: 700, padding: '3px 7px', borderRadius: 4,
                  border: '1px solid rgba(227,64,84,0.4)', background: 'rgba(227,64,84,0.15)',
                  color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}
              >삭제</button>
            </div>
          </div>
        )}
      </button>

      {/* 씬 1 제외 삭제 버튼 */}
      {canDelete && !confirm && (
        <button
          className="scene-delete-btn"
          onClick={e => { e.stopPropagation(); setConfirm(true) }}
          title="씬 삭제"
        >✕</button>
      )}
    </div>
  )
}

// ── SceneNavBar ────────────────────────────────────────────────────────────
export default function SceneNavBar({
  nodes, onAddScene, onDeleteScene,
  projects, activeProject, saveState, savedAt,
  isSwitching, pendingProjectId,
  onSwitchProject, onCreateProject, onDeleteProject, onRenameProject, onResetProject,
}) {
  const { fitBounds, getNodes, setNodes } = useReactFlow()
  const scenesRef = useRef()
  const [resetConfirm, setResetConfirm] = useState(false)
  const [creditsByProject, setCreditsByProject] = useState(loadCreditsByProject)

  const totalCredits = useMemo(() =>
    nodes
      .filter(n => n.type === 'higgsfieldNode' && (n.data?.creditsUsed ?? 0) > 0)
      .reduce((sum, n) => sum + (n.data.creditsUsed ?? 0), 0)
  , [nodes])

  // 현재 프로젝트 크레딧이 바뀔 때마다 localStorage에 저장
  useEffect(() => {
    if (!activeProject?.id) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCreditsByProject(prev => {
      const updated = { ...prev, [activeProject.id]: totalCredits }
      saveCreditsByProject(updated)
      return updated
    })
  }, [activeProject?.id, totalCredits])
  // non-passive wheel → 페이지 스크롤 방지 후 씬 영역만 스크롤
  useEffect(() => {
    const el = scenesRef.current
    if (!el) return
    const handler = (e) => {
      if (el.scrollWidth <= el.clientWidth) return
      e.preventDefault()
      el.scrollLeft += e.deltaX !== 0 ? e.deltaX : e.deltaY
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
  }, [])

  const scenes = useMemo(() => {
    return nodes
      .filter(n => n.id === 'bg-s2' || n.id.startsWith('bg-s2-'))
      .sort((a, b) => a.position.y - b.position.y)
      .map((bg, i) => {
        const uid         = bg.id === 'bg-s2' ? null : bg.id.replace('bg-s2-', '')
        const imgNode     = nodes.find(n => n.id === (uid ? `higgsfieldImage-${uid}` : 'higgsfieldImage'))
        const vidNode     = nodes.find(n => n.id === (uid ? `higgsfieldVideo-${uid}` : 'higgsfieldVideo'))
        return {
          index: i + 1,
          uid,
          bgX: bg.position.x,
          bgY: bg.position.y,
          imgStatus:    imgNode?.data?.status    ?? 'idle',
          imgResultUrl: imgNode?.data?.resultUrl ?? null,
          vidStatus:    vidNode?.data?.status    ?? 'idle',
          vidResultUrl: vidNode?.data?.status === 'done' ? ownResultUrl(vidNode.data) : null,
          vidApproved:  vidNode?.data?.approved  ?? false,
        }
      })
  }, [nodes])

  const goToScene = useCallback((scene) => {
    const liveNodes = getNodes()
    const uid = scene.uid
    const imgNode        = liveNodes.find(n => n.id === (uid ? `higgsfieldImage-${uid}`    : 'higgsfieldImage'))
    const vidNode        = liveNodes.find(n => n.id === (uid ? `higgsfieldVideo-${uid}`    : 'higgsfieldVideo'))
    const claudeImgNode  = liveNodes.find(n => n.id === (uid ? `claudeImage-${uid}`        : 'claudeImage'))
    const claudeVidNode  = liveNodes.find(n => n.id === (uid ? `claudeVideo-${uid}`        : 'claudeVideo'))
    const reviewImgPmt   = liveNodes.find(n => n.id === (uid ? `reviewImagePrompt-${uid}` : 'reviewImagePrompt'))
    const reviewVidPmt   = liveNodes.find(n => n.id === (uid ? `reviewVideoPrompt-${uid}` : 'reviewVideoPrompt'))

    // 진행 중인 노드 우선: loading/generating/slow 상태이면 그 노드로 화면 고정
    const IN_PROGRESS = ['loading', 'generating', 'slow']
    const loadingNode = [imgNode, vidNode, claudeImgNode, claudeVidNode].find(n => IN_PROGRESS.includes(n?.data?.status))
    if (loadingNode) {
      const w = loadingNode.measured?.width  ?? 280
      const h = loadingNode.measured?.height ?? 400
      setNodes(nds => nds.map(n => ({ ...n, selected: n.id === loadingNode.id })))
      fitBounds(
        { x: loadingNode.position.x, y: loadingNode.position.y, width: w, height: h },
        { duration: 420, padding: 0.15 },
      )
      return
    }

    // 결과 노드: measured.height에서 결과 섹션 추정 높이를 빼서 yOff 동적 계산
    const resultBounds = (node, resultSectionH, w) => {
      if (!node?.data?.generatedAt) return null
      const totalH = node.measured?.height ?? (resultSectionH + 350)
      const yOff = Math.max(0, totalH - resultSectionH)
      return { ts: node.data.generatedAt, nodeId: node.id, pos: node.position, w, h: resultSectionH, yOff }
    }

    const candidates = [
      resultBounds(imgNode,     530, 280),  // 이미지 결과: 이미지+버튼 ≈ 530px
      resultBounds(vidNode,     560, 280),  // 비디오 결과: 비디오+버튼 ≈ 560px
      reviewImgPmt?.data?.generatedAt ? { ts: reviewImgPmt.data.generatedAt, nodeId: reviewImgPmt.id, pos: reviewImgPmt.position, w: 340, h: 380, yOff: -10 } : null,
      reviewVidPmt?.data?.generatedAt ? { ts: reviewVidPmt.data.generatedAt, nodeId: reviewVidPmt.id, pos: reviewVidPmt.position, w: 340, h: 380, yOff: -10 } : null,
    ].filter(Boolean)

    const latest = candidates.length ? candidates.reduce((a, b) => a.ts >= b.ts ? a : b) : null

    if (latest) {
      const { nodeId, pos, w, h, yOff } = latest
      // 대상 노드를 선택 상태로 만들어 다른 노드 위로 올림
      setNodes(nds => nds.map(n => ({ ...n, selected: n.id === nodeId })))
      fitBounds(
        { x: pos.x - 10, y: pos.y + yOff, width: w, height: h },
        { duration: 420, padding: 0.12 },
      )
    } else {
      fitBounds(
        { x: scene.bgX, y: scene.bgY ?? -30, width: 3120, height: 800 },
        { duration: 420, padding: 0.05 },
      )
    }
  }, [fitBounds, getNodes, setNodes])

  // 키보드 단축키:
  // 1~9, 0           → 씬 1~10
  // Shift+1~9, Shift+0 → 씬 11~20
  // Alt+1~9, Alt+0   → 씬 21~30
  // Shift+Alt+1~9, Shift+Alt+0 → 씬 31~40
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return
      if (!e.code.startsWith('Digit')) return
      if (e.ctrlKey || e.metaKey) return
      const digit = parseInt(e.code.replace('Digit', ''), 10)
      const d = digit === 0 ? 10 : digit
      let idx
      if (e.altKey && e.shiftKey) idx = d + 30
      else if (e.altKey)          idx = d + 20
      else if (e.shiftKey)        idx = d + 10
      else                        idx = d
      const scene = scenes[idx - 1]
      if (scene) goToScene(scene)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [scenes, goToScene])

  return (
    <>
      <style>{STYLES}</style>
      <div className="scene-nav-bar">

        {/* 왼쪽: 프로젝트 선택기 */}
        <ProjectSelector
          projects={projects}
          activeProject={activeProject}
          saveState={saveState}
          savedAt={savedAt}
          totalCredits={totalCredits}
          creditsByProject={creditsByProject}
          isSwitching={isSwitching}
          pendingProjectId={pendingProjectId}
          onSwitch={onSwitchProject}
          onCreate={onCreateProject}
          onDelete={onDeleteProject}
          onRename={onRenameProject}
        />

        {/* 오른쪽: 씬 카드 스크롤 영역 */}
        <div className="scene-nav-scenes-wrap">
        <div ref={scenesRef} className="scene-nav-scenes">
          <div className="scene-nav-inner">
            {scenes.map(scene => (
              <SceneCard key={scene.uid ?? 'scene1'} scene={scene} onClick={() => goToScene(scene)} onDelete={onDeleteScene} />
            ))}

            <button className="scene-add-btn" onClick={onAddScene}>
              <span style={{ fontSize: 16, lineHeight: 1 }}>+</span>
              씬 추가
            </button>
          </div>
        </div>
        </div>

        {/* 오른쪽 끝: 초기화 버튼 */}
        <div style={{
          display: 'flex', alignItems: 'center', padding: '0 10px', flexShrink: 0,
          borderLeft: '1px solid var(--sep)',
        }}>
          <button
            onClick={() => setResetConfirm(true)}
            title="현재 프로젝트 생성 결과 초기화"
            style={{
              background: 'none', border: '1px solid rgba(227,64,84,0.3)',
              borderRadius: 5, padding: '3px 9px', fontSize: 10,
              color: 'rgba(227,64,84,0.65)', cursor: 'pointer', fontFamily: 'inherit',
              whiteSpace: 'nowrap',
            }}
          >
            초기화
          </button>
        </div>

      </div>

      {/* 초기화 확인 모달 */}
      {resetConfirm && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }} onClick={() => setResetConfirm(false)}>
          <div style={{
            background: 'var(--node-bg)', border: '1px solid rgba(227,64,84,0.4)',
            borderRadius: 12, padding: '24px 28px', maxWidth: 360, width: '90%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--t1)', marginBottom: 10 }}>
              생성 결과 초기화
            </div>
            <div style={{ fontSize: 12, color: 'var(--t3)', lineHeight: 1.7, marginBottom: 22 }}>
              <strong style={{ color: 'var(--t2)' }}>「{activeProject?.name ?? '현재 프로젝트'}」</strong>의 모든 Higgsfield 생성 결과(이미지·비디오)를 삭제합니다.<br />
              프롬프트·설정은 유지되며, 이 작업은 되돌릴 수 없습니다.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setResetConfirm(false)}
                style={{
                  background: 'none', border: '1px solid var(--sep)',
                  borderRadius: 6, padding: '6px 16px', fontSize: 12,
                  color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                취소
              </button>
              <button
                onClick={() => { onResetProject?.(); setResetConfirm(false) }}
                style={{
                  background: 'rgba(227,64,84,0.15)', border: '1px solid rgba(227,64,84,0.5)',
                  borderRadius: 6, padding: '6px 16px', fontSize: 12,
                  color: '#E34054', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
