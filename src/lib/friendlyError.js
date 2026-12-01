export function friendlyError(msg) {
  if (!msg) return '알 수 없는 오류가 발생했습니다. 다시 시도해주세요.'
  if (/^\s*unauthori[sz]ed\s*$/i.test(msg)) return '로그인이 만료됐습니다. 페이지를 새로고침한 뒤 다시 시도해주세요.'
  if (/^\s*forbidden\s*$/i.test(msg)) return '이 계정은 사용 권한이 없습니다. 관리자에게 문의해주세요.'
  if (/out of credit|insufficient.?credit|not enough credit|credit.?balance|low.?credit|no.?credit|크레딧 부족|credit required/i.test(msg)) return 'Higgsfield 크레딧이 부족합니다. Higgsfield 계정에서 크레딧을 충전해주세요.'
  if (/HTTP 520/.test(msg)) return 'Higgsfield 서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해주세요.'
  if (/HTTP 5\d\d/.test(msg)) return 'Higgsfield 서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'
  // Higgsfield 가 요청 내용을 거절한 경우(4xx) — 과부하가 아니므로 실제 이유를 보여준다
  const limit = msg.match(/(\w+?)_element_ids: List should have at most (\d+) items?.*?not (\d+)/i)
  if (limit) return `이 모델은 엘리먼트(@이름)를 최대 ${limit[2]}개까지 넣을 수 있습니다. 지금 ${limit[3]}개입니다. 줄이거나 다른 모델로 다시 생성해주세요.`
  const rejected = msg.match(/request failed \((4\d\d)\):\s*([^\n]+)/i)
  if (rejected) return `Higgsfield가 요청을 거절했습니다 (${rejected[1]}): ${rejected[2].trim()}`
  if (/status 5\d\d|Service Unavailable|Error starting generation/i.test(msg)) return 'Higgsfield 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.'
  if (/타임아웃|timeout/i.test(msg)) return '요청 시간이 초과됐습니다. 다시 시도해주세요.'
  if (/something went wrong/i.test(msg)) return 'Higgsfield에서 오류를 반환했습니다. 설정을 바꿔 다시 시도해주세요.'
  if (/jobId/.test(msg)) return '생성 요청에 실패했습니다. 잠시 후 다시 시도해주세요.'
  if (/결과 URL/.test(msg)) return '생성 시간이 초과됐습니다. 다시 시도해주세요.'
  if (/상태 조회 오류/.test(msg)) return '생성 상태 확인에 실패했습니다. 잠시 후 다시 시도해주세요.'
  if (/^terminated$/i.test(msg.trim())) return 'Higgsfield가 요청을 중단했습니다. 캐릭터 수를 줄이거나 다른 모델로 다시 시도해주세요.'
  if (/이미지 업로드 실패/.test(msg)) return '이미지 업로드에 실패했습니다. 다시 시도해주세요.'
  if (/레퍼런스 업로드 실패/.test(msg)) return '참조 이미지 업로드에 실패했습니다. 다시 시도해주세요.'
  if (/힉스필드 서버 오류/.test(msg)) return msg
  if (/서버 오류/.test(msg)) return '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return '네트워크 연결을 확인해주세요.'
  if (/Unexpected token.*DOCTYPE|not valid JSON/i.test(msg)) return '서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해주세요.'
  return msg
}
