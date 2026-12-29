import { promptTypeFor, frameModeData } from './videoModels'

// ── Edge style helpers ─────────────────────────────────────────────
// Claude 노드(프롬프트) → 생성 노드 연결선
export const promptEdge = {
  style: { stroke: '#29D9D9', strokeWidth: 1.5 },
}

export const dataEdge = {
  style: { stroke: 'rgba(244,244,244,0.22)', strokeDasharray: '5,4', strokeWidth: 1.2 },
  labelStyle: { fill: 'rgba(244,244,244,0.5)', fontSize: 10 },
  labelBgStyle: { fill: 'rgba(5,10,25,0.85)' },
  labelBgPadding: [3, 5],
  labelBgBorderRadius: 4,
  className: 'data-edge',
}

// ── Node templates for context menu ───────────────────────────────
export const nodeTemplates = {
  textInput: { type: 'textInput', data: { label: '텍스트 입력', placeholder: '내용을 입력하세요...' } },
  claudeNode: { type: 'claudeNode', data: { label: 'Claude', description: '입력 → 프롬프트 생성' } },
  higgsfieldImage: { type: 'higgsfieldNode', data: { label: '이미지 생성', type: 'image' } },
  higgsfieldVideo: { type: 'higgsfieldNode', data: { label: '비디오 생성', type: 'video' } },
  styleAnchorInput: { type: 'styleAnchorInput', data: {} },
  referenceImage: { type: 'referenceImage', data: {} },
}

// ── 레이아웃 상수 ─────────────────────────────────────────────────
// 각 단계(Step)는 가로로 한 줄 배치:
//   [연출입력] → [Claude(프롬프트 생성·검토)] → [Higgsfield]
// 2026-12-29: 리뷰 노드를 Claude 노드에 합치면서 섹션 폭과 Step 간격을 줄임
export const SECTION_W     = 1060  // 섹션 배경 폭
export const OLD_SECTION_W = 1420  // 예전 섹션 폭 — 이 폭인 섹션은 열 때 새 배치로 정렬한다
const STEP_GAP = 120               // Step 사이 빈 공간

// 열 x 시작 좌표 (Step별 고정 열)
export const S01_X = 350                            // Step01 · 캐릭터 열
export const S02_X = S01_X + SECTION_W + STEP_GAP   // Step02 · 이미지 열
export const S03_X = S02_X + SECTION_W + STEP_GAP   // Step03 · 비디오 열

// 모든 단계 노드 y는 동일 (씬1에서 세 열이 한 줄로 보임)
const NODE_Y = 20
export const BG_Y  = -30  // 섹션 배경 y

// 열 내 가로 x 오프셋
export const X_DIR    = 20   // 연출 입력 (폭 240~260)
export const X_CLAUDE = 330  // Claude 노드 (폭 380)
export const X_HF     = 760  // Higgsfield 노드 (폭 260)

// ── 초기 노드 ─────────────────────────────────────────────────────
export const nodes0 = [
  // ── 섹션 배경 패널 ───────────────────────────────────────
  // bg-s1 (캐릭터 열) · bg-s2 (이미지 열) · bg-s3 (비디오 열) 모두 같은 y → 씬1 한 줄 배치
  {
    id: 'bg-s1', type: 'sectionBackground', position: { x: S01_X, y: BG_Y },
    data: { width: SECTION_W, height: 700, step: 'Step 01', label: '캐릭터 생성',
      bg: 'rgba(31,65,176,0.09)', border: 'rgba(31,65,176,0.42)', accent: 'rgba(100,140,255,0.9)', headerIncluded: true },
    selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0,
  },
  {
    id: 'bg-s2', type: 'sectionBackground', position: { x: S02_X, y: BG_Y },
    data: { width: SECTION_W, height: 700, step: 'Step 02 · 씬 1', label: '이미지 생성',
      bg: 'rgba(41,217,217,0.05)', border: 'rgba(41,217,217,0.32)', accent: '#29D9D9', headerIncluded: true },
    selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0,
  },
  {
    id: 'bg-s3', type: 'sectionBackground', position: { x: S03_X, y: BG_Y },
    data: { width: SECTION_W, height: 700, step: 'Step 03 · 씬 1', label: '비디오 생성',
      bg: 'rgba(100,40,200,0.08)', border: 'rgba(130,60,230,0.38)', accent: 'rgba(170,110,255,1)', headerIncluded: true },
    selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0,
  },
  { id: 'styleAnchor', type: 'styleAnchorInput', position: { x: 40, y: -80 }, data: {} },

  // ── Step 01: 캐릭터 생성 (S01_X 열, 가로 한 줄) ────────────────────
  {
    id: 'charDirection', type: 'textInput', position: { x: S01_X + X_DIR, y: NODE_Y },
    data: { label: '캐릭터 연출 입력', placeholder: '원하는 캐릭터를 설명해주세요.\n예) 20대 여성, 짧은 검은 머리...' },
  },
  {
    id: 'claudeChar', type: 'claudeNode', position: { x: S01_X + X_CLAUDE, y: NODE_Y },
    data: { label: '캐릭터 프롬프트 생성', description: '이미지 앵커 + 캐릭터 연출 → 캐릭터 생성 프롬프트', promptType: 'claudeChar' },
  },
  {
    id: 'higgsfieldChar', type: 'higgsfieldNode', position: { x: S01_X + X_HF, y: NODE_Y },
    data: { label: '캐릭터 생성', type: 'image', model: 'gpt_image_2', quality: 'high', aspectRatio: '9:16' },
  },

  // ── Step 02: 이미지 생성 (S02_X 열, 가로 한 줄) ────────────────────
  {
    id: 'imageDirection', type: 'textInput', position: { x: S02_X + X_DIR, y: NODE_Y },
    data: { label: '이미지 연출 입력', placeholder: '원하는 장면을 설명해주세요.\n예) 캐릭터가 카페 창가에 앉아 커피를 마시는 장면...' },
  },
  {
    id: 'claudeImage', type: 'claudeNode', position: { x: S02_X + X_CLAUDE, y: NODE_Y },
    data: { label: '이미지 프롬프트 생성', description: '캐릭터 참조 + 이미지 연출 → 첫 프레임 이미지 프롬프트', promptType: 'claudeImage' },
  },
  {
    id: 'higgsfieldImage', type: 'higgsfieldNode', position: { x: S02_X + X_HF, y: NODE_Y },
    data: { label: '이미지 생성', type: 'image', hasRef: true, model: 'nano_banana_pro' },
  },

  // ── Step 03: 비디오 생성 (S03_X 열, 가로 한 줄) ────────────────────
  {
    id: 'vidDirection', type: 'videoDirectionInput', position: { x: S03_X + X_DIR, y: NODE_Y },
    data: { label: '비디오 연출 입력', placeholder: '원하는 영상 연출을 설명해주세요.\n예) 카메라가 천천히 줌인하며...' },
  },
  {
    id: 'claudeVideo', type: 'claudeNode', position: { x: S03_X + X_CLAUDE, y: NODE_Y },
    data: { label: '비디오 프롬프트 생성', description: '비디오 앵커 + 연출 입력 → 비디오 생성 프롬프트', promptType: 'claudeVideo' },
  },
  {
    id: 'higgsfieldVideo', type: 'higgsfieldNode', position: { x: S03_X + X_HF, y: NODE_Y },
    data: { label: '비디오 생성', type: 'video' },
  },
]

// ── 초기 엣지 ─────────────────────────────────────────────────────
export const edges0 = [
  { id: 'e-sa-cc', source: 'styleAnchor', sourceHandle: 'image', target: 'claudeChar', targetHandle: 'anchor', label: '이미지 앵커', ...dataEdge },
  { id: 'e-sa-ci', source: 'styleAnchor', sourceHandle: 'image', target: 'claudeImage', targetHandle: 'anchor', label: '이미지 앵커', ...dataEdge },
  { id: 'e-sa-cv', source: 'styleAnchor', sourceHandle: 'video', target: 'claudeVideo', targetHandle: 'anchor', label: '비디오 앵커', ...dataEdge },
  { id: 'e-cd-cc', source: 'charDirection', target: 'claudeChar', targetHandle: 'command' },
  { id: 'e-vd-cv', source: 'vidDirection', target: 'claudeVideo', targetHandle: 'command' },
  { id: 'e-cc-hc', source: 'claudeChar', target: 'higgsfieldChar', targetHandle: 'prompt', ...promptEdge },
  { id: 'e-hc-hi', source: 'higgsfieldChar', target: 'higgsfieldImage', targetHandle: 'ref', label: '캐릭터 참조', ...dataEdge },
  { id: 'e-id-ci', source: 'imageDirection', target: 'claudeImage', targetHandle: 'command' },
  { id: 'e-ci-hi', source: 'claudeImage', target: 'higgsfieldImage', targetHandle: 'prompt', ...promptEdge },
  { id: 'e-hi-hv', source: 'higgsfieldImage', target: 'higgsfieldVideo', targetHandle: 'image', label: '첫 프레임', ...dataEdge },
  { id: 'e-cv-hv', source: 'claudeVideo', target: 'higgsfieldVideo', targetHandle: 'prompt', ...promptEdge },
]

// ── 캐릭터 섹션 복제 팩토리 (캐릭터는 아래로 쌓임) ──────────────────
export const CHAR_Y_STEP = 1000

export function buildCharSection(charIdx) {
  const uid = `ch${Date.now()}`
  const y_off = (charIdx - 1) * CHAR_Y_STEP  // 캐릭터 추가 시 아래로 이동
  const u = uid

  const nodes = [
    { id: `bg-s1-${u}`, type: 'sectionBackground', position: { x: S01_X, y: BG_Y + y_off },
      data: { width: SECTION_W, height: 700, step: `Step 01 · 캐릭터 ${charIdx}`, label: '캐릭터 생성',
        bg: 'rgba(31,65,176,0.09)', border: 'rgba(31,65,176,0.42)', accent: 'rgba(100,140,255,0.9)', headerIncluded: true },
      selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0 },
    { id: `charDirection-${u}`, type: 'textInput', position: { x: S01_X + X_DIR, y: NODE_Y + y_off },
      data: { label: `캐릭터 연출 · ${charIdx}`, placeholder: '원하는 캐릭터를 설명해주세요.\n예) 20대 여성, 짧은 검은 머리...' } },
    { id: `claudeChar-${u}`, type: 'claudeNode', position: { x: S01_X + X_CLAUDE, y: NODE_Y + y_off },
      data: { label: '캐릭터 프롬프트 생성', description: '이미지 앵커 + 캐릭터 연출 → 캐릭터 생성 프롬프트', promptType: 'claudeChar' } },
    { id: `higgsfieldChar-${u}`, type: 'higgsfieldNode', position: { x: S01_X + X_HF, y: NODE_Y + y_off },
      data: { label: '캐릭터 생성', type: 'image', model: 'gpt_image_2', quality: 'high', aspectRatio: '9:16' } },
  ]

  const edges = [
    { id: `e-sa-cc-${u}`, source: 'styleAnchor', sourceHandle: 'image', target: `claudeChar-${u}`, targetHandle: 'anchor', label: '이미지 앵커', ...dataEdge },
    { id: `e-cd-cc-${u}`, source: `charDirection-${u}`, target: `claudeChar-${u}`, targetHandle: 'command' },
    { id: `e-cc-hc-${u}`, source: `claudeChar-${u}`, target: `higgsfieldChar-${u}`, targetHandle: 'prompt', ...promptEdge },
  ]

  return { nodes, edges, uid }
}

// ── 씬 복제 팩토리 ────────────────────────────────────────────────
export const SCENE_Y_STEP = 1000   // 씬은 아래로 쌓임

export function buildScene(sceneIdx, imgDef = {}, vidDef = {}) {
  const uid = `sc${Date.now()}`
  const y_off = (sceneIdx - 1) * SCENE_Y_STEP  // 씬 번호에 따라 아래로 이동
  const u = uid

  const nodes = [
    // 이미지 열(S02_X), 비디오 열(S03_X) — 같은 y에 나란히
    { id: `bg-s2-${u}`, type: 'sectionBackground', position: { x: S02_X, y: BG_Y + y_off },
      data: { width: SECTION_W, height: 700, step: `Step 02 · 씬 ${sceneIdx}`, label: '이미지 생성',
        bg: 'rgba(41,217,217,0.05)', border: 'rgba(41,217,217,0.32)', accent: '#29D9D9', headerIncluded: true },
      selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0 },
    { id: `bg-s3-${u}`, type: 'sectionBackground', position: { x: S03_X, y: BG_Y + y_off },
      data: { width: SECTION_W, height: 700, step: `Step 03 · 씬 ${sceneIdx}`, label: '비디오 생성',
        bg: 'rgba(100,40,200,0.08)', border: 'rgba(130,60,230,0.38)', accent: 'rgba(170,110,255,1)', headerIncluded: true },
      selectable: false, draggable: true, dragHandle: '.section-drag-handle', focusable: false, zIndex: 0 },
    { id: `imageDirection-${u}`, type: 'textInput', position: { x: S02_X + X_DIR, y: NODE_Y + y_off },
      data: { label: `이미지 연출 · 씬 ${sceneIdx}`, placeholder: '원하는 장면을 설명해주세요...' } },
    { id: `claudeImage-${u}`, type: 'claudeNode', position: { x: S02_X + X_CLAUDE, y: NODE_Y + y_off },
      data: { label: '이미지 프롬프트 생성', description: '캐릭터 참조 + 이미지 연출 → 첫 프레임 이미지 프롬프트', promptType: 'claudeImage' } },
    { id: `higgsfieldImage-${u}`, type: 'higgsfieldNode', position: { x: S02_X + X_HF, y: NODE_Y + y_off },
      data: { label: '이미지 생성', type: 'image', hasRef: true,
        model: imgDef.model ?? 'nano_banana_pro',
        quality: imgDef.quality ?? '1k',
        aspectRatio: imgDef.aspectRatio ?? 'auto',
      } },
    { id: `vidDirection-${u}`, type: 'videoDirectionInput', position: { x: S03_X + X_DIR, y: NODE_Y + y_off },
      data: { label: `비디오 연출 · 씬 ${sceneIdx}`, placeholder: '원하는 영상 연출을 설명해주세요...' } },
    { id: `claudeVideo-${u}`, type: 'claudeNode', position: { x: S03_X + X_CLAUDE, y: NODE_Y + y_off },
      data: { label: '비디오 프롬프트 생성', description: '비디오 앵커 + 연출 입력 → 비디오 생성 프롬프트',
        promptType: promptTypeFor(vidDef.videoModel) } },
    { id: `higgsfieldVideo-${u}`, type: 'higgsfieldNode', position: { x: S03_X + X_HF, y: NODE_Y + y_off },
      data: { label: '비디오 생성', type: 'video',
        videoModel: vidDef.videoModel ?? 'kling3_0',
        videoMode: vidDef.videoMode ?? 'pro',
        videoAspect: vidDef.videoAspect ?? '9:16',
        sound: vidDef.sound ?? 'off',
        duration: vidDef.duration ?? 5,
        ...frameModeData(vidDef.videoModel, vidDef),
        ...(vidDef.resolution ? { resolution: vidDef.resolution } : {}),
      } },
  ]

  const edges = [
    { id: `e-sa-ci-${u}`, source: 'styleAnchor', sourceHandle: 'image', target: `claudeImage-${u}`, targetHandle: 'anchor', label: '이미지 앵커', ...dataEdge },
    { id: `e-sa-cv-${u}`, source: 'styleAnchor', sourceHandle: 'video', target: `claudeVideo-${u}`, targetHandle: 'anchor', label: '비디오 앵커', ...dataEdge },
    { id: `e-id-ci-${u}`, source: `imageDirection-${u}`, target: `claudeImage-${u}`, targetHandle: 'command' },
    { id: `e-ci-hi-${u}`, source: `claudeImage-${u}`, target: `higgsfieldImage-${u}`, targetHandle: 'prompt', ...promptEdge },
    { id: `e-hi-hv-${u}`, source: `higgsfieldImage-${u}`, target: `higgsfieldVideo-${u}`, targetHandle: 'image', label: '첫 프레임', ...dataEdge },
    { id: `e-vd-cv-${u}`, source: `vidDirection-${u}`, target: `claudeVideo-${u}`, targetHandle: 'command' },
    { id: `e-cv-hv-${u}`, source: `claudeVideo-${u}`, target: `higgsfieldVideo-${u}`, targetHandle: 'prompt', ...promptEdge },
  ]

  return { nodes, edges }
}

// ── 저장된 노드 로드 시 진행 중 상태 초기화 ──────────────────────
export function resetInProgressNodes(nodes) {
  return nodes.map(n => {
    const s = n.data?.status
    // jobId가 있는 generating/slow 노드는 폴링 재개 대상이므로 유지
    if ((s === 'generating' || s === 'slow') && n.data?.jobId) return n
    if (s === 'loading' || s === 'generating' || s === 'slow') {
      return { ...n, data: { ...n.data, status: 'idle', error: undefined } }
    }
    return n
  })
}
