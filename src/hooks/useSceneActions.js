// 씬·캐릭터 섹션 추가/삭제, 섹션 배경 끌기, 기본값 전체 적용, 프로젝트 초기화 (App.jsx 에서 옮김)
import { useCallback, useEffect, useRef } from 'react'
import { buildScene, buildCharSection, SCENE_Y_STEP, CHAR_Y_STEP } from '../lib/initialCanvas'
import { addCharSectionRef, deleteCharSectionRef } from '../lib/charSectionHandlerRef'
import { nextSectionIndex, inSection, sectionCaptiveIds, applyDefaultsToNodes, resetGeneratedResults } from '../lib/sceneOps'

export function useSceneActions({ getNodes, setNodes, setEdges, recordRemoval, projectDefaults }) {
  // ── 섹션 배경 끌기: 배경 안의 노드를 같이 옮긴다 ──
  const sectionDragRef = useRef(null)

  const onSectionDragStart = useCallback((_, node) => {
    if (node.type !== 'sectionBackground') return
    const captiveIds = sectionCaptiveIds(getNodes(), node)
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

  // ── 섹션 하나 지우기 (되돌리기 기록 포함) ──
  const removeSection = useCallback((uid) => {
    const match = inSection(uid)
    recordRemoval(match, match)
    setNodes(nds => nds.filter(n => !match(n)))
    setEdges(eds => eds.filter(e => !match(e)))
  }, [recordRemoval, setNodes, setEdges])

  // ── 캐릭터 섹션 추가/삭제 ──
  const addCharSection = useCallback(() => {
    const { nodes: newNodes, edges: newEdges } = buildCharSection(nextSectionIndex(getNodes(), 'bg-s1', CHAR_Y_STEP))
    setNodes(nds => [...nds, ...newNodes])
    setEdges(eds => [...eds, ...newEdges])
  }, [getNodes, setNodes, setEdges])

  const deleteCharSection = useCallback((uid) => {
    if (!uid) return
    removeSection(uid)
  }, [removeSection])

  // 섹션 배경 노드의 버튼이 부르는 전역 참조
  useEffect(() => { addCharSectionRef.current = addCharSection }, [addCharSection])
  useEffect(() => { deleteCharSectionRef.current = deleteCharSection }, [deleteCharSection])

  // ── 씬 추가/삭제 ──
  const deleteScene = useCallback((uid) => {
    if (!uid) return  // 씬 1 보호
    removeSection(uid)
  }, [removeSection])

  const addScene = useCallback(() => {
    const idx = nextSectionIndex(getNodes(), 'bg-s2', SCENE_Y_STEP)
    const { nodes: newNodes, edges: newEdges } = buildScene(idx, projectDefaults.image, projectDefaults.video)
    setNodes(nds => [...nds, ...newNodes])
    setEdges(eds => [...eds, ...newEdges])
  }, [getNodes, setNodes, setEdges, projectDefaults])

  // ── 기본값 전체 적용 / 프로젝트 초기화 ──
  const applyDefaultsToAll = useCallback((defaults) => {
    const d = defaults ?? projectDefaults
    setNodes(nds => applyDefaultsToNodes(nds, d))
  }, [setNodes, projectDefaults])

  const handleResetProject = useCallback(() => {
    setNodes(nds => resetGeneratedResults(nds))
  }, [setNodes])

  return {
    onSectionDragStart, onSectionDrag, onSectionDragStop,
    addScene, deleteScene, applyDefaultsToAll, handleResetProject,
  }
}
