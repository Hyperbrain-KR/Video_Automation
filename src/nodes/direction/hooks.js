// 연출 입력 노드(이미지·캐릭터 연출 = TextInputNode, 비디오 연출 = VideoDirectionNode)가 같이 쓰는 상태 로직
import { useEffect, useState } from 'react'
import { saveImage, loadImage } from '../../lib/imageDB'
import { charImageKey, newDirectionKey } from '../../lib/imageKeys'
import { compressImage } from '../../lib/compressImage'
import { generateHandlerRef } from '../../lib/generateHandlerRef'

export const C = {
  cyan: '#29D9D9',
  muted: 'var(--t3)',
  light: 'var(--t1)',
}

export const MAX_HEIGHT = 220

export const nodeBase = width => ({
  background: 'var(--node-bg)',
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
  border: '1px solid rgba(255,255,255,0.09)',
  borderRadius: 12,
  padding: 14,
  width,
  fontFamily: 'inherit',
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.10)',
    '0 8px 32px rgba(0,0,0,0.45)',
  ].join(', '),
})

export const selectedGlow = selected => selected ? {
  borderColor: '#29D9D9',
  boxShadow: [
    'inset 0 1px 0 rgba(255,255,255,0.16)',
    '0 0 0 1.5px #29D9D9',
    '0 0 16px rgba(41,217,217,0.75)',
    '0 0 40px rgba(41,217,217,0.4)',
    '0 8px 32px rgba(0,0,0,0.55)',
  ].join(', '),
} : {}

// 캐릭터(char-*)·제품(asset-*) 썸네일을 브라우저 저장소에서 읽어 { id: dataUrl } 로 돌려준다
export function useThumbs(items, prefix, enabled = true) {
  const [thumbs, setThumbs] = useState({})
  useEffect(() => {
    if (!enabled || !items?.length) return
    let cancelled = false
    Promise.all(
      items.map(it =>
        loadImage(prefix === 'char' ? charImageKey(it) : `${prefix}-${it.id}`)
          .then(url => ({ id: it.id, url: url ?? null }))
          .catch(() => ({ id: it.id, url: null }))
      )
    ).then(results => {
      if (cancelled) return
      const map = {}
      results.forEach(r => { if (r.url) map[r.id] = r.url })
      setThumbs(map)
    })
    return () => { cancelled = true }
  }, [enabled, items, prefix])
  return thumbs
}

const mediaTypeOf = (url, fallback) => (url.match(/^data:([^;]+)/) ?? [])[1] ?? fallback

// 연출 참고 이미지: 프로젝트·노드별로 브라우저 저장소에 보관하고, Claude 에 보낼 { data, mediaType } 도 만든다
export function useDirectionImage({ id, projectId, enabled = true, hasDirectionImage, directionKey, updateNodeData }) {
  const [src, setSrc] = useState(null)
  const [meta, setMeta] = useState(null) // { data, mediaType }
  // directionKey: 새로 올린 파일(덮어쓰지 않음). 없으면 예전 규칙
  const key = directionKey ?? `direction-${projectId}-${id}`

  useEffect(() => {
    if (!enabled || !hasDirectionImage) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSrc(null)
      setMeta(null)
      return
    }
    loadImage(key).then(url => {
      if (!url) return
      setSrc(url)
      setMeta({ data: url.split(',')[1], mediaType: mediaTypeOf(url, 'image/jpeg') })
    })
  }, [key, enabled, hasDirectionImage])

  const attach = file => {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = async e => {
      const url = await compressImage(e.target.result)
      setSrc(url)
      setMeta({ data: url.split(',')[1], mediaType: mediaTypeOf(url, file.type) })
      const newKey = newDirectionKey(projectId, id)
      saveImage(newKey, url)
      updateNodeData(id, { hasDirectionImage: true, directionKey: newKey })
    }
    reader.readAsDataURL(file)
  }

  const remove = () => {
    setSrc(null)
    setMeta(null)
    // 파일은 지우지 않는다 — 다른 곳에서 같이 쓸 수 있고, 안 쓰이면 서버 청소가 지운다
    updateNodeData(id, { hasDirectionImage: false, directionKey: null })
  }

  return { src, meta, attach, remove }
}

// ⌘↵ : 이 입력이 연결된 Claude 프롬프트 노드를 바로 실행한다
export function runLinkedClaude(e, id, getNodes, getEdges) {
  if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return
  e.preventDefault()
  const edge = getEdges().find(eg => eg.source === id && eg.targetHandle === 'command')
  if (!edge) return
  const target = getNodes().find(n => n.id === edge.target && n.type === 'claudeNode')
  if (target) generateHandlerRef.current?.(target.id)
}
