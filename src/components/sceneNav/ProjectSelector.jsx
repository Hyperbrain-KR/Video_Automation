// 왼쪽 위 프로젝트 선택기: 프로젝트 전환·생성·이름 변경·삭제, 폴더 트리(최대 3단), 날짜별 묶음
import { useRef, useState, useEffect } from 'react'
import { buildFolderTree, getFolderDepth, groupByDate, maxSubtreeDepth, subtreeIds } from '../../lib/projectList'
import { fmtTime, fmtDate } from './styles'
import { genFolderId, loadFolderData, saveFolderData } from './storage'

export default function ProjectSelector({ projects, activeProject, saveState, savedAt, totalCredits, creditsByProject, onSwitch, onCreate, onDelete, onRename, isSwitching, pendingProjectId }) {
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
            borderRadius: 5, padding: '3px 7px', fontSize: 'var(--fs-md)', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
        <button onClick={() => handleRename(p.id)} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
          borderRadius: 5, padding: '3px 9px', fontSize: 'var(--fs-sm)', fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>✓</button>
      </div>
    )
    if (deletingId === p.id) return (
      <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 12px', gap: 8, background: 'rgba(227,64,84,0.08)' }}>
        <span style={{ fontSize: 'var(--fs-sm)', color: '#E34054', fontWeight: 600 }}>「{p.name}」 삭제?</span>
        <div style={{ display: 'flex', gap: 5 }}>
          <button onClick={() => setDeletingId(null)} style={{ background: 'none', border: '1px solid var(--sep2)',
            borderRadius: 5, padding: '3px 8px', fontSize: 'var(--fs-sm)', color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}>취소</button>
          <button onClick={() => { onDelete(p.id); setDeletingId(null) }} style={{ background: 'rgba(227,64,84,0.15)',
            border: '1px solid rgba(227,64,84,0.4)', borderRadius: 5, padding: '3px 8px', fontSize: 'var(--fs-sm)',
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
            <span style={{ width: 12, fontSize: 'var(--fs-xs)', color: '#29D9D9', flexShrink: 0 }}>{isActive ? '✓' : ''}</span>
            <span style={{ fontSize: 'var(--fs-md)', fontWeight: isActive ? 700 : 500, color: 'var(--t1)', flex: 1,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
            {projCredits > 0 && (
              <span style={{ fontSize: 'var(--fs-xs)', color: '#29D9D9', fontWeight: 700, flexShrink: 0, marginLeft: 5 }}>💎{projCredits}</span>
            )}
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', flexShrink: 0, marginLeft: 4 }}>{fmtDate(p.updatedAt)}</span>
          </button>
          <div className="proj-row-actions">
            <button title="폴더로 이동" onClick={e => { e.stopPropagation(); setMovingId(isMoving ? null : p.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-sm)',
                color: isMoving ? '#29D9D9' : 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => { if (!isMoving) e.currentTarget.style.color = '#29D9D9' }}
              onMouseLeave={e => { if (!isMoving) e.currentTarget.style.color = 'var(--t4)' }}>📂</button>
            <button title="이름 변경" onClick={e => { e.stopPropagation(); setRenamingId(p.id); setRenameName(p.name) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-sm)',
                color: 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#29D9D9'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>✎</button>
            <button title="삭제" onClick={e => { e.stopPropagation(); setDeletingId(p.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-sm)',
                color: 'var(--t4)', padding: '0 10px 0 3px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#E34054'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>🗑</button>
          </div>
        </div>

        {/* 폴더 이동 피커 */}
        {isMoving && (
          <div className="proj-move-picker">
            <div style={{ padding: '3px 10px 4px', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.06em' }}>MOVE TO</div>
            {renderProjectFolderPicker(null, p.id, 0)}
            {folders.length === 0 && (
              <div style={{ padding: '4px 10px', fontSize: 'var(--fs-sm)', color: 'var(--t3)' }}>폴더 없음</div>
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
          {assignments[projId] === f.id && <span style={{ color: '#29D9D9', fontSize: 'var(--fs-xs)' }}>✓</span>}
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
        <span style={{ fontSize: 'var(--fs-sm)', color: '#E34054', fontWeight: 600 }}>
          「{f.name}」{hasChildren ? ' + 하위 폴더 전체' : ''} 삭제?
        </span>
        <div style={{ display: 'flex', gap: 5 }}>
          <button onClick={() => setDeletingFId(null)} style={{ background: 'none', border: '1px solid var(--sep2)',
            borderRadius: 5, padding: '3px 8px', fontSize: 'var(--fs-xs)', color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}>취소</button>
          <button onClick={() => deleteFolder(f.id)} style={{ background: 'rgba(227,64,84,0.15)',
            border: '1px solid rgba(227,64,84,0.4)', borderRadius: 5, padding: '3px 8px', fontSize: 'var(--fs-xs)',
            fontWeight: 700, color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}>삭제</button>
        </div>
      </div>
    )

    if (renamingFId === f.id) return (
      <div key={f.id} style={{ marginLeft: indent, display: 'flex', gap: 6, padding: '5px 10px' }}>
        <input autoFocus value={renameFName} onChange={e => setRenameFName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') renameFolder(f.id); if (e.key === 'Escape') setRenamingFId(null) }}
          style={{ flex: 1, background: 'var(--node-input)', border: '1px solid rgba(41,217,217,0.35)',
            borderRadius: 5, padding: '3px 7px', fontSize: 'var(--fs-md)', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
        <button onClick={() => renameFolder(f.id)} style={{ background: 'rgba(41,217,217,0.15)',
          border: '1px solid rgba(41,217,217,0.4)', borderRadius: 5, padding: '3px 9px',
          fontSize: 'var(--fs-sm)', fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>✓</button>
      </div>
    )

    const excludeSub = subtreeIds(f.id, folders)
    const validTargets = renderFolderMovePicker(null, f.id, excludeSub)

    return (
      <div key={f.id} style={{ marginLeft: indent }}>
        <div className="proj-row-wrap">
          <button className="proj-folder-row" style={{ flex: 1 }}
            onClick={() => setCollapsedFolders(c => ({ ...c, [f.id]: !c[f.id] }))}>
            <span style={{ fontSize: 'var(--fs-sm)', lineHeight: 1 }}>📂</span>
            <span style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: 'var(--t1)', flex: 1,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
            {treeCredits > 0 && (
              <span style={{ fontSize: 'var(--fs-xs)', color: '#29D9D9', fontWeight: 700, marginRight: 5 }}>💎{treeCredits}</span>
            )}
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', marginRight: 4 }}>{treeProjects.length}</span>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', transition: 'transform 0.15s',
              transform: collapsed ? 'rotate(-90deg)' : 'none' }}>▾</span>
          </button>
          <div className="proj-row-actions">
            <button title="폴더 이동" onClick={e => { e.stopPropagation(); setMovingFId(isMovingThis ? null : f.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-sm)',
                color: isMovingThis ? '#29D9D9' : 'var(--t4)', padding: '0 4px' }}>↗</button>
            <button title="폴더 이름 변경" onClick={e => { e.stopPropagation(); setRenamingFId(f.id); setRenameFName(f.name) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-xs)',
                color: 'var(--t4)', padding: '0 5px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#29D9D9'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>✎</button>
            <button title="폴더 삭제" onClick={e => { e.stopPropagation(); setDeletingFId(f.id) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-xs)',
                color: 'var(--t4)', padding: '0 10px 0 3px' }}
              onMouseEnter={e => e.currentTarget.style.color = '#E34054'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--t4)'}>🗑</button>
          </div>
        </div>

        {isMovingThis && (
          <div className="proj-move-picker">
            <div style={{ padding: '3px 10px 4px', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.06em' }}>이동할 위치</div>
            <button className="proj-move-opt" onClick={() => moveFolderToParent(f.id, null)}>
              <span>🗂</span><span style={{ flex: 1 }}>루트로 이동</span>
            </button>
            {validTargets}
            {validTargets.length === 0 && (
              <div style={{ padding: '4px 10px', fontSize: 'var(--fs-sm)', color: 'var(--t3)' }}>이동 가능한 폴더 없음</div>
            )}
          </div>
        )}

        {!collapsed && (
          <div style={{ paddingLeft: 12, borderLeft: '2px solid rgba(41,217,217,0.15)', marginLeft: 14, marginBottom: 2 }}>
            {f.children.map(child => renderFolderTree(child, depth + 1))}
            {fProjects.map(renderProject)}
            {fProjects.length === 0 && f.children.length === 0 && (
              <div style={{ padding: '4px 12px', fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>비어있음</div>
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
            <span style={{ fontSize: 'var(--fs-lg)', lineHeight: 1 }}>📁</span>
            <input ref={triggerInputRef} autoFocus value={triggerName}
              onChange={e => setTriggerName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') commitTriggerEdit(); if (e.key === 'Escape') setEditingTrigger(false) }}
              onBlur={commitTriggerEdit}
              style={{ flex: 1, background: 'transparent', border: 'none',
                borderBottom: '1.5px solid rgba(41,217,217,0.6)',
                fontSize: 'var(--fs-md)', fontWeight: 700, color: 'var(--t1)',
                outline: 'none', fontFamily: 'inherit', padding: '1px 2px' }} />
          </div>
        ) : (
          <button className="proj-trigger"
            onClick={() => { if (!isSwitching) { setOpen(o => !o); setCreating(false); setRenamingId(null) } }}>
            <span style={{ fontSize: 'var(--fs-lg)', lineHeight: 1 }}>📁</span>
            <span style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: 'var(--t1)',
              maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              flex: 1, textAlign: 'left' }}
              onDoubleClick={isSwitching ? undefined : startTriggerEdit} title="더블클릭으로 이름 변경">
              {isSwitching
                ? (projects.find(p => p.id === pendingProjectId)?.name ?? activeProject?.name ?? '전환 중...')
                : (activeProject?.name ?? '새 프로젝트')}
            </span>
            {isSwitching
              ? <span style={{ fontSize: 'var(--fs-xs)', color: '#29D9D9', flexShrink: 0, animation: 'spin 1s linear infinite' }}>⟳</span>
              : <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', flexShrink: 0 }}>▾</span>
            }
          </button>
        )}

        {/* 저장 상태 + 크레딧 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 7, marginTop: 1 }}>
          <span style={{ fontSize: 'var(--fs-xs)', color: isSwitching ? '#29D9D9' : 'var(--t3)' }}>
            {isSwitching && '전환 중...'}
            {!isSwitching && saveState === 'pending' && '저장 중…'}
            {!isSwitching && saveState === 'conflict' && '저장 멈춤 — 다른 창과 겹침'}
            {!isSwitching && saveState === 'saved' && savedAt && `저장됨 ${fmtTime(savedAt)}`}
          </span>
          {totalCredits > 0 && (
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t2)', fontWeight: 700 }}>💎 {totalCredits}cr</span>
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
            <div style={{ padding: '9px 14px', fontSize: 'var(--fs-sm)', color: 'var(--t3)' }}>저장된 프로젝트 없음</div>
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
                  borderRadius: 5, padding: '4px 8px', fontSize: 'var(--fs-md)', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={createFolder} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
                borderRadius: 5, padding: '4px 10px', fontSize: 'var(--fs-sm)', fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>확인</button>
            </div>
          ) : (
            <button className="proj-new-btn" style={{ color: 'var(--t3)', fontSize: 'var(--fs-sm)' }} onClick={() => setCreatingFolder(true)}>
              <span style={{ fontSize: 'var(--fs-xl)', lineHeight: 1 }}>+</span>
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
                  borderRadius: 5, padding: '4px 8px', fontSize: 'var(--fs-md)', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={handleCreate} style={{ background: 'rgba(41,217,217,0.15)', border: '1px solid rgba(41,217,217,0.4)',
                borderRadius: 5, padding: '4px 10px', fontSize: 'var(--fs-sm)', fontWeight: 700, color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit' }}>확인</button>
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
