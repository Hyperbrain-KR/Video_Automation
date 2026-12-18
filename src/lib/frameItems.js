// 연출 입력의 @ 목록에 보여줄 프레임 참조(@image1, @StartFrame …)를 만든다 (tests/frameItems.test.js)
import { START_FRAME_MENTION } from './mentions'
import { hasFrameMode } from './videoModels'
// 생성 노드가 실제로 첨부하는 순서와 같아야 @imageN 이 맞는 이미지를 가리킨다.

const charThumb = (char, charThumbs) => charThumbs[char.id] ?? char.resultUrl ?? null

// 이미지 생성 노드: 선택한 캐릭터(캐릭터 참조를 끄지 않았을 때) → 선택한 제품 순서
export function imageFrameItems({ charIds = [], assetIds = [], noCharRef = false }, characters, assets, charThumbs = {}, assetThumbs = {}) {
  const items = []
  let idx = 1
  if (!noCharRef) {
    for (const charId of charIds) {
      const char = characters.find(c => c.id === charId)
      if (!char) continue
      items.push({ name: `@image${idx}`, label: char.name, thumbUrl: charThumb(char, charThumbs) })
      idx++
    }
  }
  for (const assetId of assetIds) {
    const asset = assets.find(a => a.id === assetId)
    if (!asset) continue
    items.push({ name: `@image${idx}`, label: asset.name, thumbUrl: assetThumbs[assetId] ?? null })
    idx++
  }
  return items
}

// 비디오 생성 노드
// - Seedance: @image1 은 씬 이미지(시작 프레임, 자동), 그 뒤로 레퍼런스로 켠 캐릭터 → 제품 (목록 순서)
// - Happy Wan·Kling 4.5 레퍼런스 방식: 씬 이미지가 있으면 @image1, 그 뒤로 레퍼런스로 켠 캐릭터 → 제품
// - Happy Wan·Kling 4.5 첫 프레임 방식: 없음 (씬 이미지는 시작 프레임으로 자동 첨부)
// - Kling: 씬 이미지가 있으면 @StartFrame 하나 (띄어쓰기 없이 — 그래야 Higgsfield 가 인식)
export function videoFrameItems({ videoModel = 'kling3_0', seedanceMediaRoles = {}, wanFrameMode = 'frame', wanRefRoles = {}, step02Url = '' }, characters, assets, charThumbs = {}, assetThumbs = {}) {
  const isWanRef = hasFrameMode(videoModel) && wanFrameMode === 'ref'
  if (videoModel === 'seedance_2_0' || isWanRef) {
    const roles = isWanRef ? wanRefRoles : seedanceMediaRoles
    const items = []
    if (!isWanRef) items.push({ name: '@image1', label: '시작 프레임 (자동)', thumbUrl: step02Url || null })
    else if (step02Url) items.push({ name: '@image1', label: '씬 이미지 (자동)', thumbUrl: step02Url })
    let idx = items.length + 1
    for (const char of characters) {
      if (!roles[char.id]) continue
      items.push({ name: `@image${idx}`, label: char.name, thumbUrl: charThumb(char, charThumbs) })
      idx++
    }
    for (const asset of assets) {
      if (!roles[`asset-${asset.id}`]) continue
      items.push({ name: `@image${idx}`, label: asset.name, thumbUrl: assetThumbs[asset.id] ?? null })
      idx++
    }
    return items
  }
  if (hasFrameMode(videoModel) || !step02Url) return []
  return [{ name: START_FRAME_MENTION, label: '시작 프레임', thumbUrl: step02Url }]
}
