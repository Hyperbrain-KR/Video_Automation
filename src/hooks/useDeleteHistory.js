// 삭제 기록과 되돌리기(⌘Z)/다시 실행(⇧⌘Z), Delete·Backspace 삭제 확인 (App.jsx 에서 옮김)
//
// 되돌리기는 "지운 것을 다시 넣는" 동작만 한다.
// 캔버스 전체를 과거 스냅샷으로 교체하면 그 뒤에 만든 결과·입력이 통째로 사라지므로 절대 그렇게 하지 않는다.
import { useState, useCallback, useEffect, useRef } from 'react'

const isTyping = () => {
  const el = document.activeElement
  return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
}

export function useDeleteHistory({ activeId, getNodes, getEdges, setNodes, setEdges, onNodesChange, onEdgesChange }) {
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

  // ── ⌘Z / ⇧⌘Z ──
  useEffect(() => {
    const handleUndoRedo = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'z') return
      if (isTyping()) return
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

  // ── Delete / Backspace → 확인 창 ──
  const [confirmDelete, setConfirmDelete] = useState(false)
  const pendingDeleteRef = useRef(null)

  useEffect(() => {
    const handler = (e) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      if (isTyping()) return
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

  const confirmPendingDelete = useCallback(() => {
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

  const cancelPendingDelete = useCallback(() => {
    pendingDeleteRef.current = null
    setConfirmDelete(false)
  }, [])

  useEffect(() => {
    if (!confirmDelete) return
    const handler = (e) => {
      if (e.key === 'Escape') cancelPendingDelete()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [confirmDelete, cancelPendingDelete])

  return {
    recordRemoval, onNodesChangeWithHistory, onEdgesChangeWithHistory,
    confirmDelete, confirmPendingDelete, cancelPendingDelete,
  }
}
