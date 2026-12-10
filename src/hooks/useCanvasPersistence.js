// 캔버스 저장·불러오기: 최초 로드, 자동 저장(1.5초 뒤), 프로젝트 전환·생성·삭제
// App.jsx 에서 그대로 옮긴 코드 — 동작을 바꾸지 말 것.
import { useState, useCallback, useEffect, useRef } from 'react'
import { getActiveProjectId } from './useProjects'
import { deleteProjectImages } from '../lib/imageDB'
import { nodes0, edges0, resetInProgressNodes } from '../lib/initialCanvas'
import { normalizeNodes, normalizeEdges, stripLargeData } from '../lib/canvasMigrations'
import { ownJobIdOf } from '../lib/nodeResult'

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
  } = projectApi

  const [isDataReady, setIsDataReady] = useState(false)
  const [canvasKey, setCanvasKey] = useState('initial')
  const [saveState, setSaveState] = useState('idle') // 'idle' | 'pending' | 'saved'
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
            const loadedNodes = normalizeNodes(data.nodes ?? nodes0)
            setNodes(resetInProgressNodes(loadedNodes))
            setEdges(normalizeEdges(data.edges ?? edges0, loadedNodes))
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
    setSaveState('pending')
    const snapNodes = stripLargeData(nodes)
    const snapEdges = edges
    const snapChars = characters
    const snapActiveId = activeId
    saveTimerRef.current = setTimeout(async () => {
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
        console.warn('캔버스 저장 실패:', e)
        setSaveState('idle')
      }
    }, 1500)
    return () => clearTimeout(saveTimerRef.current)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, characters])

  const handleSwitchProject = useCallback(async (id) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    setPendingProjectId(id)
    try {
      generationEpochRef.current++
      clearTimeout(saveTimerRef.current)
      isMountedRef.current = false
      if (activeId) await saveProject(activeId, stripLargeData(getNodes()), getEdges(), characters)
      const data = await switchProject(id)
      if (data) {
        const loadedNodes = normalizeNodes(data.nodes ?? nodes0)
        const dirtyLoaded = loadedNodes.filter(n => n.data?.resultUrl)
        console.log(`[switchProject] 로드된 projectId: ${id}, resultUrl 있는 노드:`, dirtyLoaded.map(n => `${n.id}(${n.data?.resultUrl?.slice(0,40)})`))
        setNodes(resetInProgressNodes(loadedNodes))
        setEdges(normalizeEdges(data.edges ?? edges0, loadedNodes))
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
  }, [activeId, characters, getNodes, getEdges, saveProject, switchProject, setNodes, setEdges, setCharacters, setProjectDefaults, defaultProjectDefaults, generationEpochRef, resumeInProgressPolling])

  const handleDeleteProject = useCallback(async (id) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    clearTimeout(saveTimerRef.current)
    isMountedRef.current = false
    try {
      // 삭제할 프로젝트의 노드/캐릭터 데이터로 이미지 키 수집
      if (id === activeId) {
        deleteProjectImages(getNodes(), characters, id).catch(() => {})
      } else {
        loadProject(id).then(data => {
          if (data) deleteProjectImages(data.nodes, data.characters, id).catch(() => {})
        })
      }
      const remaining = await deleteProject(id)
      if (id === activeId) {
        // 프로젝트 전환과 똑같이: 지운 프로젝트에서 진행 중이던 생성 결과가 다음 캔버스에 쓰이지 않게 세대를 올림
        generationEpochRef.current++
        if (remaining.length > 0) {
          const nextId = remaining[0].id
          const data = await switchProject(nextId)
          if (data) {
            isMountedRef.current = false
            const loadedNodes = normalizeNodes(data.nodes ?? nodes0)
            setNodes(resetInProgressNodes(loadedNodes))
            setEdges(normalizeEdges(data.edges ?? edges0, loadedNodes))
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
  }, [activeId, characters, getNodes, loadProject, deleteProject, switchProject, setNodes, setEdges, setCharacters, setProjectDefaults, defaultProjectDefaults, generationEpochRef, resumeInProgressPolling])

  const handleCreateProject = useCallback(async (name) => {
    if (isSwitchingRef.current) return
    isSwitchingRef.current = true
    setIsSwitching(true)
    try {
      generationEpochRef.current++
      clearTimeout(saveTimerRef.current)
      isMountedRef.current = false
      if (activeId) await saveProject(activeId, stripLargeData(getNodes()), getEdges(), characters)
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
  }, [activeId, characters, getNodes, getEdges, saveProject, createProject, setActiveProjectId, setNodes, setEdges, setCharacters, generationEpochRef])

  return {
    isDataReady, canvasKey,
    saveState, savedAt, isSwitching, pendingProjectId,
    handleSwitchProject, handleDeleteProject, handleCreateProject,
  }
}
