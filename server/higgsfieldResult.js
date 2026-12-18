// Higgsfield MCP 응답을 읽는 순수 함수 모음 (네트워크·로그인 상태와 무관해 테스트로 확인한다)

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export function isHiggsfieldAuthError(msg) {
  const m = msg.toLowerCase()
  return m.includes('invalid or expired token')
    || m.includes('session has expired')
    || m.includes('no longer valid')
    || m.includes('re-authorize')
    || m.includes('unauthorized')
}

export function isHiggsfieldCreditError(msg) {
  const m = msg.toLowerCase()
  return m.includes('out of credit')
    || m.includes('insufficient credit')
    || m.includes('not enough credit')
    || m.includes('credit balance')
    || m.includes('credit required')
    || m.includes('low credit')
    || m.includes('no credit')
    || m.includes('payment required')
}

// text 항목의 JSON 에서 keys 순서대로 첫 값을 찾고, JSON 이 아니면 UUID 를 찾는다
// (UUID 폴백은 JSON 파싱 실패 시에만 사용 — 다른 필드 오매칭 방지)
function firstId(result, keys) {
  for (const c of (result.content ?? [])) {
    if (c.type !== 'text') continue
    let parsed = false
    try {
      const obj = JSON.parse(c.text)
      parsed = true
      for (const k of keys) if (obj[k]) return obj[k]
    } catch { /* JSON 아님 */ }
    if (!parsed) {
      const m = c.text.match(UUID)
      if (m) return m[0]
    }
  }
  return null
}

export const extractJobId = result => firstId(result, ['job_id', 'id'])
export const extractMediaId = result => firstId(result, ['id', 'media_id'])

export function extractResultUrl(result) {
  const contents = result.content ?? []
  console.log('[extractResultUrl] types:', contents.map(c => c.type))

  for (const c of contents) {
    if ((c.type === 'image' || c.type === 'video') && c.url) return c.url
    if (c.type === 'resource' && c.uri) return c.uri
    if (c.type === 'resource' && c.resource?.uri) return c.resource.uri

    if (c.type === 'text') {
      console.log('[extractResultUrl] text:', c.text?.slice(0, 500))
      // JSON 파싱: 가능한 모든 필드명 시도
      try {
        const obj = JSON.parse(c.text)
        const url =
          obj.output_url || obj.url || obj.media_url ||
          obj.video_url || obj.image_url || obj.result_url ||
          obj.asset_url || obj.file_url || obj.link || obj.output ||
          obj.result?.url || obj.result?.output_url || obj.result?.media_url ||
          obj.data?.url || obj.data?.output_url ||
          obj.outputs?.[0]?.url || obj.assets?.[0]?.url
        if (typeof url === 'string' && url.startsWith('http')) return url
      } catch { /* JSON 아님 */ }
      // 정규식 폴백 1: 미디어 확장자 URL
      const m1 = c.text?.match(/https?:\/\/[^\s"'<>]+\.(mp4|webm|mov|jpg|jpeg|png|gif|webp)(?:[?#][^\s"'<>]*)?/i)
      if (m1) return m1[0]
      // 정규식 폴백 2: 알려진 CDN 도메인 URL (확장자 없어도)
      const m2 = c.text?.match(/https:\/\/(?:cdn\.|storage\.|s3\.|media\.|assets\.|files\.)[^\s"'<>]{15,}/i)
      if (m2) return m2[0]
    }
  }
  return null
}

export const SEEDANCE_MAX_REFERENCES = 9
export const KLING_MAX_ELEMENTS = 3
export const HAPPY_WAN_MAX_REFERENCES = 50
export const KLING45_MAX_REFERENCES = 10

// Kling 4.5 레퍼런스 방식: 화면의 @image1 표기를 Higgsfield 가 요구하는 <<<image_1>>> 로 바꾼다
// (@image12 처럼 숫자가 이어지는 경우도 통째로, @imageX 같은 엘리먼트 이름은 건드리지 않음)
export function toKling45ImageRefs(prompt) {
  return prompt.replace(/@image(\d+)(?![\w-])/gi, '<<<image_$1>>>')
}

// 모델별 참조 개수 제한을 넘으면 사용자에게 보여줄 문구를, 괜찮으면 null 을 돌려준다 (크레딧 차감 전에 막는다)
export function referenceLimitError(videoModel, mediaCount, elementCount) {
  // Kling 3.0 은 엘리먼트를 최대 3개까지만 받는다 (넘으면 Higgsfield 가 422 로 거절)
  if (videoModel === 'kling3_0' && elementCount > KLING_MAX_ELEMENTS) {
    return `Kling 3.0은 엘리먼트(@이름)를 최대 ${KLING_MAX_ELEMENTS}개까지 넣을 수 있습니다. 지금 ${elementCount}개입니다. ${elementCount - KLING_MAX_ELEMENTS}개를 빼거나 Seedance로 바꿔서 다시 생성해주세요.`
  }
  // Seedance 는 참조(레퍼런스 이미지 + 엘리먼트)를 최대 9개까지만 받는다
  if (videoModel === 'seedance_2_0') {
    const total = mediaCount + elementCount
    if (total > SEEDANCE_MAX_REFERENCES) {
      return `Seedance는 참조를 최대 ${SEEDANCE_MAX_REFERENCES}개까지 첨부할 수 있습니다. 지금 ${total}개입니다 (레퍼런스 이미지 ${mediaCount}개 + 엘리먼트 ${elementCount}개). ${total - SEEDANCE_MAX_REFERENCES}개를 줄인 뒤 다시 생성해주세요.`
    }
  }
  // Kling 4.5 는 레퍼런스 이미지를 최대 10개까지 받는다
  if (videoModel === 'kling_4_5_preview' && mediaCount > KLING45_MAX_REFERENCES) {
    return `Kling 4.5는 레퍼런스 이미지를 최대 ${KLING45_MAX_REFERENCES}개까지 넣을 수 있습니다. 지금 ${mediaCount}개입니다. ${mediaCount - KLING45_MAX_REFERENCES}개를 끈 뒤 다시 생성해주세요.`
  }
  // Happy Wan 은 레퍼런스 이미지를 최대 50개까지 받는다
  if (videoModel === 'happy_wan') {
    const total = mediaCount + elementCount
    if (total > HAPPY_WAN_MAX_REFERENCES) {
      return `Happy Wan은 참조를 최대 ${HAPPY_WAN_MAX_REFERENCES}개까지 첨부할 수 있습니다. 지금 ${total}개입니다 (레퍼런스 이미지 ${mediaCount}개 + 엘리먼트 ${elementCount}개). ${total - HAPPY_WAN_MAX_REFERENCES}개를 줄인 뒤 다시 생성해주세요.`
    }
  }
  return null
}
