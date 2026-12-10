// 이미지·비디오 생성 노드 공통 상태: 연결된 입력, 상태 표시, 결과 이력, 경과 시간, 다운로드 파일명
import { useState, useEffect } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { ownHistory, ownResultUrl } from '../../lib/nodeResult'
import { statusConfigs } from './styles'

export function useGenNode(id, data, { isVideo }) {
  const { updateNodeData, getEdges, setNodes, getNodes } = useReactFlow()
  const isChar = id.startsWith('higgsfieldChar')

  // 연결된 핸들 실시간 감지 (edges 변경 시 자동 갱신)
  const connectedHandleStr = useStore(s =>
    s.edges.filter(e => e.target === id && e.targetHandle).map(e => e.targetHandle).join(',')
  )
  const connected = new Set(connectedHandleStr.split(',').filter(Boolean))

  // 뱃지 클릭 → 해당 핸들에 연결된 모든 소스 노드 flash
  const flashSource = (handle) => {
    const srcIds = new Set(
      getEdges().filter(e => e.target === id && e.targetHandle === handle).map(e => e.source)
    )
    if (srcIds.size === 0) return
    setNodes(nds => nds.map(n =>
      srcIds.has(n.id) ? { ...n, className: ((n.className ?? '').replace(' node-flash', '')) + ' node-flash' } : n
    ))
    setTimeout(() => {
      setNodes(nds => nds.map(n =>
        srcIds.has(n.id) ? { ...n, className: (n.className ?? '').replace(' node-flash', '') } : n
      ))
    }, 900)
  }

  // bg 섹션 Y 정렬 기반으로 다운로드 파일명용 번호 계산
  const downloadIndex = useStore(s => {
    const bgPrefix = isChar ? 'bg-s1' : 'bg-s2'
    const bgNodes = s.nodes
      .filter(n => n.id === bgPrefix || n.id.startsWith(`${bgPrefix}-`))
      .sort((a, b) => a.position.y - b.position.y)
    const nodePrefix = isChar ? 'higgsfieldChar' : isVideo ? 'higgsfieldVideo' : 'higgsfieldImage'
    const thisSuffix = id === nodePrefix ? null : id.replace(`${nodePrefix}-`, '')
    const idx = bgNodes.findIndex(n => {
      const bgSuffix = n.id === bgPrefix ? null : n.id.replace(`${bgPrefix}-`, '')
      return bgSuffix === thisSuffix
    })
    return idx >= 0 ? idx + 1 : 1
  })
  const downloadFilename = isVideo
    ? `${String(downloadIndex).padStart(2, '0')}.mp4`
    : isChar
      ? `character${String(downloadIndex).padStart(2, '0')}.png`
      : `${String(downloadIndex).padStart(2, '0')}.png`

  const status = data.status ?? 'idle'
  const cfg = statusConfigs[status] ?? statusConfigs.idle
  const isLoading = status === 'loading' || status === 'generating' || status === 'slow'
  const isDone = status === 'done'

  const resultHistory = ownHistory(data)
  const resultUrl = ownResultUrl(data)
  const resultIndex = Math.max(0, resultHistory.lastIndexOf(resultUrl))

  const navigateHistory = (newIndex) => {
    const newUrl = resultHistory[newIndex]
    if (!newUrl) return
    updateNodeData(id, { resultIndex: newIndex, resultUrl: newUrl })
    // 다른 생성 노드는 결과 전달 대상이 아님 — 생성 완료 시의 전달 규칙과 동일
    const isGenerator = new Set(getNodes().filter(n => n.type === 'higgsfieldNode').map(n => n.id))
    getEdges()
      .filter(e => e.source === id && e.target !== id && !isGenerator.has(e.target))
      .forEach(e => updateNodeData(e.target, { resultUrl: newUrl }))
  }

  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (status !== 'generating' && status !== 'slow') return
    const startedAt = data.generatingStartedAt ?? Date.now()
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000))
    }, 1000)
    return () => clearInterval(t)
  }, [status, data.generatingStartedAt])

  return {
    updateNodeData, isChar,
    connected, flashSource,
    downloadFilename,
    status, cfg, isLoading, isDone,
    resultHistory, resultUrl, resultIndex, navigateHistory,
    elapsed,
  }
}
