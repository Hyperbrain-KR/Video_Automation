// 비디오 노드의 Elements 선택 (Higgsfield 계정의 엘리먼트 목록) + 새 Element 등록 창
import { useState, useEffect, useRef, useContext } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '@xyflow/react'
import { CharactersContext } from '../../lib/CharactersContext'
import { loadImage as loadImageDB } from '../../lib/imageDB'
import { charImageKey } from '../../lib/imageKeys'
import { CATEGORY_ICON } from '../../lib/elementsStore'
import { invalidateElementsCache } from '../../hooks/useMentionEditor'
import { apiFetch } from '../../lib/config'

function ProjectImgCell({ item, selected, onSelect }) {
  const [src, setSrc] = useState(item.url ?? null)
  useEffect(() => {
    if (!item.dbKey) return
    loadImageDB(item.dbKey).then(url => setSrc(url ?? null)).catch(() => {})
  }, [item.dbKey])
  return (
    <div onClick={() => src && onSelect({ ...item, url: src })}
      style={{
        position: 'relative', aspectRatio: '1', borderRadius: 7, overflow: 'hidden',
        cursor: src ? 'pointer' : 'default',
        border: `2px solid ${selected ? '#C8F135' : 'rgba(255,255,255,0.08)'}`,
        background: 'rgba(255,255,255,0.04)', transition: 'border-color .15s',
      }}>
      {src
        ? <img src={src} alt={item.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>⌛</div>
      }
      <div style={{
        position: 'absolute', top: 4, left: 4, padding: '1px 5px', borderRadius: 3,
        fontSize: 'var(--fs-xs)', fontWeight: 700,
        background: item.tag === '캐릭터' ? 'rgba(200,241,53,0.85)' : 'rgba(100,160,255,0.85)',
        color: '#111',
      }}>{item.tag}</div>
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        background: 'linear-gradient(transparent,rgba(0,0,0,0.75))',
        padding: '10px 4px 3px', fontSize: 'var(--fs-xs)', color: 'rgba(255,255,255,0.8)',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>{item.label}</div>
      {selected && (
        <div style={{
          position: 'absolute', top: 4, right: 4, width: 16, height: 16, borderRadius: '50%',
          background: '#C8F135', color: '#1a1a00', fontSize: 'var(--fs-xs)', fontWeight: 900,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>✓</div>
      )}
    </div>
  )
}

// 새 Element 등록 창 — 열릴 때마다 새로 마운트되어 입력값이 비어 있는 상태로 시작
function RegisterModal({ onClose, onRegistered }) {
  const { characters } = useContext(CharactersContext)
  const regFileInputRef = useRef()
  const [regActiveTab, setRegActiveTab] = useState('file')
  const [regFile, setRegFile] = useState(null)
  const [regPreview, setRegPreview] = useState(null)
  const [regSelectedProjectImg, setRegSelectedProjectImg] = useState(null)
  const [regName, setRegName] = useState('')
  const [regCategory, setRegCategory] = useState('auto')
  const [regLoading, setRegLoading] = useState(false)
  const [regError, setRegError] = useState('')
  const [regSuccess, setRegSuccess] = useState('')  // '' | 'done'
  const [regSuccessName, setRegSuccessName] = useState('')

  // 프로젝트 이미지 탭: 씬 결과 + 캐릭터
  const sceneImgs = useStore(s =>
    s.nodes
      .filter(n => n.type === 'higgsfieldNode' && n.data?.resultUrl && n.data?.type !== 'video')
      .map(n => ({ label: `${n.data.label ?? '씬'} · 이미지`, tag: '씬', url: n.data.resultUrl }))
  )
  const charImgs = characters.map(c => ({
    label: `캐릭터 · ${c.name}`, tag: '캐릭터',
    url: c.hasLocalImage ? null : (c.resultUrl ?? null),
    dbKey: c.hasLocalImage ? charImageKey(c) : null,
  }))
  const projectImgs = [...charImgs, ...sceneImgs]

  // "하나 더 추가": 처음 열었을 때와 같은 빈 상태로
  const resetForm = () => {
    setRegActiveTab('file')
    setRegFile(null)
    setRegPreview(null)
    setRegSelectedProjectImg(null)
    setRegName('')
    setRegCategory('auto')
    setRegError('')
    setRegSuccess('')
    setRegSuccessName('')
  }

  const handleRegFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setRegFile(file)
    setRegSelectedProjectImg(null)
    setRegError('')
    const reader = new FileReader()
    reader.onload = ev => setRegPreview(ev.target.result)
    reader.readAsDataURL(file)
  }

  const handleRegister = async () => {
    const hasSource = regFile || regSelectedProjectImg
    if (!hasSource || regLoading) return
    setRegLoading(true)
    setRegError('')
    try {
      let body
      if (regFile) {
        const reader = new FileReader()
        const fileBase64 = await new Promise((resolve, reject) => {
          reader.onload = ev => resolve(ev.target.result)
          reader.onerror = reject
          reader.readAsDataURL(regFile)
        })
        body = { fileBase64, filename: regFile.name, contentType: regFile.type || 'image/jpeg', name: regName || undefined, category: regCategory }
      } else {
        body = { imageUrl: regSelectedProjectImg.url, name: regName || regSelectedProjectImg.label || undefined, category: regCategory }
      }
      const r = await apiFetch('/api/higgsfield/register-element', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const resData = await r.json()
      if (!r.ok) throw new Error(resData.error || '등록 실패')
      setRegSuccessName(resData.name)
      setRegSuccess('done')
      invalidateElementsCache()
      onRegistered()
    } catch (err) {
      setRegError(err.message)
    } finally {
      setRegLoading(false)
    }
  }

  const regHasSource = regFile || regSelectedProjectImg

  return createPortal(
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{
        background: 'var(--drop-bg)', border: '1px solid var(--drop-border)',
        borderRadius: 16, width: '100%', maxWidth: 440,
        boxShadow: 'var(--drop-shadow)',
        overflow: 'hidden', fontFamily: 'inherit',
      }}>
        {regSuccess === 'done' ? (
          /* ── 성공 뷰 ── */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 20px', gap: 12 }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--drop-accent-focused)', border: '2px solid var(--drop-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>✦</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--drop-accent)' }}>{regSuccessName}</div>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--drop-fg3)', textAlign: 'center', lineHeight: 1.6 }}>
              Higgsfield 계정에 등록됐어요.<br/>이제 @멘션으로 프롬프트에 넣을 수 있어요.
            </div>
            <div style={{ display: 'flex', gap: 8, width: '100%', marginTop: 4 }}>
              <button onClick={onClose} style={{ flex: 1, padding: 9, borderRadius: 8, background: 'var(--drop-btn-bg)', border: '1px solid var(--drop-sep)', color: 'var(--drop-fg3)', fontSize: 'var(--fs-md)', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>닫기</button>
              <button onClick={resetForm} style={{ flex: 1, padding: 9, borderRadius: 8, background: 'var(--drop-accent)', border: 'none', color: '#000', fontSize: 'var(--fs-md)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>+ 하나 더 추가</button>
            </div>
          </div>
        ) : (
          /* ── 폼 뷰 ── */
          <>
            {/* 헤더 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px 12px', borderBottom: '1px solid var(--drop-sep)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-xl)', fontWeight: 700, color: 'var(--drop-fg)' }}>
                <div style={{ width: 22, height: 22, borderRadius: 6, background: 'var(--drop-accent-focused)', border: '1px solid var(--drop-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--fs-sm)' }}>✦</div>
                새 Element 등록
              </div>
              <button onClick={onClose} style={{ width: 28, height: 28, borderRadius: 7, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--drop-fg4)', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>

            {/* 바디 */}
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* 소스 탭 */}
              <div style={{ display: 'flex', gap: 2, background: 'var(--drop-zone-bg)', borderRadius: 8, padding: 3 }}>
                {[['file', '📁 파일 업로드'], ['project', '🖼 프로젝트 이미지']].map(([key, label]) => (
                  <button key={key} onClick={() => setRegActiveTab(key)} style={{
                    flex: 1, padding: '5px 4px', borderRadius: 6, border: 'none',
                    background: regActiveTab === key ? 'var(--drop-bg)' : 'transparent',
                    color: regActiveTab === key ? 'var(--drop-fg)' : 'var(--drop-fg4)',
                    fontSize: 'var(--fs-sm)', fontWeight: regActiveTab === key ? 600 : 500,
                    cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
                    boxShadow: regActiveTab === key ? '0 1px 4px rgba(0,0,0,0.25)' : 'none',
                    transition: 'all .15s',
                  }}>{label}</button>
                ))}
              </div>

              {/* 패널 A: 파일 업로드 */}
              {regActiveTab === 'file' && (
                <>
                  <input ref={regFileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleRegFileChange} />
                  <div
                    onClick={() => regFileInputRef.current?.click()}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleRegFileChange({ target: { files: [f] } }) }}
                    style={{
                      position: 'relative', aspectRatio: '16/9', borderRadius: 10,
                      border: `1.5px ${regPreview && regFile ? 'solid rgba(200,241,53,0.4)' : 'dashed rgba(200,241,53,0.3)'}`,
                      background: regPreview && regFile ? 'transparent' : 'rgba(200,241,53,0.04)',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      gap: 8, cursor: 'pointer', overflow: 'hidden',
                    }}>
                    {regPreview && regFile ? (
                      <img src={regPreview} alt="preview" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <>
                        <span style={{ fontSize: 28, opacity: .5 }}>🖼</span>
                        <span style={{ fontSize: 'var(--fs-md)', color: 'var(--drop-fg3)', fontWeight: 500 }}>이미지를 드래그하거나 클릭하여 선택</span>
                        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--drop-fg4)' }}>JPG · PNG · WEBP · 최대 10MB</span>
                        <span style={{ position: 'absolute', bottom: 10, fontSize: 'var(--fs-xs)', color: 'var(--drop-accent)', opacity: 0.6 }}>⌘V 붙여넣기 가능</span>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* 패널 B: 프로젝트 이미지 */}
              {regActiveTab === 'project' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 5, maxHeight: 190, overflowY: 'auto' }}>
                  {projectImgs.length === 0 ? (
                    <div style={{ gridColumn: '1/-1', padding: '20px 0', textAlign: 'center', fontSize: 'var(--fs-sm)', color: 'var(--drop-fg4)' }}>
                      생성된 이미지가 없습니다
                    </div>
                  ) : projectImgs.map((img, i) => (
                    <ProjectImgCell key={i} item={img}
                      selected={regSelectedProjectImg?.url === img.url && !!img.url}
                      onSelect={item => { setRegSelectedProjectImg(item); setRegFile(null); setRegPreview(null) }}
                    />
                  ))}
                </div>
              )}

              {/* 선택된 이미지 미리보기 */}
              {(regFile || regSelectedProjectImg) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: 'var(--drop-btn-bg)', border: '1px solid var(--drop-border)', borderRadius: 8 }}>
                  <img
                    src={regPreview || regSelectedProjectImg?.url}
                    alt="선택됨"
                    style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', border: '1px solid rgba(200,241,53,0.3)', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: '#C8F135', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {regFile ? regFile.name : regSelectedProjectImg?.label}
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--drop-fg4)', marginTop: 1 }}>
                      {regFile ? '📁 로컬 파일' : (regSelectedProjectImg?.tag === '캐릭터' ? '🧑 캐릭터 레퍼런스' : '🎬 씬 생성 이미지')}
                    </div>
                  </div>
                  <button onClick={() => { setRegFile(null); setRegPreview(null); setRegSelectedProjectImg(null) }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--drop-fg4)', fontSize: 16, padding: '2px 4px' }}>✕</button>
                </div>
              )}

              {/* 이름 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--drop-fg4)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                  이름 <span style={{ color: 'var(--drop-fg4)', fontWeight: 400, textTransform: 'none', letterSpacing: 0, opacity: 0.6 }}>— 선택사항</span>
                </div>
                <input value={regName} onChange={e => setRegName(e.target.value)}
                  placeholder="비워두면 Higgsfield가 자동 생성"
                  style={{ background: 'var(--drop-input-bg)', border: '1px solid var(--drop-sep)', borderRadius: 8, padding: '9px 12px', fontSize: 'var(--fs-md)', fontFamily: 'inherit', color: 'var(--drop-fg)', outline: 'none', width: '100%' }} />
              </div>

              {/* 카테고리 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--drop-fg4)', textTransform: 'uppercase', letterSpacing: '.06em' }}>카테고리</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[['auto','✨ Auto'], ['character','🧑 Character'], ['environment','🌍 Environment'], ['prop','📦 Prop']].map(([v, l]) => (
                    <div key={v} onClick={() => setRegCategory(v)} style={{
                      padding: '5px 11px', borderRadius: 20, cursor: 'pointer', fontSize: 'var(--fs-sm)', fontWeight: regCategory === v ? 700 : 500,
                      border: regCategory === v ? '1px solid var(--drop-border)' : '1px solid var(--drop-sep)',
                      background: regCategory === v ? 'var(--drop-accent-focused)' : 'var(--drop-btn-bg)',
                      color: regCategory === v ? 'var(--drop-accent)' : 'var(--drop-fg3)',
                      transition: 'all .15s',
                    }}>{l}</div>
                  ))}
                </div>
              </div>

              {regError && <div style={{ fontSize: 'var(--fs-sm)', color: '#ff7070' }}>⚠ {regError}</div>}
            </div>

            {/* 푸터 */}
            <div style={{ padding: '0 20px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {regLoading && (
                <div style={{ background: 'var(--drop-sep)', borderRadius: 100, height: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', background: '#C8F135', borderRadius: 100, animation: 'reg-shimmer 2s ease-in-out infinite' }} />
                </div>
              )}
              <button disabled={!regHasSource || regLoading} onClick={handleRegister} style={{
                width: '100%', padding: 11,
                background: !regHasSource || regLoading ? 'var(--drop-sep)' : 'var(--drop-accent)',
                border: !regHasSource || regLoading ? '1px solid var(--drop-sep)' : 'none',
                borderRadius: 9, fontSize: 'var(--fs-lg)', fontWeight: 700, fontFamily: 'inherit',
                color: !regHasSource || regLoading ? 'var(--drop-fg4)' : '#000',
                cursor: !regHasSource || regLoading ? 'not-allowed' : 'pointer', transition: 'all .15s',
              }}>
                {regLoading ? '등록 중…' : !regHasSource ? '이미지를 먼저 선택하세요' : (regName ? `"${regName}" 등록하기` : 'Higgsfield에 등록')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}

export default function ElementsPicker({ value, onChange }) {
  const [elemPickerOpen, setElemPickerOpen] = useState(false)
  const [hfElements, setHfElements] = useState([])
  const [hfElemLoading, setHfElemLoading] = useState(false)
  const [regOpen, setRegOpen] = useState(false)
  const elemPickerRef = useRef()

  useEffect(() => {
    if (!elemPickerOpen) return
    const handler = (e) => {
      if (!elemPickerRef.current?.contains(e.target)) setElemPickerOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [elemPickerOpen])

  // 피커 열릴 때 Higgsfield에서 Elements 가져오기
  useEffect(() => {
    if (!elemPickerOpen) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHfElemLoading(true)
    apiFetch('/api/higgsfield/elements')
      .then(r => r.json())
      .then(d => {
        console.log('[Elements] Higgsfield 응답:', d)
        if (d.elements?.length > 0) setHfElements(d.elements)
      })
      .catch(e => console.warn('[Elements] 조회 실패:', e.message))
      .finally(() => setHfElemLoading(false))
  }, [elemPickerOpen])

  // 등록 직후 목록 새로 받기
  const reloadElements = () => {
    setHfElements([])
    setHfElemLoading(true)
    apiFetch('/api/higgsfield/elements')
      .then(r2 => r2.json())
      .then(d => { if (d.elements?.length > 0) setHfElements(d.elements) })
      .catch(() => {})
      .finally(() => setHfElemLoading(false))
  }

  const selectedElemNames = (value ?? '').split(/\s+/).filter(s => s.startsWith('@'))
  const toggleElement = (name) => {
    const next = selectedElemNames.includes(name)
      ? selectedElemNames.filter(n => n !== name)
      : [...selectedElemNames, name]
    onChange(next.join(' '))
  }
  const removeElement = (name) => {
    onChange(selectedElemNames.filter(n => n !== name).join(' '))
  }

  return (
    <div style={{ position: 'relative' }} ref={elemPickerRef}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 36, flexShrink: 0 }}>Elements</span>
        <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          {selectedElemNames.map(name => (
            <span key={name} style={{
              display: 'inline-flex', alignItems: 'center', gap: 3,
              background: 'rgba(200,241,53,0.12)', border: '1px solid rgba(200,241,53,0.35)',
              borderRadius: 4, padding: '2px 6px',
              fontSize: 'var(--fs-xs)', fontWeight: 700, color: '#C8F135',
            }}>
              {name}
              <button className="nopan nodrag" onClick={() => removeElement(name)}
                style={{ background: 'none', border: 'none', cursor: 'pointer',
                  color: 'rgba(200,241,53,0.5)', fontSize: 'var(--fs-xs)', padding: 0, lineHeight: 1,
                  display: 'flex', alignItems: 'center' }}>✕</button>
            </span>
          ))}
          <button className="nopan nodrag" onClick={() => setElemPickerOpen(o => !o)}
            style={{
              background: elemPickerOpen ? 'rgba(200,241,53,0.1)' : 'var(--node-input)',
              border: `1px ${elemPickerOpen ? 'solid rgba(200,241,53,0.5)' : 'dashed var(--sep2)'}`,
              borderRadius: 4, padding: '2px 8px', fontSize: 'var(--fs-xs)',
              color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit',
            }}>+ 추가</button>
        </div>
      </div>

      {/* 피커 드롭다운 */}
      {elemPickerOpen && (
        <div className="nopan nodrag" style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: -36, right: -14, zIndex: 100,
          background: 'var(--node-bg)', border: '1px solid rgba(200,241,53,0.25)',
          borderRadius: 10, boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
          padding: '8px 0', maxHeight: 300, overflowY: 'auto',
        }}>
          {/* Higgsfield 실시간 목록 */}
          {hfElemLoading && (
            <div style={{ padding: '6px 10px', fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>Higgsfield 불러오는 중…</div>
          )}
          {!hfElemLoading && hfElements.length > 0 && (
            <>
              <div style={{ padding: '3px 10px 2px', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.06em' }}>HIGGSFIELD</div>
              {hfElements.map(el => {
                const isSelected = selectedElemNames.includes(el.name)
                return (
                  <div key={el.name} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '7px 14px', cursor: 'pointer',
                    background: isSelected ? 'rgba(200,241,53,0.08)' : 'transparent',
                  }}
                    onClick={() => toggleElement(el.name)}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
                  >
                    {el.thumbUrl
                      ? <img src={el.thumbUrl} alt={el.name} style={{ width: 36, height: 36, borderRadius: 6, objectFit: 'cover', flexShrink: 0, border: isSelected ? '2px solid #C8F135' : '1.5px solid var(--sep2)' }} />
                      : <span style={{ fontSize: 18 }}>{CATEGORY_ICON[el.category] ?? '✨'}</span>
                    }
                    <span style={{ flex: 1, fontSize: 'var(--fs-md)', fontWeight: 700, color: isSelected ? '#C8F135' : 'var(--t1)' }}>{el.name}</span>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>{el.category}</span>
                    {isSelected && <span style={{ fontSize: 'var(--fs-xs)', color: '#C8F135', fontWeight: 700 }}>✓</span>}
                  </div>
                )
              })}
              <div style={{ height: 1, background: 'var(--sep2)', margin: '4px 8px' }} />
            </>
          )}

          {!hfElemLoading && hfElements.length === 0 && (
            <div style={{ padding: '8px 14px 4px', fontSize: 'var(--fs-sm)', color: 'var(--t3)' }}>
              등록된 Element가 없습니다
            </div>
          )}

          {/* 새 Element 등록 버튼 */}
          <div style={{ padding: '4px 8px 6px' }}>
            <button className="nopan nodrag" onClick={() => setRegOpen(true)}
              style={{
                width: '100%', background: 'transparent',
                border: '1px dashed rgba(200,241,53,0.25)',
                borderRadius: 6, padding: '5px', fontSize: 'var(--fs-xs)', color: 'var(--t3)',
                cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center',
              }}>
              + 새 Element 등록
            </button>
          </div>
        </div>
      )}

      {/* Element 등록 모달 (portal) */}
      {regOpen && <RegisterModal onClose={() => setRegOpen(false)} onRegistered={reloadElements} />}
    </div>
  )
}
