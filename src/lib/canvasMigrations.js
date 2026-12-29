// 저장된 프로젝트를 불러올 때 옛 형식을 지금 형식으로 바꾸는 순수 함수들 + 저장 전 정리
import { dataEdge, promptEdge, SECTION_W, OLD_SECTION_W, S01_X, S02_X, S03_X, X_DIR, X_CLAUDE, X_HF } from './initialCanvas'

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

// ── 2026-12-29: 리뷰 노드를 Claude 노드에 합침 ─────────────────────────────
// Claude 노드 → 리뷰 노드 → 생성 노드 였던 것을 Claude 노드 → 생성 노드 로 바꾼다.
// 리뷰 노드의 최종 프롬프트(직접 고친 것 포함)·안전 수정 기록은 Claude 노드로 옮긴다.
// 짝(앞에 Claude 노드)이 없는 리뷰 노드는 내용을 잃지 않게 텍스트 입력 노드로 바꾼다.
const isPlaceholder = t => !t || /^\(.*\)$/.test(t.trim())  // '(Claude가 생성한 … 프롬프트)' 같은 안내 문구

export function mergeReviewIntoClaude(nodes, edges) {
  if (!nodes.some(n => n.type === 'reviewGate')) return { nodes, edges }
  const byId = new Map(nodes.map(n => [n.id, n]))

  // 리뷰 노드 id → 앞의 Claude 노드 id
  const claudeOf = {}
  nodes.filter(n => n.type === 'reviewGate').forEach(r => {
    const up = edges.find(e => e.target === r.id && byId.get(e.source)?.type === 'claudeNode')
    if (up) claudeOf[r.id] = up.source
  })
  const reviewOf = Object.fromEntries(Object.entries(claudeOf).map(([r, c]) => [c, r]))
  const converted = new Set()  // 텍스트 입력으로 바뀐 리뷰 노드

  const outNodes = nodes.map(n => {
    if (n.type === 'reviewGate') {
      if (claudeOf[n.id]) return null
      converted.add(n.id)
      const p = n.data?.prompt
      return { ...n, type: 'textInput', data: { label: n.data?.label ?? '프롬프트', value: isPlaceholder(p) ? '' : p } }
    }
    if (n.type === 'claudeNode') {
      const r = byId.get(reviewOf[n.id])
      const { result, ...rest } = n.data ?? {}
      const reviewPrompt = r?.data?.prompt
      const prompt = !isPlaceholder(reviewPrompt) ? reviewPrompt : (rest.prompt || result || '')
      const generatedAt = Math.max(rest.generatedAt ?? 0, r?.data?.generatedAt ?? 0) || undefined
      return {
        ...n,
        data: {
          ...rest,
          prompt,
          ...(generatedAt ? { generatedAt } : {}),
          ...(r?.data?.safetyFix ? { safetyFix: r.data.safetyFix } : {}),
        },
      }
    }
    return n
  }).filter(Boolean)

  // 연결선: 합쳐진 리뷰 노드에서 나가던 선(→ 생성 노드)은 Claude 노드에서 나가게 바꾸고,
  // Claude ↔ 리뷰 사이 선(재생성 표시 포함)은 지운다. 텍스트 입력으로 바뀐 노드로 들어오던 선도 지운다.
  const outEdges = []
  const seen = new Set()
  edges.forEach(e => {
    if (converted.has(e.target)) return
    const fromReview = claudeOf[e.source]
    const toReview = claudeOf[e.target]
    if (toReview) return
    if (fromReview) {
      if (e.target === fromReview) return
      const id = `e-${fromReview}-${e.target}-${e.targetHandle ?? 'in'}`
      if (seen.has(id)) return
      seen.add(id)
      // '승인' 라벨·색은 버리고 새 프롬프트 연결선 모양으로
      outEdges.push({ id, source: fromReview, target: e.target, targetHandle: e.targetHandle, ...promptEdge })
      return
    }
    outEdges.push(e)
  })
  return { nodes: outNodes, edges: outEdges }
}

// ── 2026-12-29: 섹션 폭·Step 간격 축소 ─────────────────────────────────────
// 예전 폭(1420)인 섹션은 새 자리·폭으로 옮기고, 그 섹션의 연출 입력·Claude·생성 노드를 표준 가로 위치로 놓는다.
// 세로 위치(씬 순서)는 그대로. 섹션 안에 있던 다른 노드는 섹션이 움직인 만큼 같이 옮긴다.
const SECTION_LAYOUT = {
  'bg-s1': { x: S01_X, ids: ['charDirection', 'claudeChar', 'higgsfieldChar'] },
  'bg-s2': { x: S02_X, ids: ['imageDirection', 'claudeImage', 'higgsfieldImage'] },
  'bg-s3': { x: S03_X, ids: ['vidDirection', 'claudeVideo', 'higgsfieldVideo'] },
}
const COLUMN_X = [X_DIR, X_CLAUDE, X_HF]

export function relayoutOldSections(nodes) {
  const olds = nodes.filter(n => n.type === 'sectionBackground' && n.data?.width === OLD_SECTION_W)
  if (!olds.length) return nodes
  const moves = new Map()  // 노드 id → { x, width? }
  olds.forEach(bg => {
    const m = bg.id.match(/^(bg-s[123])(?:-(.+))?$/)
    if (!m) return
    const { x, ids } = SECTION_LAYOUT[m[1]]
    const uid = m[2]
    moves.set(bg.id, { x, width: SECTION_W })
    ids.forEach((prefix, i) => moves.set(uid ? `${prefix}-${uid}` : prefix, { x: x + COLUMN_X[i] }))
  })
  olds.forEach(bg => {
    const m = bg.id.match(/^(bg-s[123])(?:-(.+))?$/)
    if (!m) return
    const dx = SECTION_LAYOUT[m[1]].x - bg.position.x
    const { x: sx, y: sy } = bg.position
    const h = bg.data.height ?? 700
    nodes.forEach(n => {
      if (n.type === 'sectionBackground' || moves.has(n.id)) return
      const { x: nx, y: ny } = n.position
      if (nx >= sx && nx <= sx + OLD_SECTION_W && ny >= sy && ny <= sy + h) moves.set(n.id, { x: nx + dx })
    })
  })
  return nodes.map(n => {
    const mv = moves.get(n.id)
    if (!mv) return n
    return {
      ...n,
      position: { ...n.position, x: mv.x },
      ...(mv.width ? { data: { ...n.data, width: mv.width } } : {}),
    }
  })
}

// 저장된 캔버스를 불러올 때 거치는 변환 전체 (순서 중요: 노드 합치기 → 옛 형식 정리 → 배치)
export function normalizeCanvas(rawNodes, rawEdges) {
  const merged = mergeReviewIntoClaude(rawNodes, rawEdges)
  const nodes = relayoutOldSections(normalizeNodes(merged.nodes))
  const edges = normalizeEdges(merged.edges, nodes)
  return { nodes, edges }
}
