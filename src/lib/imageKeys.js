// 저장소(canvas-images/{userId}/{key}) 이미지 키 규칙 — 화면과 서버 청소(server/storageCleanup.js)가 같아야 한다.
//
// 파일은 한 번 올리면 바꾸지 않는다(새로 올릴 때마다 새 키). 그래서 여러 프로젝트·노드가 같은 파일을 가리켜도 안전하다.
// 화면에서는 파일을 지우지 않는다 — 어디에서도 안 쓰는 파일은 서버 청소가 지운다.

// 캐릭터: imageKey 가 있으면 그 파일(다른 캐릭터·노드와 공유), 없으면 예전 규칙 char-{id}
export const charImageKey = char => char?.imageKey ?? `char-${char?.id}`

// 참조 이미지 노드: imageKey 가 있으면 그 파일, 없으면 예전 규칙(노드 id)
export const refImageKey = node => node?.data?.imageKey ?? node?.id

// 연출 참고 이미지: directionKey 가 있으면 그 파일, 없으면 예전 규칙 direction-{projectId}-{nodeId}
export const directionImageKey = (node, projectId) =>
  node?.data?.directionKey ?? `direction-${projectId}-${node?.id}`

// 새로 올릴 파일 키 (덮어쓰지 않도록 매번 새 이름)
export const newRefImageKey = nodeId => `ref-${nodeId}-${Date.now()}`
export const newDirectionKey = (projectId, nodeId) => `direction-${projectId}-${nodeId}-${Date.now()}`

// 노드 복제: 새 id 를 받아도 원본과 같은 이미지 파일을 보도록 키를 적어 둔다.
// (예전 규칙은 노드 id 가 곧 파일 이름이라, 그대로 복사하면 새 id 로 파일을 찾다가 빈칸이 됐다)
export function duplicateNodeData(node, projectId) {
  const data = { ...node.data }
  if (data.hasLocalImage && !data.imageKey) data.imageKey = refImageKey(node)
  if (data.hasDirectionImage && !data.directionKey) data.directionKey = directionImageKey(node, projectId)
  return data
}
