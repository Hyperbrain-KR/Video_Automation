// @멘션 규칙 — 서버(server/higgsfieldElements.js)와 같아야 한다.
// Kling 시작·끝 프레임은 띄어쓰기 없는 "@StartFrame" / "@EndFrame" 으로 보낸다 (2026-12-14 사용자 확인).
// - "@Start Frame" 은 Higgsfield 에서 @Start 까지만 멘션으로 잡혀 안 됐고, 예전 @start_frame 도 인식 안 됐음
export const START_FRAME_MENTION = '@StartFrame'

// 새 RegExp 를 돌려준다 (g 플래그 정규식은 lastIndex 상태가 있어 공유하지 않음)
export const mentionRegex = () => /@(?:start frame|end frame|[\w-]+)/gi

// Claude 에 '그대로 쓸 멘션'으로 넘길 목록 — 엘리먼트 이름에 @ 가 들어간 경우(@10@4_pixel_mm)도 한 덩어리로
export function mentionTokens(text) {
  const found = (text || '').match(/@(?:start[ _]frame|end[ _]frame|[\w@-]+)/gi) ?? []
  return [...new Set(found.map(normalizeFrameMentions))]
}

// 예전 표기(@start_frame, @Start Frame)는 Higgsfield 가 인식하지 못했다 → @StartFrame 으로 (서버도 보내기 전에 같은 변환)
export function normalizeFrameMentions(text) {
  return text
    .replace(/@start[ _]?frame\b/gi, '@StartFrame')
    .replace(/@end[ _]?frame\b/gi, '@EndFrame')
}
