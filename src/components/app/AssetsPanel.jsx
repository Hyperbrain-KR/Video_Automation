// 📦 제품 이미지 패널 — 모든 프로젝트에서 공유되는 제품 이미지 목록
import { useState, useEffect } from 'react'
import { loadImage as loadImageDB } from '../../lib/imageDB'

function AssetPanelThumb({ asset, onDelete }) {
  const [src, setSrc] = useState(() => asset.hasLocalImage ? null : (asset.resultUrl ?? null))
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    if (!asset.hasLocalImage) return
    loadImageDB(`asset-${asset.id}`).then(url => setSrc(url ?? null)).catch(() => {})
  }, [asset.id, asset.hasLocalImage])
  return (
    <div title={asset.name}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ position: 'relative', borderRadius: 6, overflow: 'hidden', aspectRatio: '1',
        background: 'var(--node-bg)', border: '1px solid var(--sep)' }}
    >
      {src
        ? <img src={src} alt={asset.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>📦</div>
      }
      {hovered && (
        <>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)' }} />
          <div style={{ position: 'absolute', bottom: 2, left: 2, right: 2,
            fontSize: 'var(--fs-xs)', color: '#fff', textAlign: 'center',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{asset.name}</div>
          <button onClick={onDelete}
            style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, padding: 0,
              background: 'rgba(227,64,84,0.85)', border: 'none', borderRadius: '50%',
              fontSize: 'var(--fs-xs)', color: '#fff', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >✕</button>
        </>
      )}
    </div>
  )
}

export default function AssetsPanel({ assets, onAdd, onDelete }) {
  return (
    <div style={{
      position: 'fixed', bottom: 90, left: 52, zIndex: 200,
      background: 'var(--controls-bg)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
      border: '1px solid var(--controls-border)', borderRadius: 12,
      padding: '14px 14px 12px', width: 220,
      boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 'var(--fs-md)', fontWeight: 800, color: 'var(--t1)' }}>📦 제품 이미지</span>
        <label style={{ cursor: 'pointer' }} title="이미지 추가">
          <input type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = ev => onAdd(file.name.replace(/\.[^.]+$/, ''), ev.target.result)
              reader.readAsDataURL(file)
              e.target.value = ''
            }}
          />
          <span style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 22, height: 22, borderRadius: 5, fontSize: 'var(--fs-xl)', fontWeight: 700,
            border: '1px solid var(--controls-border)', background: 'var(--node-bg)',
            color: 'var(--t3)', cursor: 'pointer',
          }}>+</span>
        </label>
      </div>
      {assets.length === 0 ? (
        <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--t3)', textAlign: 'center', padding: '12px 0' }}>
          + 버튼으로 제품 이미지 추가<br/>
          <span style={{ fontSize: 'var(--fs-xs)', opacity: 0.8 }}>모든 프로젝트에서 공유됩니다</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {assets.map(a => (
            <AssetPanelThumb key={a.id} asset={a} onDelete={() => onDelete(a.id)} />
          ))}
        </div>
      )}
    </div>
  )
}
