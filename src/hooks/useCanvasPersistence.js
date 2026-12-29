// 캔버스 저장·불러오기: 최초 로드, 자동 저장(1.5초 뒤), 프로젝트 전환·생성·삭제
// 여러 창 보호: 다른 창이 먼저 저장했으면 덮어쓰지 않고 conflict 로 알리고,
// 창으로 돌아왔을 때 다른 창에서 바뀌었으면 (이 창에 저장 안 된 변경이 없을 때) 최신 내용을 불러온다.
import { useState, useCallback, useEffect, useRef } from 'react'
import { getActiveProjectId } from './useProjects'
import { nodes0, edges0, resetInProgressNodes } from '../lib/initialCanvas'
import { normalizeCanvas, stripLargeData } from '../lib/canvasMigrations'
import { ownJobIdOf } from '../lib/nodeResult'
import { ProjectConflictError } from '../lib/projectVersion'

export function useCanvasPersistence({
  projectApi, defaultProjectDefaults,
  nodes, edges, characters,
  setNodes, setEdges, setCharacters, setProjectDefaults,
  getNodes, getEdges,
  resumePolling, generationEpochRef,
}) {
  const {
    projects, activeId, loading,
    loadProject, saveProject, createProject, setActiveProjectId, switchProject, deleteProject,
    isChangedElsewhere,
  } = projectApi

  const [isDataReady, setIsDataReady] = useState(false)
  const [canvasKey, setCanvasKey] = useState('initial')
  const [saveState, setSaveState] = useState('idle') // 'idle' | 'pending' | 'saved' | 'conflict'
  // 다른 창이 먼저 저장해 자동 저장을 멈춘 상태 { projectId } — 사용자가 고를 때까지 저장하지 않음
  const [conflict, setConflict] = useState(null)
  const conflictRef = useRef(null)
  const savingRef = useRef(false)
  // 다른 창에서 바뀐 내용을 불러왔다는 짧은 알림
  const [reloadNotice, setReloadNotice] = useState(null)
  useEffect(() => {
    if (!reloadNotice) return
    const t = setTimeout(() => setReloadNotice(null), 4000)
    return () => clearTimeout(t)
  }, [reloadNotice])
  const saveStateRef = useRef('idle')
  useEffect(() => { saveStateRef.current = saveState }, [saveState])
  const markConflict = useCallback((projectId) => {
    conflictRef.current = { projectId }
    setConflict({ projectId })
    setSaveState('conflict')
  }, [])
  const [savedAt, setSavedAt]     = useState(null)
  const saveTimerRef = useRef(null)
  const isMountedRef = useRef(false)
  const initialLoadDoneRef = useRef(false)
  const pollingNodeIds = useRef(new Set())
  const isSwitchingRef = useRef(false)
  const [isSwitching, setIsSwitching] = useState(false)
  const [pendingProjectId, setPendingProjectId] = useState(null)

  const resumeInProgressPolling = useCallback((loadedNodes) => {
    loadedNodes
      .filter(n => (n.data?.status === 'generating' || n.data?.status === 'slow') && n.data?.jobId)
      .forEach(n => {
        if (pollingNodeIds.current.has(n.id)) return
        pollingNodeIds.current.add(n.id)
        resumePolling(n.id, ownJobIdOf(n.data) ?? n.data.jobId, n.data.type === 'video')
          .finally(() => pollingNodeIds.current.delete(n.id))
      })
  }, [resumePolling])

  // Supabase에서 최초 프로젝트 데이터 로드
  useEffect(() => {
    if (loading || initialLoadDoneRef.current) return
    initialLoadDoneRef.current = true
    const doLoad = async () => {
      isSwitchingRef.current = true
      try {
        // 열던 프로젝트 기록이 없으면(처음 쓰는 브라우저, 데스크톱 앱 첫 실행) 가장 최근 프로젝트를 연다
        const startId = activeId ?? projects[0]?.id ?? null
        if (startId) {
          if (!activeId) setActiveProjectId(startId)
          const capturedId = startId
          const data = await loadProject(capturedId)
          if (getActiveProjectId() !== capturedId) return
          if (data) {
            isMountedRef.current = false  // 로드 후 auto-save skip
            const { nodes: loadedNodes, edges: loadedEdges } = normalizeCanvas(data.nodes ?? nodes0, data.edges ?? edges0)
            setNodes(resetInProgressNodes(loadedNodes))
            setEdges(loadedEdges)
            setCharacters(data.characters ?? [])
            if (data.defaults) setProjectDefaults(data.defaults)
            resumeInProgressPolling(loadedNodes)
          }
        }
      } catch (e) {
        console.error('[초기 로드 실패]', e)
      } finally {
        isSwitchingRef.current = false
        setIsDataReady(true)
      }
    }
    doLoad()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  // 노드/엣지 변경 시 auto-save (마운트 직후 첫 렌더는 skip, undo/redo 중은 skip)
  useEffect(() => {
    clearTimeout(saveTimerRef.current)
    if (!isMountedRef.current) { isMountedRef.current = true; return }
    if (conflictRef.current) return  // 사용자가 고를 때까지 저장하지 않음
    setSaveState('pending')
    const snapNodes = stripLargeData(nodes)
    const snapEdges = edges
    const snapChars = characters
    const snapActiveId = activeId
    saveTimerRef.current = setTimeout(async () => {
      savingRef.current = true
      try {
        const dirtyNodes = snapNodes.filter(n => n.data?.resultUrl)
        console.log(`[auto-save] → projectId: ${snapActiveId}, resultUrl 있는 노드:`, dirtyNodes.map(n => `${n.id}(${n.data?.resultUrl?.slice(0,40)})`))
        if (snapActiveId) {
          await saveProject(snapActiveId, snapNodes, snapEdges, snapChars)
        } else {
          // 타이머 발동 시점에 이미 다른 경로(handleCreateProject 등)에서
          // 프로젝트가 생성됐을 수 있으므로, localStorage를 직접 확인하여 충돌 방지
          if (getActiveProjectId()) return
          const newTimerId = await createProject('내 프로젝트', snapNodes, snapEdges, snapChars)
          if (!newTimerId) return
          // createProject 대기 중 handleCreateProject가 먼저 완료되었을 수 있음 → 재확인
          if (!getActiveProjectId()) setActiveProjectId(newTimerId)
        }
        setSaveState('saved')
        setSavedAt(new Date())
      } catch (e) {
        if (e instanceof ProjectConflictError) { markConflict(e.projectId); return }
        console.warn('캔버스 저장 실패:', e)
        setSaveState('idle')
      } finally {
        savingRef.current = false
      }
    }, 1500)
    return () => clearTimeout(saveTimerRef.current)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, characters])

  // 다른 프로젝트로 떠나기 전 지금 화면 저장. 다른 창이 먼저 저장했으면 떠나지 않고 false
  // (충돌 상태면 저장하지 않고 그대로 떠남 — 사용자가 이미 알림을 봤고, 덮어쓰지 않는 쪽이 안전)
  const saveBeforeLeaving = useCallback(async () => {
    if (!activeId || conflictRef.current) { conflictRef.current = null; setConflict(null); return true }
    try {
      await saveProject(activeId, stripLargeData(getNodes()), getEdges(), characters)
      return true
    } catch (e) {
      if (e instanceof ProjectConflictError) { markConflict(e.projectId); return false }
      throw e
    }
  }, [activeId, characters, getNodes, getEdges, saveProject, markConflict])

  // 같은 프로젝트를 서버의 최신 내용으로 다시 불러온다 (다른 창에서 바뀐 경우).
  // 같은 프로젝트라 진행 중인 생성은 그대로 이어지도록 세대 번호는 올리지 않는다.
  const reloadFromServer = useCallback(async (id) => {
    if (!id || isSwitchingRef.current) return false
    isSwitchingRef.current = true
    try {
      clearTimeout(saveTimerRef.current)
      const data = await loadProject(id)
      if (!data || getActiveProjectId() !== id) return false
      isMountedRef.current = false  // 불러온 내용을 다시 저장하지 않음
      const { nodes: loadedNodes, edges: loadedEdges } = normalizeCanvas(data.nodes ?? nodes0, data.edges ?? edges0)
      setNodes(resetInProgressNodes(loadedNodes))
      setEdges(loadedEdges)
      setCharacters(data.characters ?? [])
      if (data.defaults) setProjectDefaults(data.defaults)
      resumeInProgressPolling(loadedNodes)
      conflictRef.current = null
      setConflict(null)
      setSaveState('idle')
      return true
    } finally {
      isSwitchingRef.current = false
    }
  }, [loadProject, setNodes, setEdges, setCharacters, setProjectDefaults, resumeInProgressPolling])

  // 충돌 해결: 다른 창 내용 불러오기
  const resolveConflictUseRemote = useCallback(() => reloadFromServer(activeId), [reloadFromServer, activeId])

  // 충돌 해결: 이 화면 내용으로 덮어쓰기
  const resolveConflictKeepMine = useCallback(async () => {
    if (!activeId) return
    clearTimeout(saveTimerRef.current)
    savingRef.current = true
    try {
      await saveProject(activeId, stripLargeData(getNodes()), getEdges(), characters, { force: true })
      conflictRef.current = null
      setConflict(null)
      setSaveState('saved')
      setSavedAt(new Date())
    } catch (e) {
      console.warn('덮어쓰기 실패:', e)
    } finally {
      savingRef.current = false
    }
  }, [activeId, characters, getNodes, getEdges, saveProject])

  // 창으로 돌아올 때: 다른 창이 그사이 저장했으면
  //  - 이 창에 저장 안 된 변경이 없으면 → 최신 내용을 불러옴
  //  - 있으면 → 충돌 알림 (덮어쓰지 않음)
  useEffect(() => {
    let checking = false
    const check = async () => {
      if (document.visibilityState !== 'visible' || checking) return
      if (!activeId || isSwitchingRef.current || savingRef.current || conflictRef.current) return
      checking = true
      try {
        if (!(await isChangedElsewhere(activeId))) return
        if (savingRef.current || getActiveProjectId() !== activeId) return
        if (saveStateRef.current === 'pending') { markConflict(activeId); return }
        if (await reloadFromServer(activeId)) {
          setReloadNotice(Date.now())
        }
      } finally {
        checking = false
      }
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [activeId, isChangedElsewhere, reloadFromServer, markConflict])

  const handleSwitchProject = useCallback(async (id) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    setPendingProjectId(id)
    try {
      clearTimeout(saveTimerRef.current)
      if (!(await saveBeforeLeaving())) return
      generationEpochRef.current++
      isMountedRef.current = false
      const data = await switchProject(id)
      if (data) {
        const { nodes: loadedNodes, edges: loadedEdges } = normalizeCanvas(data.nodes ?? nodes0, data.edges ?? edges0)
        const dirtyLoaded = loadedNodes.filter(n => n.data?.resultUrl)
        console.log(`[switchProject] 로드된 projectId: ${id}, resultUrl 있는 노드:`, dirtyLoaded.map(n => `${n.id}(${n.data?.resultUrl?.slice(0,40)})`))
        setNodes(resetInProgressNodes(loadedNodes))
        setEdges(loadedEdges)
        setCharacters(data.characters ?? [])
        const d = data.defaults ?? defaultProjectDefaults
        setProjectDefaults(d)
        setCanvasKey(id)
        resumeInProgressPolling(loadedNodes)
      }
      setSaveState('idle')
      setSavedAt(null)
      isMountedRef.current = false
    } finally {
      isSwitchingRef.current = false
      setIsSwitching(false)
      setPendingProjectId(null)
    }
  }, [saveBeforeLeaving, switchProject, setNodes, setEdges, setCharacters, setProjectDefaults, defaultProjectDefaults, generationEpochRef, resumeInProgressPolling])

  const handleDeleteProject = useCallback(async (id) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    clearTimeout(saveTimerRef.current)
    isMountedRef.current = false
    try {
      // 이미지 파일은 여기서 지우지 않는다 — 다른 프로젝트가 같은 파일을 쓸 수 있고, 안 쓰이면 서버 정리 작업이 삭제
      const remaining = await deleteProject(id)
      if (id === activeId) {
        // 프로젝트 전환과 똑같이: 지운 프로젝트에서 진행 중이던 생성 결과가 다음 캔버스에 쓰이지 않게 세대를 올림
        generationEpochRef.current++
        if (remaining.length > 0) {
          const nextId = remaining[0].id
          const data = await switchProject(nextId)
          if (data) {
            isMountedRef.current = false
            const { nodes: loadedNodes, edges: loadedEdges } = normalizeCanvas(data.nodes ?? nodes0, data.edges ?? edges0)
            setNodes(resetInProgressNodes(loadedNodes))
            setEdges(loadedEdges)
            setCharacters(data.characters ?? [])
            setProjectDefaults(data.defaults ?? defaultProjectDefaults)
            setCanvasKey(nextId)
            resumeInProgressPolling(loadedNodes)
          }
        } else {
          setNodes(nodes0)
          setEdges(edges0)
          setCharacters([])
          setProjectDefaults(defaultProjectDefaults)
          setCanvasKey(`empty-${Date.now()}`)
        }
        setSaveState('idle')
        setSavedAt(null)
        isMountedRef.current = false
      }
    } finally {
      isSwitchingRef.current = false
      setIsSwitching(false)
    }
  }, [activeId, deleteProject, switchProject, setNodes, setEdges, setCharacters, setProjectDefaults, defaultProjectDefaults, generationEpochRef, resumeInProgressPolling])

  const handleCreateProject = useCallback(async (name) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    try {
      clearTimeout(saveTimerRef.current)
      if (!(await saveBeforeLeaving())) return
      generationEpochRef.current++
      isMountedRef.current = false
      const freshNodes = JSON.parse(JSON.stringify(nodes0))
      const freshEdges = JSON.parse(JSON.stringify(edges0))
      const newId = await createProject(name, freshNodes, freshEdges, [])
      if (newId) setActiveProjectId(newId)
      setNodes(freshNodes)
      setEdges(freshEdges)
      setCharacters([])
      setCanvasKey(newId ?? `new-${Date.now()}`)
      setSaveState('idle')
      setSavedAt(null)
      isMountedRef.current = false  // handleSwitchProject와 동일하게: 첫 렌더에서 auto-save 차단
    } finally {
      isSwitchingRef.current = false
      setIsSwitching(false)
    }
  }, [saveBeforeLeaving, createProject, setActiveProjectId, setNodes, setEdges, setCharacters, generationEpochRef])

  return {
    isDataReady, canvasKey,
    saveState, savedAt, isSwitching, pendingProjectId,
    handleSwitchProject, handleDeleteProject, handleCreateProject,
    conflict, resolveConflictUseRemote, resolveConflictKeepMine, reloadNotice,
  }
}
