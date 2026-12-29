// 씬·캐릭터 섹션 관련 순수 계산 (App.jsx 에서 옮김)
import { BG_Y } from './initialCanvas'
import { promptTypeFor, hasFrameMode, wanFrameMode, frameModeData } from './videoModels'

// 섹션 배경(bg-s1 = 캐릭터, bg-s2 = 씬)들 중 가장 아래 것 기준으로 다음 섹션 번호를 정한다.
// 삭제로 생긴 빈 자리는 건너뛴다(가장 아래 y 기준).
export function nextSectionIndex(nodes, bgId, yStep) {
  const bgNodes = nodes.filter(n => n.id === bgId || n.id.startsWith(`${bgId}-`))
  const maxBgY = bgNodes.length ? Math.max(...bgNodes.map(n => n.position.y)) : BG_Y - yStep
  return Math.ceil((maxBgY - BG_Y) / yStep) + 2
}

// 섹션 하나(uid 로 끝나는 노드·연결선)에 속하는지
export const inSection = uid => item => item.id.endsWith(`-${uid}`)

// 섹션 배경을 끌 때 같이 움직일 노드: 배경 영역 안에 있는 일반 노드
export function sectionCaptiveIds(nodes, sectionNode) {
  const { x: sx, y: sy } = sectionNode.position
  const w = sectionNode.data.width ?? 940
  const h = sectionNode.data.height ?? 500
  return nodes
    .filter(n => n.type !== 'sectionBackground')
    .filter(n => n.position.x >= sx && n.position.x <= sx + w && n.position.y >= sy && n.position.y <= sy + h)
    .map(n => n.id)
}

// "저장 + 전체 적용": 씬 이미지·비디오 노드에 기본값을 덮어쓰고, 비디오 프롬프트 종류를 모델에 맞춘다
export function applyDefaultsToNodes(nodes, d) {
  const videoModel = d.video?.videoModel
  const targetPromptType = promptTypeFor(videoModel)
  // 창에 보이는 방식 그대로 덮어쓴다 (예전에 저장한 기본값에는 방식이 없을 수 있다)
  const frameMode = hasFrameMode(videoModel) ? { wanFrameMode: wanFrameMode(frameModeData(videoModel, d.video)) } : {}
  return nodes.map(n => {
    if (n.type === 'claudeNode' && ['claudeVideo', 'claudeSeedance'].includes(n.data?.promptType))
      return { ...n, data: { ...n.data, promptType: targetPromptType } }
    if (n.type !== 'higgsfieldNode') return n
    if (n.data.type === 'image' && n.data.label !== '캐릭터 생성')
      return { ...n, data: { ...n.data, ...d.image } }
    if (n.data.type === 'video')
      return { ...n, data: { ...n.data, ...d.video, ...frameMode } }
    return n
  })
}

// 프로젝트 초기화: 생성 노드의 결과·상태만 지우고 입력값은 남긴다
const RESULT_KEYS = ['resultUrl', 'resultHistory', 'resultIndex', 'status', 'jobId', 'creditsUsed', 'approved',
                     'error', 'generatingStartedAt', 'generatedAt', 'sheetGenerating', 'sheetError']
export function resetGeneratedResults(nodes) {
  return nodes.map(n => {
    if (n.type !== 'higgsfieldNode') return n
    const clean = { ...n.data }
    RESULT_KEYS.forEach(k => delete clean[k])
    clean.status = 'idle'
    return { ...n, data: clean }
  })
}
