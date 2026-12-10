import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useAuth } from './lib/AuthContext'
import LoginPage from './components/LoginPage'
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap,
  useNodesState, useEdgesState, useReactFlow,
  addEdge, BackgroundVariant,
} from '@xyflow/react'
import { CANVAS_API, apiFetch } from './lib/config'
import { CharactersContext } from './lib/CharactersContext'
import { AssetsContext } from './lib/AssetsContext'
import { ProjectContext } from './lib/ProjectContext'
import { saveImage as saveImageDB, deleteImage as deleteImageDB } from './lib/imageDB'
import { useProjects } from './hooks/useProjects'
import { useCanvasPersistence } from './hooks/useCanvasPersistence'
import { useAssets } from './hooks/useAssets'
import { nodes0, edges0, buildScene, buildCharSection, nodeTemplates, SCENE_Y_STEP, CHAR_Y_STEP, BG_Y } from './lib/initialCanvas'
import { addCharSectionRef, deleteCharSectionRef } from './lib/charSectionHandlerRef'
import { useClaudeGenerate } from './hooks/useClaudeGenerate'
import { useHiggsfieldGenerate } from './hooks/useHiggsfieldGenerate'
import { useVersionCheck } from './hooks/useVersionCheck'
import '@xyflow/react/dist/style.css'
import './App.css'

import ReviewGateNode from './nodes/ReviewGateNode'
import StyleAnchorInputNode from './nodes/StyleAnchorInputNode'
import TextInputNode from './nodes/TextInputNode'
import VideoDirectionNode from './nodes/VideoDirectionNode'
import ClaudeNode from './nodes/ClaudeNode'
import HiggsfieldNode from './nodes/HiggsfieldNode'
import SectionBackgroundNode from './nodes/SectionBackgroundNode'
import ReferenceImageNode from './nodes/ReferenceImageNode'
import ContextMenu from './components/ContextMenu'
import SceneNavBar from './components/SceneNavBar'
import UsageCards from './components/app/UsageCards'
import AssetsPanel from './components/app/AssetsPanel'
import DefaultsModal from './components/app/DefaultsModal'
import ChangelogModal from './components/app/ChangelogModal'
import ConfirmDeleteModal from './components/app/ConfirmDeleteModal'
import UpdateBanner from './components/app/UpdateBanner'
import ElementRegisterModal from './components/app/ElementRegisterModal'

const DEFAULT_PROJ_DEFAULTS = {
  image: { model: 'nano_banana_pro', quality: '1k', aspectRatio: 'auto' },
  video: { videoModel: 'kling3_0', videoMode: 'pro', videoAspect: '9:16', sound: 'off', duration: 5 },
}

const nodeTypes = {
  reviewGate: ReviewGateNode,
  styleAnchorInput: StyleAnchorInputNode,
  textInput: TextInputNode,
  videoDirectionInput: VideoDirectionNode,
  claudeNode: ClaudeNode,
  higgsfieldNode: HiggsfieldNode,
  sectionBackground: SectionBackgroundNode,

  referenceImage: ReferenceImageNode,
}

function FlowCanvas() {
  const { screenToFlowPosition, getNodes, getEdges, fitView } = useReactFlow()
  const { user } = useAuth()

  const [nodes, setNodes, onNodesChange] = useNodesState(nodes0)
  const [edges, setEdges, onEdgesChange] = useEdgesState(edges0)
  const [characters, setCharacters] = useState([])

  // ── 프로젝트 관리 ──────────────────────────────────────────────────────
  const projectApi = useProjects(user)
  const { projects, activeId, activeProject, saveProjectDefaults, renameProject } = projectApi

  const [projectDefaults, setProjectDefaults] = useState(DEFAULT_PROJ_DEFAULTS)
  const [showDefaultsModal, setShowDefaultsModal] = useState(false)
  const [showAssetsPanel, setShowAssetsPanel] = useState(false)

  // ── Element 등록 모달 ───────────────────────────────────────────────────
  const [showElemRegModal, setShowElemRegModal] = useState(false)
  const [showEdges, setShowEdges] = useState(true)

  // 생성 세대 번호: 프로젝트를 바꾸면 올려서, 이전 프로젝트의 진행 중 생성 결과가 새 캔버스에 쓰이지 않게 한다
  const generationEpochRef = useRef(0)

  // ── Undo history ─────────────────────────────────────────────────────
  // 되돌리기는 "지운 것을 다시 넣는" 동작만 한다.
  // 캔버스 전체를 과거 스냅샷으로 교체하면 그 뒤에 만든 결과·입력이 통째로 사라지므로 절대 그렇게 하지 않는다.
  const undoStackRef = useRef([])  // 삭제 기록: { nodes, edges }
  const redoStackRef = useRef([])  // 되돌린 삭제: { nodeIds, edgeIds }

  // 삭제 직전에 호출 — 지워질 노드·엣지만 현재 데이터 그대로 기록한다
  const recordRemoval = useCallback((isNodeRemoved, isEdgeRemoved) => {
    const removedNodes = getNodes().filter(isNodeRemoved)
    const removedIds = new Set(removedNodes.map(n => n.id))
    const removedEdges = getEdges().filter(e =>
      isEdgeRemoved(e) || removedIds.has(e.source) || removedIds.has(e.target))
    if (removedNodes.length === 0 && removedEdges.length === 0) return
    undoStackRef.current.push({ nodes: removedNodes, edges: removedEdges })
    if (undoStackRef.current.length > 50) undoStackRef.current.shift()
    redoStackRef.current = []
  }, [getNodes, getEdges])

  // 다른 프로젝트의 삭제 기록이 현재 프로젝트에 되살아나지 않도록 프로젝트가 바뀌면 비운다
  useEffect(() => {
    undoStackRef.current = []
    redoStackRef.current = []
  }, [activeId])

  // ── 키보드 삭제 확인 ─────────────────────────────────────────────────
  const [confirmDelete, setConfirmDelete] = useState(false)
  const pendingDeleteRef = useRef(null)

  const onNodesChangeWithHistory = useCallback((changes) => {
    const ids = new Set(changes.filter(c => c.type === 'remove').map(c => c.id))
    if (ids.size > 0) recordRemoval(n => ids.has(n.id), () => false)
    onNodesChange(changes)
  }, [onNodesChange, recordRemoval])

  const onEdgesChangeWithHistory = useCallback((changes) => {
    const ids = new Set(changes.filter(c => c.type === 'remove').map(c => c.id))
    if (ids.size > 0) recordRemoval(() => false, e => ids.has(e.id))
    onEdgesChange(changes)
  }, [onEdgesChange, recordRemoval])

  const sectionDragRef = useRef(null)

  const onSectionDragStart = useCallback((_, node) => {
    if (node.type !== 'sectionBackground') return
    const { x: sx, y: sy } = node.position
    const w = node.data.width ?? 940
    const h = node.data.height ?? 500
    const captiveIds = getNodes()
      .filter(n => n.type !== 'sectionBackground')
      .filter(n => n.position.x >= sx && n.position.x <= sx + w && n.position.y >= sy && n.position.y <= sy + h)
      .map(n => n.id)
    sectionDragRef.current = { captiveIds, lastPos: { ...node.position } }
    setNodes(nds => nds.map(n => n.id === node.id ? { ...n, data: { ...n.data, isDragging: true } } : n))
  }, [getNodes, setNodes])

  const onSectionDrag = useCallback((_, node) => {
    if (node.type !== 'sectionBackground' || !sectionDragRef.current) return
    const { lastPos, captiveIds } = sectionDragRef.current
    const dx = node.position.x - lastPos.x
    const dy = node.position.y - lastPos.y
    sectionDragRef.current.lastPos = { ...node.position }
    if (!captiveIds.length) return
    setNodes(nds => nds.map(n =>
      captiveIds.includes(n.id)
        ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } }
        : n
    ))
  }, [setNodes])

  const onSectionDragStop = useCallback((_, node) => {
    if (node.type !== 'sectionBackground') return
    sectionDragRef.current = null
    setNodes(nds => nds.map(n => n.id === node.id ? { ...n, data: { ...n.data, isDragging: false } } : n))
  }, [setNodes])

  useClaudeGenerate(activeId)
  const { assets, saveAsset, deleteAsset } = useAssets(user)
  const resumePolling = useHiggsfieldGenerate(characters, assets, generationEpochRef)

  const {
    isDataReady, canvasKey,
    saveState, savedAt, isSwitching, pendingProjectId,
    handleSwitchProject, handleDeleteProject, handleCreateProject,
  } = useCanvasPersistence({
    projectApi, defaultProjectDefaults: DEFAULT_PROJ_DEFAULTS,
    nodes, edges, characters,
    setNodes, setEdges, setCharacters, setProjectDefaults,
    getNodes, getEdges,
    resumePolling, generationEpochRef,
  })

  const handleResetProject = useCallback(() => {
    const DROP = ['resultUrl', 'resultHistory', 'resultIndex', 'status', 'jobId', 'creditsUsed', 'approved',
                  'error', 'generatingStartedAt', 'generatedAt', 'sheetGenerating', 'sheetError']
    setNodes(nds => nds.map(n => {
      if (n.type !== 'higgsfieldNode') return n
      const clean = { ...n.data }
      DROP.forEach(k => delete clean[k])
      clean.status = 'idle'
      return { ...n, data: clean }
    }))
  }, [setNodes])

  // ── 캐릭터 저장소 (프로젝트별 — auto-save와 함께 저장됨) ────────────────
  // 업로드에 성공하면 저장된 Storage 키를 반환 (URL 캐릭터이거나 업로드 실패 시 null)
  const saveCharacter = useCallback(async (name, resultUrl) => {
    const id = `char-${Date.now()}`
    if (!resultUrl?.startsWith('data:')) {
      setCharacters(prev => [...prev, { id, name, resultUrl }])
      return null
    }
    setCharacters(prev => [...prev, { id, name, hasLocalImage: true }])
    const ok = await saveImageDB(`char-${id}`, resultUrl).catch(() => false)
    if (!ok) console.warn('캐릭터 이미지 저장 실패:', id)
    return ok ? `char-${id}` : null
  }, [])
  const deleteCharacter = useCallback((charId) => {
    setCharacters(prev => prev.filter(c => c.id !== charId))
    // 레퍼런스 노드가 이 파일을 공유 중이면 남겨둠 — 참조가 모두 끊기면 서버 정리 작업이 삭제
    const sharedByNode = getNodes().some(n => n.data?.imageKey === `char-${charId}`)
    if (!sharedByNode) deleteImageDB(`char-${charId}`).catch(() => {})
  }, [getNodes])
  const [contextMenu, setContextMenu] = useState(null)
  const [theme, setTheme] = useState(() => localStorage.getItem('canvas-theme') ?? 'dark')
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('canvas-theme', theme)
  }, [theme])

  const toggleTheme = () => {
    document.documentElement.classList.add('theme-transitioning')
    setTheme(t => t === 'dark' ? 'light' : 'dark')
    setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 350)
  }


  // ── 캐릭터 섹션 추가/삭제 ────────────────────────────────────
  const addCharSection = useCallback(() => {
    const bg1Nodes = getNodes().filter(n => n.id === 'bg-s1' || n.id.startsWith('bg-s1-'))
    const maxBgY = bg1Nodes.length ? Math.max(...bg1Nodes.map(n => n.position.y)) : BG_Y - CHAR_Y_STEP
    const nextCharIdx = Math.ceil((maxBgY - BG_Y) / CHAR_Y_STEP) + 2
    const { nodes: newNodes, edges: newEdges } = buildCharSection(nextCharIdx)
    setNodes(nds => [...nds, ...newNodes])
    setEdges(eds => [...eds, ...newEdges])
  }, [getNodes, setNodes, setEdges])

  const deleteCharSection = useCallback((uid) => {
    if (!uid) return
    recordRemoval(n => n.id.endsWith(`-${uid}`), e => e.id.endsWith(`-${uid}`))
    setNodes(nds => nds.filter(n => !n.id.endsWith(`-${uid}`)))
    setEdges(eds => eds.filter(e => !e.id.endsWith(`-${uid}`)))
  }, [recordRemoval, setNodes, setEdges])

  useEffect(() => { addCharSectionRef.current = addCharSection }, [addCharSection])
  useEffect(() => { deleteCharSectionRef.current = deleteCharSection }, [deleteCharSection])

  // ── 씬 삭제 ──────────────────────────────────────────────────
  const deleteScene = useCallback((uid) => {
    if (!uid) return  // 씬 1 보호
    recordRemoval(n => n.id.endsWith(`-${uid}`), e => e.id.endsWith(`-${uid}`))
    setNodes(nds => nds.filter(n => !n.id.endsWith(`-${uid}`)))
    setEdges(eds => eds.filter(e => !e.id.endsWith(`-${uid}`)))
  }, [recordRemoval, setNodes, setEdges])

  // ── 씬 추가 ──────────────────────────────────────────────────
  const addScene = useCallback(() => {
    const bg2Nodes = getNodes().filter(n => n.id === 'bg-s2' || n.id.startsWith('bg-s2-'))
    const maxBgY = bg2Nodes.length ? Math.max(...bg2Nodes.map(n => n.position.y)) : BG_Y - SCENE_Y_STEP
    // 삭제로 생긴 갭을 건너뛰기 위해 max y 기준으로 다음 위치 계산
    const nextSceneIdx = Math.ceil((maxBgY - BG_Y) / SCENE_Y_STEP) + 2
    const { nodes: newNodes, edges: newEdges } = buildScene(nextSceneIdx, projectDefaults.image, projectDefaults.video)
    setNodes(nds => [...nds, ...newNodes])
    setEdges(eds => [...eds, ...newEdges])
  }, [getNodes, setNodes, setEdges, projectDefaults])

  const applyDefaultsToAll = useCallback((defaults) => {
    const d = defaults ?? projectDefaults
    const targetPromptType = d.video?.videoModel === 'seedance_2_0' ? 'claudeSeedance' : 'claudeVideo'
    setNodes(nds => nds.map(n => {
      if (n.type === 'claudeNode' && ['claudeVideo', 'claudeSeedance'].includes(n.data?.promptType))
        return { ...n, data: { ...n.data, promptType: targetPromptType } }
      if (n.type !== 'higgsfieldNode') return n
      if (n.data.type === 'image' && n.data.label !== '캐릭터 생성')
        return { ...n, data: { ...n.data, ...d.image } }
      if (n.data.type === 'video')
        return { ...n, data: { ...n.data, ...d.video } }
      return n
    }))
  }, [setNodes, projectDefaults])

  // 노드 연결
  const onConnect = useCallback((params) => {
    setEdges(eds => addEdge({ ...params, type: 'smoothstep' }, eds))
  }, [setEdges])

  // ── Higgsfield 크레딧 조회 ───────────────────────────────
  const [hfCredits, setHfCredits] = useState(null)
  const [hfCreditsRaw, setHfCreditsRaw] = useState(null)
  const fetchHfCredits = useCallback(() => {
    apiFetch('/api/higgsfield/credits')
      .then(r => r.json())
      .then(d => {
        if (d.error) { setHfCredits('error'); return }
        setHfCredits(d.credits)
        setHfCreditsRaw(d.raw ?? null)
      })
      .catch(() => setHfCredits('error'))
  }, [])

  // ── 업데이트 알림 ─────────────────────────────────────────
  const { hasUpdate, changelog } = useVersionCheck()
  const [showChangelog, setShowChangelog] = useState(false)
  const [changelogSeen, setChangelogSeen] = useState(() => {
    try { return localStorage.getItem('changelog-seen-v3') ?? '' } catch { return '' }
  })
  const changelogNewKey = useMemo(() => {
    if (!changelog.length) return ''
    const first = changelog[0]
    const newCount = first.items?.filter(i => i.startsWith('[NEW]')).length ?? 0
    return `${first.date}-${newCount}`
  }, [changelog])
  const openChangelogModal = useCallback(() => setShowChangelog(true), [])
  const closeChangelog = useCallback(() => {
    try { localStorage.setItem('changelog-seen-v3', changelogNewKey) } catch (e) { void e }
    setChangelogSeen(changelogNewKey)
    setShowChangelog(false)
  }, [changelogNewKey])

  // ── Higgsfield 인증 오류 감지 ────────────────────────────
  const hasHiggsfieldAuthError = useMemo(
    () => nodes.some(n => n.data?.status === 'auth_error') || hfCredits === 'error',
    [nodes, hfCredits]
  )
  useEffect(() => {
    fetchHfCredits()
    const interval = setInterval(fetchHfCredits, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [fetchHfCredits])
  useEffect(() => {
    const handler = () => { if (!document.hidden) fetchHfCredits() }
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [fetchHfCredits])
  useEffect(() => {
    const handler = () => setTimeout(fetchHfCredits, 3000)
    window.addEventListener('higgsfield-generate-done', handler)
    return () => window.removeEventListener('higgsfield-generate-done', handler)
  }, [fetchHfCredits])

  // ── Claude 사용량 조회 ───────────────────────────────────
  const [claudeCost, setClaudeCost] = useState(null)
  const fetchClaudeCost = useCallback(() => {
    if (!activeId) return
    apiFetch(`/api/usage/claude?projectId=${encodeURIComponent(activeId)}`)
      .then(r => r.json())
      .then(d => {
        if (d.error) { setClaudeCost('error'); return }
        setClaudeCost(d.cost ?? 0)
      })
      .catch(() => setClaudeCost('error'))
  }, [activeId])
  useEffect(() => { fetchClaudeCost() }, [fetchClaudeCost])
  useEffect(() => {
    const handler = () => fetchClaudeCost()
    window.addEventListener('claude-generate-done', handler)
    return () => window.removeEventListener('claude-generate-done', handler)
  }, [fetchClaudeCost])

  // ── 활성 노드 엣지 강조 ──────────────────────────────────
  const activeEdges = useMemo(() => {
    const activeIds = new Set(
      nodes
        .filter(n => n.data?.status === 'loading' || n.data?.status === 'generating')
        .map(n => n.id)
    )
    if (activeIds.size === 0) return edges
    return edges.map(edge => {
      if (!activeIds.has(edge.source) && !activeIds.has(edge.target)) return edge
      return {
        ...edge,
        animated: true,
        style: { ...edge.style, stroke: '#22c55e', strokeWidth: 2 },
        className: (edge.className ?? '') + ' edge-active',
      }
    })
  }, [edges, nodes])

  // ── 우클릭: 빈 캔버스 ────────────────────────────────────
  const onPaneContextMenu = useCallback((event) => {
    event.preventDefault()
    const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    setContextMenu({ x: event.clientX, y: event.clientY, flowPos, mode: 'pane' })
  }, [screenToFlowPosition])

  // ── 우클릭: 노드 ─────────────────────────────────────────
  const onNodeContextMenu = useCallback((event, node) => {
    if (node.selectable === false) return
    event.preventDefault()
    setContextMenu({ x: event.clientX, y: event.clientY, mode: 'node', nodeId: node.id })
  }, [])

  // ── 우클릭: 엣지 ─────────────────────────────────────────
  const onEdgeContextMenu = useCallback((event, edge) => {
    event.preventDefault()
    setContextMenu({ x: event.clientX, y: event.clientY, mode: 'edge', edgeId: edge.id })
  }, [])

  const onPaneClick = useCallback(() => setContextMenu(null), [])

  // ── 노드 추가 ─────────────────────────────────────────────
  const handleAddNode = useCallback((nodeKey) => {
    const tmpl = nodeTemplates[nodeKey]
    if (!tmpl || !contextMenu) return
    setNodes(nds => [
      ...nds,
      {
        id: `${nodeKey}-${Date.now()}`,
        position: contextMenu.flowPos,
        ...tmpl,
      },
    ])
  }, [contextMenu, setNodes])

  // ── 노드 삭제 / 복제 ─────────────────────────────────────
  const handleNodeAction = useCallback((action) => {
    if (!contextMenu?.nodeId) return
    const id = contextMenu.nodeId
    if (action === 'delete') {
      recordRemoval(n => n.id === id, () => false)
      setNodes(nds => nds.filter(n => n.id !== id))
      setEdges(eds => eds.filter(e => e.source !== id && e.target !== id))
    } else if (action === 'duplicate') {
      const node = nodes.find(n => n.id === id)
      if (!node) return
      setNodes(nds => [
        ...nds,
        { ...node, id: `${node.type}-${Date.now()}`, position: { x: node.position.x + 30, y: node.position.y + 30 }, selected: false },
      ])
    }
  }, [contextMenu, nodes, recordRemoval, setNodes, setEdges])

  // ── 엣지 삭제 ─────────────────────────────────────────────
  const handleEdgeAction = useCallback((action) => {
    if (!contextMenu?.edgeId) return
    if (action === 'delete') {
      recordRemoval(() => false, e => e.id === contextMenu.edgeId)
      setEdges(eds => eds.filter(e => e.id !== contextMenu.edgeId))
    }
  }, [contextMenu, recordRemoval, setEdges])

  useEffect(() => {
    const blockCut = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'x') {
        const el = document.activeElement
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', blockCut, true)
    return () => window.removeEventListener('keydown', blockCut, true)
  }, [])

  useEffect(() => {
    const handleUndoRedo = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'z') return
      const el = document.activeElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      e.preventDefault()
      if (e.shiftKey) {
        // 다시 실행: 방금 되살린 것만 다시 지운다 (지금 데이터를 기록해 두어 또 되돌릴 수 있게)
        const entry = redoStackRef.current.pop()
        if (!entry) return
        const nodeIds = new Set(entry.nodeIds)
        const edgeIds = new Set(entry.edgeIds)
        undoStackRef.current.push({
          nodes: getNodes().filter(n => nodeIds.has(n.id)),
          edges: getEdges().filter(eg => edgeIds.has(eg.id)),
        })
        setNodes(nds => nds.filter(n => !nodeIds.has(n.id)))
        setEdges(eds => eds.filter(eg => !edgeIds.has(eg.id)))
      } else {
        // 되돌리기: 마지막으로 지운 노드·엣지를 현재 캔버스에 다시 추가한다. 다른 노드는 건드리지 않는다.
        const entry = undoStackRef.current.pop()
        if (!entry) return
        setNodes(nds => {
          const have = new Set(nds.map(n => n.id))
          return [...nds, ...entry.nodes.filter(n => !have.has(n.id))]
        })
        setEdges(eds => {
          const have = new Set(eds.map(eg => eg.id))
          return [...eds, ...entry.edges.filter(eg => !have.has(eg.id))]
        })
        redoStackRef.current.push({
          nodeIds: entry.nodes.map(n => n.id),
          edgeIds: entry.edges.map(eg => eg.id),
        })
      }
    }
    window.addEventListener('keydown', handleUndoRedo)
    return () => window.removeEventListener('keydown', handleUndoRedo)
  }, [getNodes, getEdges, setNodes, setEdges])

  useEffect(() => {
    const handler = (e) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const el = document.activeElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      const selNodes = getNodes().filter(n => n.selected)
      const selEdges = getEdges().filter(eg => eg.selected)
      if (selNodes.length === 0 && selEdges.length === 0) return
      e.preventDefault()
      pendingDeleteRef.current = {
        nodeIds: selNodes.map(n => n.id),
        edgeIds: selEdges.map(eg => eg.id),
      }
      setConfirmDelete(true)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [getNodes, getEdges])

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDeleteRef.current) return
    const { nodeIds, edgeIds } = pendingDeleteRef.current
    const pendingNodeIds = new Set(nodeIds)
    const pendingEdgeIds = new Set(edgeIds)
    recordRemoval(n => pendingNodeIds.has(n.id), e => pendingEdgeIds.has(e.id))
    if (nodeIds.length > 0) {
      const idSet = new Set(nodeIds)
      setNodes(nds => nds.filter(n => !idSet.has(n.id)))
      setEdges(eds => eds.filter(e => !idSet.has(e.source) && !idSet.has(e.target)))
    }
    if (edgeIds.length > 0) {
      const edgeIdSet = new Set(edgeIds)
      setEdges(eds => eds.filter(e => !edgeIdSet.has(e.id)))
    }
    pendingDeleteRef.current = null
    setConfirmDelete(false)
  }, [recordRemoval, setNodes, setEdges])

  useEffect(() => {
    if (!confirmDelete) return
    const handler = (e) => {
      if (e.key === 'Escape') { pendingDeleteRef.current = null; setConfirmDelete(false) }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [confirmDelete])

  useEffect(() => {
    const handler = (e) => {
      if (e.shiftKey && e.code === 'Space') {
        const el = document.activeElement
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
        e.preventDefault()
        fitView({ padding: 0.1, duration: 400 })
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [fitView])

  const handleContextMenuSelect = useCallback((key) => {
    if (contextMenu?.mode === 'node') handleNodeAction(key)
    else if (contextMenu?.mode === 'edge') handleEdgeAction(key)
    else handleAddNode(key)
  }, [contextMenu, handleNodeAction, handleEdgeAction, handleAddNode])

  // 이미지 드롭 → image 노드 생성

  return (
    <AssetsContext.Provider value={{ assets, saveAsset, deleteAsset }}>
    <CharactersContext.Provider value={{ characters, saveCharacter, deleteCharacter }}>
    <ProjectContext.Provider value={activeId}>
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh' }}>
      <SceneNavBar
        nodes={nodes}
        onAddScene={addScene}
        onDeleteScene={deleteScene}
        projects={projects}
        activeProject={activeProject}
        saveState={saveState}
        savedAt={savedAt}
        isSwitching={isSwitching}
        pendingProjectId={pendingProjectId}
        onSwitchProject={handleSwitchProject}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
        onRenameProject={renameProject}
        onResetProject={handleResetProject}
      />
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
      {!isDataReady && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 9999,
          background: 'var(--bg, #0A0A0F)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column', gap: 12,
        }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--t1, #F4F4F4)' }}>Canvas</div>
          <div style={{ fontSize: 12, color: 'rgba(244,244,244,0.4)' }}>불러오는 중...</div>
        </div>
      )}
      {/* 좌하단 버튼 그룹 */}
      <div style={{
        position: 'fixed', bottom: 129, left: 12, zIndex: 10,
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        {/* 프로젝트 기본값 설정 버튼 */}
        <button
          onClick={() => setShowDefaultsModal(true)}
          title="생성 기본값 설정"
          style={{
            height: 32, paddingInline: 10, borderRadius: 7,
            border: '1px solid var(--controls-border)',
            background: 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
            fontSize: 11, fontWeight: 700, color: 'var(--t4)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >⚙ 생성 기본값</button>

        {/* Element 등록 버튼 */}
        <button
          onClick={() => setShowElemRegModal(true)}
          title="Element 등록"
          style={{
            height: 32, paddingInline: 10, borderRadius: 7,
            border: '1px solid var(--controls-border)',
            background: 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
            fontSize: 11, fontWeight: 700, color: 'var(--drop-accent)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >✦ Element 등록</button>

      {/* 기본값 설정 모달 */}
      {showDefaultsModal && (
        <DefaultsModal
          initial={projectDefaults}
          onClose={() => setShowDefaultsModal(false)}
          onSave={(draft, applyToAll) => {
            setProjectDefaults(draft)
            saveProjectDefaults(activeId, draft)
            if (applyToAll) applyDefaultsToAll(draft)
            setShowDefaultsModal(false)
          }}
        />
      )}

        <button
          disabled={!hasHiggsfieldAuthError}
          onClick={() => {
            const isLocal = CANVAS_API === 'http://localhost:3002'
            const url = isLocal
              ? 'http://localhost:3002/auth/higgsfield/start'
              : `http://localhost:3002/auth/higgsfield/start?relay=${encodeURIComponent(CANVAS_API)}`
            window.open(url, '_blank')
          }}
          title={hasHiggsfieldAuthError ? 'Higgsfield 재연결' : 'Higgsfield 연결됨'}
          style={{
            height: 32, paddingInline: 10, borderRadius: 7,
            border: `1px solid ${hasHiggsfieldAuthError ? 'rgba(245,158,11,0.55)' : 'var(--controls-border)'}`,
            background: hasHiggsfieldAuthError ? 'rgba(245,158,11,0.14)' : 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: hasHiggsfieldAuthError ? 'pointer' : 'default',
            display: 'flex', alignItems: 'center', gap: 5,
            fontSize: 11, fontWeight: 700,
            color: hasHiggsfieldAuthError ? '#F59E0B' : 'var(--t4)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
            transition: 'all 0.2s',
            opacity: hasHiggsfieldAuthError ? 1 : 0.5,
          }}
        >
          <span style={{
            width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
            background: hasHiggsfieldAuthError ? '#F59E0B' : '#22c55e',
            boxShadow: hasHiggsfieldAuthError ? '0 0 6px #F59E0B' : '0 0 6px #22c55e',
          }} />
          {hasHiggsfieldAuthError ? '재연결 필요' : 'HF 연결됨'}
        </button>
      {/* 크레딧 / 사용량 카드 */}
      <UsageCards
        hfCredits={hfCredits} hfCreditsRaw={hfCreditsRaw} onRefreshHf={fetchHfCredits}
        claudeCost={claudeCost} onRefreshClaude={fetchClaudeCost}
      />
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? '라이트 모드' : '다크 모드'}
          style={{
            width: 32, height: 32, borderRadius: 7,
            border: '1px solid var(--controls-border)',
            background: 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: theme === 'dark' ? '#a0b0d0' : '#5a6a90',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >
          {theme === 'dark'
            ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
          }
        </button>

        {/* 연결선 표시/숨김 버튼 */}
        <button
          onClick={() => setShowEdges(v => !v)}
          title={showEdges ? '연결선 숨기기' : '연결선 보이기'}
          style={{
            width: 32, height: 32, borderRadius: 7,
            border: `1px solid ${!showEdges ? 'rgba(41,217,217,0.5)' : 'var(--controls-border)'}`,
            background: !showEdges ? 'rgba(41,217,217,0.1)' : 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={!showEdges ? '#29D9D9' : 'var(--controls-fill)'} strokeWidth="2" strokeLinecap="round">
            {showEdges
              ? <><path d="M5 12h14"/><path d="M5 6h14"/><path d="M5 18h14"/></>
              : <><path d="M5 12h14" strokeDasharray="4 2"/><path d="M5 6h14" strokeDasharray="4 2"/><path d="M5 18h14" strokeDasharray="4 2"/></>
            }
          </svg>
        </button>

        {/* 제품 이미지 관리 버튼 */}
        <button
          onClick={() => setShowAssetsPanel(v => !v)}
          title="제품 이미지 관리"
          style={{
            width: 32, height: 32, borderRadius: 7,
            border: `1px solid ${showAssetsPanel ? 'rgba(41,217,217,0.5)' : 'var(--controls-border)'}`,
            background: showAssetsPanel ? 'rgba(41,217,217,0.1)' : 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 15, boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          }}
        >📦</button>

        {/* 제품 이미지 패널 */}
        {showAssetsPanel && <AssetsPanel assets={assets} onAdd={saveAsset} onDelete={deleteAsset} />}

        {/* 업데이트 내역 버튼 */}
        <button
          onClick={() => openChangelogModal()}
          title="업데이트 내역"
          style={{
            width: 32, height: 32, borderRadius: 7,
            border: '1px solid var(--controls-border)',
            background: 'var(--controls-bg)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 15, boxShadow: '0 2px 8px rgba(0,0,0,0.2)', position: 'relative',
          }}
        >
          🚀
          {hasUpdate && (
            <span style={{
              position: 'absolute', top: 4, right: 4,
              width: 7, height: 7, borderRadius: '50%',
              background: '#ef4444', boxShadow: '0 0 4px rgba(239,68,68,0.8)',
            }} />
          )}
        </button>
      </div>

      <ReactFlow
        key={canvasKey}
        className={showEdges ? '' : 'edges-hidden'}
        nodes={nodes}
        edges={activeEdges}
        onNodesChange={onNodesChangeWithHistory}
        onEdgesChange={onEdgesChangeWithHistory}
        onConnect={onConnect}
        onNodeDragStart={onSectionDragStart}
        onNodeDrag={onSectionDrag}
        onNodeDragStop={onSectionDragStop}
        onPaneContextMenu={onPaneContextMenu}
        onPaneClick={onPaneClick}
        onNodeContextMenu={onNodeContextMenu}
        onEdgeContextMenu={onEdgeContextMenu}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.1 }}
        panOnScroll
        panOnDrag={[1, 2]}
        zoomOnScroll={false}
        selectionOnDrag={false}
        minZoom={0.08}
        maxZoom={2}
        defaultEdgeOptions={{ type: 'smoothstep' }}
        deleteKeyCode={null}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1}
          color={theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)'}
        />
        <Controls style={{ background: 'var(--controls-bg)', border: '1px solid var(--controls-border)', borderRadius: 8 }} />
        <MiniMap
          style={{ background: 'var(--minimap-bg)', border: '1px solid var(--controls-border)', borderRadius: 8 }}
          nodeColor="rgba(41,217,217,0.35)"
          maskColor="var(--minimap-mask)"
        />
      </ReactFlow>

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          mode={contextMenu.mode ?? 'pane'}
          onSelect={handleContextMenuSelect}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* 업데이트 알림 배너 */}
      {hasUpdate && <UpdateBanner onOpenChangelog={() => openChangelogModal()} />}

      {/* 업데이트 내역 모달 */}
      {showChangelog && (
        <ChangelogModal
          changelog={changelog}
          showNewBadge={changelogNewKey !== changelogSeen && changelogNewKey !== ''}
          onClose={closeChangelog}
        />
      )}

      {confirmDelete && (
        <ConfirmDeleteModal
          onCancel={() => { pendingDeleteRef.current = null; setConfirmDelete(false) }}
          onConfirm={handleConfirmDelete}
        />
      )}

      </div>
    </div>
    </ProjectContext.Provider>
    </CharactersContext.Provider>
    {/* Element 등록 모달 (포털) */}
    {showElemRegModal && (
      <ElementRegisterModal characters={characters} nodes={nodes} onClose={() => setShowElemRegModal(false)} />
    )}
    </AssetsContext.Provider>
  )
}

export default function App() {
  const { user } = useAuth()

  if (user === undefined) return null  // 로딩중
  if (user === null) return <LoginPage />

  return (
    <ReactFlowProvider>
      <FlowCanvas />
    </ReactFlowProvider>
  )
}
