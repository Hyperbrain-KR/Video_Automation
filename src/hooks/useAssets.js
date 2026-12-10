import { useState, useCallback } from 'react'
import { saveImage as saveImageDB, deleteImage as deleteImageDB } from '../lib/imageDB'
import { pushSetting } from '../lib/userSettings'
import { compressReferenceImage } from '../lib/compressImage'

const lsKey = (uid) => `canvas-global-assets-${uid}`

function loadFromLS(uid) {
  try { return JSON.parse(localStorage.getItem(lsKey(uid)) ?? '[]') } catch { return [] }
}

function saveToLS(uid, list) {
  localStorage.setItem(lsKey(uid), JSON.stringify(list))
  pushSetting('assets')
}

export function useAssets(user) {
  const uid = user?.id ?? null
  const [assets, setAssets] = useState(() => uid ? loadFromLS(uid) : [])

  const saveAsset = useCallback((name, dataUrl) => {
    const id = `${Date.now()}`
    compressReferenceImage(dataUrl)
      .then(small => saveImageDB(`asset-${id}`, small))
      .catch(e => console.warn('제품 이미지 저장 실패:', e))
    setAssets(prev => {
      const next = [...prev, { id, name, hasLocalImage: true }]
      if (uid) saveToLS(uid, next)
      return next
    })
  }, [uid])

  const deleteAsset = useCallback((assetId) => {
    deleteImageDB(`asset-${assetId}`).catch(() => {})
    setAssets(prev => {
      const next = prev.filter(a => a.id !== assetId)
      if (uid) saveToLS(uid, next)
      return next
    })
  }, [uid])

  return { assets, saveAsset, deleteAsset }
}
