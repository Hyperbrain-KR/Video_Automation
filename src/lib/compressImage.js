// 긴 변을 maxSide 이하로 줄여 WebP로 재인코딩. 디코딩 실패·WebP 미지원·용량 증가 시 원본을 그대로 반환.
export async function compressImage(dataUrl, { maxSide = 1568, quality = 0.85 } = {}) {
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = dataUrl
    })
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const out = canvas.toDataURL('image/webp', quality)
    if (!out.startsWith('data:image/webp') || out.length >= dataUrl.length) return dataUrl
    return out
  } catch {
    return dataUrl
  }
}

// 생성 참조용(참조 이미지 노드·캐릭터·제품 이미지) 저장 전 압축.
// Higgsfield 가 확실히 받는 형식만 쓴다: 투명한 부분이 있으면 PNG, 없으면 JPEG.
// 이미 작으면(긴 변 ≤ maxSide 이고 keepBelowBytes 이하) 다시 인코딩하지 않아 화질 손실이 쌓이지 않는다.
export async function compressReferenceImage(dataUrl, { maxSide = 2048, quality = 0.92, keepBelowBytes = 800 * 1024 } = {}) {
  if (!dataUrl?.startsWith('data:image/') || dataUrl.startsWith('data:image/gif')) return dataUrl
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = dataUrl
    })
    const longSide = Math.max(img.naturalWidth, img.naturalHeight)
    const approxBytes = Math.floor(dataUrl.length * 0.75)
    if (longSide <= maxSide && approxBytes <= keepBelowBytes) return dataUrl

    const scale = Math.min(1, maxSide / longSide)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    let transparent = false
    if (!dataUrl.startsWith('data:image/jpeg')) {
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 3; i < px.length; i += 4 * 7) if (px[i] < 250) { transparent = true; break }
    }
    // 투명: PNG 만. 불투명: JPEG, 원본이 PNG 면 줄인 PNG 도 만들어 더 작은 쪽
    const candidates = transparent
      ? [canvas.toDataURL('image/png')]
      : [canvas.toDataURL('image/jpeg', quality), ...(dataUrl.startsWith('data:image/png') ? [canvas.toDataURL('image/png')] : [])]
    // 긴 변이 기준 안이면 원본도 후보 (다시 인코딩해서 더 커지면 원본 유지)
    if (longSide <= maxSide) candidates.push(dataUrl)
    return candidates.reduce((a, b) => (b.length < a.length ? b : a))
  } catch {
    return dataUrl
  }
}
