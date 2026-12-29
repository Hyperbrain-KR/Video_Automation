// ✦ Element 등록 창 — 파일 업로드 또는 프로젝트 안 이미지(캐릭터·씬 결과)를 Higgsfield Element로 등록
// 열릴 때마다 새로 마운트되므로 입력값은 항상 빈 상태에서 시작한다.
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../../lib/config'
import { loadImage as loadImageDB } from '../../lib/imageDB'
import { charImageKey } from '../../lib/imageKeys'
import { invalidateElementsCache } from '../../hooks/useMentionEditor'

function ElemImgCell({ item, selected, onSelect }) {
  const [src, setSrc] = useState(item.url ?? null)
  useEffect(() => {
    if (!item.dbKey) return
    loadImageDB(item.dbKey).then(url => setSrc(url ?? null)).catch(() => {})
  }, [item.dbKey])
  return (
    <div
      onClick={() => onSelect(item)}
      title={item.label}
      style={{
        position: 'relative', borderRadius: 8, overflow: 'hidden',
        aspectRatio: '1', cursor: 'pointer',
        border: selected ? '2.5px solid var(--drop-accent)' : '2px solid transparent',
        background: 'rgba(255,255,255,0.04)',
        transition: 'border-color 0.15s',
        boxShadow: selected ? '0 0 0 1px var(--drop-accent)' : 'none',
      }}
    >
      {src
        ? <img src={src} alt={item.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>🖼</div>
      }
      {/* 선택 시 반투명 오버레이 */}
      {selected && (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'var(--drop-selected-overlay)',
          pointerEvents: 'none',
        }} />
      )}
      <div style={{
        position: 'absolute', top: 4, left: 4,
        fontSize: 'var(--fs-xs)', fontWeight: 800, letterSpacing: '0.04em',
        padding: '2px 6px', borderRadius: 10,
        background: item.tag === '캐릭터' ? 'rgba(200,241,53,0.85)' : 'rgba(100,160,255,0.85)',
        color: '#000',
      }}>{item.tag}</div>
      {selected && (
        <div style={{
          position: 'absolute', bottom: 5, right: 5,
          width: 22, height: 22, borderRadius: '50%',
          background: 'var(--drop-accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 'var(--fs-lg)', color: '#000', fontWeight: 900,
          boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
        }}>✓</div>
      )}
    </div>
  )
}

// 프로젝트 탭에 보여줄 이미지: 캐릭터 레퍼런스 먼저, 그다음 씬 생성 이미지(캐릭터와 같은 URL은 제외)
function projectImagesOf(characters, nodes) {
  const charUrls = new Set(characters.filter(c => c.resultUrl).map(c => c.resultUrl))
  const sceneImgs = nodes
    .filter(n => n.type === 'higgsfieldNode' && n.data?.resultUrl && n.data?.type !== 'video' && !charUrls.has(n.data.resultUrl))
    .map(n => ({ url: n.data.resultUrl, label: n.data.label || '씬', tag: '씬', _key: `scene:${n.id}` }))
  const charImgs = characters
    .filter(c => c.resultUrl || c.hasLocalImage)
    .map(c => ({ url: c.resultUrl || null, dbKey: c.hasLocalImage ? charImageKey(c) : null, label: c.name || '캐릭터', tag: '캐릭터', _key: `char:${c.id}` }))
  return [...charImgs, ...sceneImgs]
}

export default function ElementRegisterModal({ characters, nodes, onClose }) {
  const [activeTab, setActiveTab] = useState('file')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('auto')
  const [selectedImg, setSelectedImg] = useState(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(null)
  const [successName, setSuccessName] = useState('')
  const fileInputRef = useRef(null)

  function handleFileChange(f) {
    if (!f) return
    setFile(f)
    setSelectedImg(null)
    const reader = new FileReader()
    reader.onload = e => setPreview(e.target.result)
    reader.readAsDataURL(f)
  }

  function resetForm() {
    setFile(null); setPreview(null); setName(''); setCategory('auto')
    setSelectedImg(null); setSuccess(null); setSuccessName('')
  }

  async function handleRegister() {
    if (!file && !selectedImg) return
    setLoading(true)
    try {
      let body
      if (file) {
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader()
          r.onload = e => res(e.target.result.split(',')[1])
          r.onerror = rej
          r.readAsDataURL(file)
        })
        body = { fileBase64: b64, filename: file.name, contentType: file.type || 'image/jpeg', name: name || undefined, category }
      } else {
        body = { imageUrl: selectedImg.url, name: name || undefined, filename: selectedImg.label || undefined, category }
      }
      const res = await apiFetch('/api/higgsfield/register-element', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const resData = await res.json()
      if (!res.ok) throw new Error(resData?.error || 'Error')
      invalidateElementsCache()
      setSuccessName(resData.name || name || '(이름 없음)')
      setSuccess('done')
    } catch (err) {
      alert('등록 실패: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const disabled = (!file && !selectedImg) || loading

  return createPortal(
    <div
      onClick={() => !loading && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 9000,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <style>{`
        @keyframes elem-shimmer {
          from { background-position: -400px 0; }
          to   { background-position:  400px 0; }
        }
      `}</style>
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 480, maxHeight: '90vh', borderRadius: 16, overflow: 'hidden',
          background: 'var(--drop-bg)', border: '1px solid var(--drop-border)',
          boxShadow: 'var(--drop-shadow)',
          display: 'flex', flexDirection: 'column',
        }}
      >
        {success === 'done' ? (
          /* ── 성공 뷰 ── */
          <div style={{ padding: '36px 32px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div style={{ fontSize: 40 }}>✅</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--drop-accent)' }}>{successName}</div>
            <div style={{ fontSize: 'var(--fs-md)', color: 'var(--drop-fg3)' }}>Element 등록 완료</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                onClick={onClose}
                style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--drop-sep)', background: 'var(--drop-btn-bg)', color: 'var(--drop-fg2)', cursor: 'pointer', fontSize: 'var(--fs-lg)', fontWeight: 600 }}
              >닫기</button>
              <button
                onClick={resetForm}
                style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: 'var(--drop-accent)', color: '#000', cursor: 'pointer', fontSize: 'var(--fs-lg)', fontWeight: 700 }}
              >하나 더 추가</button>
            </div>
          </div>
        ) : (
          /* ── 등록 폼 뷰 ── */
          <>
            {/* 헤더 */}
            <div style={{ padding: '20px 24px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 'var(--fs-xl)', fontWeight: 800, color: 'var(--t1)' }}>✦ Element 등록</span>
              <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--t4)', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>✕</button>
            </div>

            {/* 소스 탭 */}
            <div style={{ padding: '12px 24px 0', display: 'flex', gap: 4 }}>
              {[['file','📁 파일 업로드'],['project','🖼 프로젝트 이미지']].map(([k, l]) => (
                <button key={k} onClick={() => setActiveTab(k)} style={{
                  padding: '6px 14px', borderRadius: 20, border: 'none', cursor: 'pointer',
                  fontSize: 'var(--fs-sm)', fontWeight: activeTab === k ? 700 : 500,
                  background: activeTab === k ? 'var(--drop-accent)' : 'var(--drop-btn-bg)',
                  color: activeTab === k ? '#000' : 'var(--drop-fg3)',
                  transition: 'all 0.15s',
                }}>{l}</button>
              ))}
            </div>

            {/* 소스 패널 */}
            <div style={{ padding: '16px 24px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {activeTab === 'file' ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileChange(f) }}
                  style={{
                    border: `2px dashed ${preview ? 'var(--drop-accent)' : 'var(--drop-dashed)'}`,
                    borderRadius: 12, padding: '32px 16px',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
                    cursor: 'pointer', transition: 'border-color 0.2s',
                    background: preview ? 'var(--drop-accent-focused)' : 'var(--drop-zone-bg)',
                  }}
                >
                  <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFileChange(e.target.files[0])} />
                  {preview
                    ? <img src={preview} alt="" style={{ maxHeight: 140, maxWidth: '100%', borderRadius: 8, objectFit: 'contain' }} />
                    : <><div style={{ fontSize: 36 }}>📁</div><div style={{ fontSize: 'var(--fs-md)', color: 'var(--drop-fg3)' }}>클릭하거나 드래그하여 이미지 업로드</div></>
                  }
                  {file && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--drop-accent)', fontWeight: 600 }}>{file.name}</div>}
                </div>
              ) : (
                (() => {
                  const projectImgs = projectImagesOf(characters, nodes)
                  return projectImgs.length === 0
                    ? <div style={{ textAlign: 'center', padding: '32px 0', fontSize: 'var(--fs-md)', color: 'var(--drop-fg3)' }}>씬 생성 결과 또는 캐릭터 이미지가 없습니다</div>
                    : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                        {projectImgs.map((item, i) => (
                          <ElemImgCell key={i} item={item} selected={selectedImg?._key === item._key} onSelect={img => { setSelectedImg(img); setFile(null); setPreview(null) }} />
                        ))}
                      </div>
                })()
              )}

              {/* 선택된 이미지 미리보기 (프로젝트 탭) */}
              {activeTab === 'project' && selectedImg && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, background: 'var(--drop-btn-bg)', border: '1px solid var(--drop-sep)' }}>
                  <span style={{ fontSize: 'var(--fs-md)', color: 'var(--drop-fg2)' }}>{selectedImg.tag === '캐릭터' ? '🧑 캐릭터 레퍼런스' : '🎬 씬 생성 이미지'}</span>
                  <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--drop-accent)', fontWeight: 700 }}>{selectedImg.label}</span>
                </div>
              )}

              {/* 이름 입력 */}
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Element 이름 (선택)"
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: 9,
                  border: '1px solid var(--drop-sep)',
                  background: 'var(--drop-input-bg)',
                  color: 'var(--drop-fg)', fontSize: 'var(--fs-lg)', fontFamily: 'inherit', boxSizing: 'border-box',
                  outline: 'none',
                }}
              />

              {/* 카테고리 */}
              <div>
                <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--drop-fg4)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>카테고리</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[['auto','✨ Auto'], ['character','🧑 Character'], ['environment','🌍 Environment'], ['prop','📦 Prop']].map(([v, l]) => (
                    <button key={v} onClick={() => setCategory(v)} style={{
                      padding: '5px 11px', borderRadius: 20, cursor: 'pointer', fontSize: 'var(--fs-sm)', fontWeight: category === v ? 700 : 500,
                      border: category === v ? '1px solid var(--drop-border)' : '1px solid var(--drop-sep)',
                      background: category === v ? 'var(--drop-accent-focused)' : 'var(--drop-btn-bg)',
                      color: category === v ? 'var(--drop-accent)' : 'var(--drop-fg3)',
                    }}>{l}</button>
                  ))}
                </div>
              </div>
            </div>

            {/* 푸터 */}
            <div style={{ padding: '0 24px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {loading && (
                <div style={{ height: 3, borderRadius: 3, overflow: 'hidden', background: 'var(--drop-sep)' }}>
                  <div style={{ height: '100%', backgroundImage: 'linear-gradient(90deg,transparent 0%,var(--drop-accent) 50%,transparent 100%)', backgroundSize: '400px 100%', animation: 'elem-shimmer 1.2s infinite linear' }} />
                </div>
              )}
              <button
                onClick={handleRegister}
                disabled={disabled}
                style={{
                  width: '100%', padding: '12px 0', borderRadius: 10, border: 'none',
                  background: disabled ? 'var(--drop-sep)' : 'var(--drop-accent)',
                  color: disabled ? 'var(--drop-fg4)' : '#000',
                  fontSize: 'var(--fs-xl)', fontWeight: 800, cursor: disabled ? 'default' : 'pointer',
                  transition: 'all 0.2s',
                }}
              >{loading ? '등록 중...' : '✦ Element 등록'}</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
