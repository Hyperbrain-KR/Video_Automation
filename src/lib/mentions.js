// @멘션 규칙 — 서버(server/higgsfieldElements.js)와 같아야 한다.
// 대부분은 @이름(공백 없음)이지만, Kling 시작·끝 프레임은 Higgsfield 에서 띄어쓰기 포함
// "@Start Frame" / "@End Frame" 이어야 인식된다 (2026-12-14 사용자 확인 — 예전 @start_frame 은 인식 안 됐음).
export const START_FRAME_MENTION = '@Start Frame'

// 새 RegExp 를 돌려준다 (g 플래그 정규식은 lastIndex 상태가 있어 공유하지 않음)
export const mentionRegex = () => /@(?:start frame|end frame|[\w-]+)/gi

// Claude 에 '그대로 쓸 멘션'으로 넘길 목록 — 엘리먼트 이름에 @ 가 들어간 경우(@10@4_pixel_mm)도 한 덩어리로
export function mentionTokens(text) {
  const found = (text || '').match(/@(?:start[ _]frame|end[ _]frame|[\w@-]+)/gi) ?? []
  return [...new Set(found.map(normalizeFrameMentions))]
}

// 예전 밑줄 형식(@start_frame)은 Higgsfield 가 인식하지 못했다 → 바른 표기로 (서버도 보내기 전에 같은 변환)
export function normalizeFrameMentions(text) {
  return text
    .replace(/@start[ _]frame\b/gi, '@Start Frame')
    .replace(/@end[ _]frame\b/gi, '@End Frame')
}
