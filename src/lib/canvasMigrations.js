// 저장된 프로젝트를 불러올 때 옛 형식을 지금 형식으로 바꾸는 순수 함수들 + 저장 전 정리
import { dataEdge } from './initialCanvas'

export function normalizeSectionNodes(nds) {
  return nds.map(n => {
    if (n.type !== 'sectionBackground') return n
    // 마이그레이션: 헤더가 노드 내부에 포함되지 않은 기존 저장 데이터 처리
    if (!n.data?.headerIncluded) {
      return {
        ...n,
        draggable: true, dragHandle: '.section-drag-handle', zIndex: 0,
        position: { x: n.position.x, y: n.position.y - 30 },
        data: { ...n.data, height: (n.data.height ?? 470) + 30, headerIncluded: true, isDragging: false },
      }
    }
    return { ...n, draggable: true, dragHandle: '.section-drag-handle', zIndex: 0, data: { ...n.data, isDragging: false } }
  })
}

// 기존 저장 프로젝트의 비디오 연출 노드(textInput)를 videoDirectionInput으로 마이그레이션
// reviewImageResult / reviewVideoResult 제거 + 승인 상태 higgsfieldImage/Video로 이전
// normalizeSectionNodes와 체이닝해서 한 번에 처리
export function normalizeNodes(nds) {
  const afterSection = normalizeSectionNodes(nds)
  // approved 상태 수집 (reviewImageResult → higgsfieldImage, reviewVideoResult → higgsfieldVideo)
  const approvedMap = {}
  afterSection.forEach(n => {
    if (n.type === 'reviewGate' && n.data?.approved) {
      if (n.id === 'reviewImageResult' || n.id.startsWith('reviewImageResult-')) {
        const uid = n.id === 'reviewImageResult' ? null : n.id.replace('reviewImageResult-', '')
        approvedMap[uid ? `higgsfieldImage-${uid}` : 'higgsfieldImage'] = true
      } else if (n.id === 'reviewVideoResult' || n.id.startsWith('reviewVideoResult-')) {
        const uid = n.id === 'reviewVideoResult' ? null : n.id.replace('reviewVideoResult-', '')
        approvedMap[uid ? `higgsfieldVideo-${uid}` : 'higgsfieldVideo'] = true
      }
    }
  })
  const charResultUrls = new Set(
    afterSection
      .filter(n => n.id === 'higgsfieldChar' || n.id.startsWith('higgsfieldChar-'))
      .flatMap(n => [n.data?.resultUrl, ...(n.data?.resultHistory ?? [])])
      .filter(Boolean)
  )
  return afterSection
    .filter(n => n.type !== 'scriptImport' &&
                 n.id !== 'reviewImageResult' && n.id !== 'reviewVideoResult' &&
                 !n.id.startsWith('reviewImageResult-') && !n.id.startsWith('reviewVideoResult-') &&
                 n.id !== 'reviewCharResult' && !n.id.startsWith('reviewCharResult-'))
    .map(n => {
      if (n.type === 'textInput' && n.data?.label?.includes('비디오 연출'))
        return { ...n, type: 'videoDirectionInput' }
      if (approvedMap[n.id])
        return { ...n, data: { ...n.data, approved: true } }
      // 캐릭터 결과가 '캐릭터 참조' 연결을 타고 씬 이미지 노드의 결과로 덮어써진 경우를 되돌린다.
      // generatedAt 유무로 판단하면 그 필드가 생기기 전(2026-08-13 이전)의 정상 결과까지 지워지므로,
      // 결과 주소가 캐릭터 노드의 결과와 같을 때만 오염으로 본다.
      const isSceneImage = n.id === 'higgsfieldImage' || n.id.startsWith('higgsfieldImage-')
      if (isSceneImage && charResultUrls.has(n.data?.resultUrl)) {
        const history = (n.data?.resultHistory ?? []).filter(u => !charResultUrls.has(u))
        const restored = history[n.data?.resultIndex] ?? history[history.length - 1] ?? null
        return { ...n, data: { ...n.data, resultUrl: restored, ...(restored ? {} : { jobId: null }) } }
      }
      return n
    })
}

// 기존 저장 프로젝트의 reviewImageResult/reviewVideoResult 관련 엣지 제거 + 첫프레임 엣지 추가
export function normalizeEdges(edgs, normalizedNodes) {
  const filtered = edgs.filter(e =>
    !e.source?.includes('reviewImageResult') && !e.target?.includes('reviewImageResult') &&
    !e.source?.includes('reviewVideoResult') && !e.target?.includes('reviewVideoResult')
  )
  const toAdd = []
  normalizedNodes.forEach(n => {
    if (n.id !== 'higgsfieldImage' && !n.id.startsWith('higgsfieldImage-')) return
    const uid = n.id === 'higgsfieldImage' ? null : n.id.replace('higgsfieldImage-', '')
    const targetId = uid ? `higgsfieldVideo-${uid}` : 'higgsfieldVideo'
    const edgeId = uid ? `e-hi-hv-${uid}` : 'e-hi-hv'
    const exists = filtered.some(e => e.id === edgeId || (e.source === n.id && e.target === targetId && e.targetHandle === 'image'))
    if (!exists) toAdd.push({ id: edgeId, source: n.id, target: targetId, targetHandle: 'image', label: '첫 프레임', ...dataEdge })
  })
  // 구 캔버스에 e-hc-hi 없으면 추가 (higgsfieldChar → higgsfieldImage 참조 엣지)
  const hcHiExists = filtered.some(e => e.id === 'e-hc-hi' || (e.source === 'higgsfieldChar' && e.target === 'higgsfieldImage' && e.targetHandle === 'ref'))
  const hasChar = normalizedNodes.some(n => n.id === 'higgsfieldChar')
  const hasImg  = normalizedNodes.some(n => n.id === 'higgsfieldImage')
  if (!hcHiExists && hasChar && hasImg) {
    toAdd.push({ id: 'e-hc-hi', source: 'higgsfieldChar', target: 'higgsfieldImage', targetHandle: 'ref', label: '캐릭터 참조', ...dataEdge })
  }
  return [...filtered, ...toAdd]
}

// base64 imageDataUrl은 용량 한도 초과 방지를 위해 저장에서 제외
export function stripLargeData(nodes) {
  return nodes.map(n => {
    if (!n.data?.imageDataUrl) return n
    return { ...n, data: { ...n.data, imageDataUrl: null } }
  })
}
