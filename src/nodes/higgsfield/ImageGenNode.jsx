// Higgsfield 이미지 생성 노드 (씬 이미지 / 캐릭터 생성)
import { useState, useEffect, useContext } from 'react'
import { Handle, Position } from '@xyflow/react'
import { higgsfieldHandlerRef, higgsfieldSheetHandlerRef } from '../../lib/higgsfieldHandlerRef'
import { CharactersContext } from '../../lib/CharactersContext'
import { AssetsContext } from '../../lib/AssetsContext'
import { loadImage as loadImageDB } from '../../lib/imageDB'
import { SelectRow, CharacterThumb, RowDeleteButton, CharDeleteConfirm, NodeHeader, InputBadge, NodeFooter } from './shared'
import { nodeBase, selectedGlow, panelStyle, sectionTitleStyle } from './styles'
import { useGenNode } from './useGenNode'
import GenStatus from './GenStatus'
import ResultPreview from './ResultPreview'

const IMAGE_MODELS = [
  ['nano_banana_pro', '나노바나나 Pro'],
  ['gpt_image_2', 'GPT 이미지 2'],
]

const QUALITY_OPTIONS = [
  ['720', '720p'],
  ['1k', '1K'],
  ['2k', '2K'],
  ['4k', '4K'],
]

const GPT_QUALITY_OPTIONS = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
]

const ASPECT_OPTIONS = [
  ['auto', 'Auto'],
  ['1:1', '1:1'],
  ['3:4', '3:4'],
  ['4:3', '4:3'],
  ['2:3', '2:3'],
  ['3:2', '3:2'],
  ['9:16', '9:16'],
  ['16:9', '16:9'],
  ['5:4', '5:4'],
  ['4:5', '4:5'],
  ['21:9', '21:9'],
]

// 제품 참조 썸네일 (체크 / 마우스 올리면 삭제)
function AssetThumb({ asset, checked, onToggle, onDelete }) {
  const [src, setSrc] = useState(() => asset.hasLocalImage ? null : (asset.resultUrl ?? null))
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    if (!asset.hasLocalImage) return
    loadImageDB(`asset-${asset.id}`).then(url => setSrc(url ?? null)).catch(() => setSrc(null))
  }, [asset.id, asset.hasLocalImage])
  return (
    <div className="nopan nodrag"
      title={asset.name}
      onClick={onToggle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative', cursor: 'pointer', borderRadius: 5, overflow: 'hidden',
        border: `2px solid ${checked ? 'rgba(41,217,217,0.7)' : 'rgba(255,255,255,0.08)'}`,
        aspectRatio: '1', background: 'var(--node-bg)',
        boxShadow: checked ? '0 0 0 1px rgba(41,217,217,0.2)' : 'none',
        transition: 'border-color 0.15s',
      }}
    >
      {src
        ? <img src={src} alt={asset.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📦</div>
      }
      {checked && (
        <div style={{
          position: 'absolute', top: 2, right: 2, width: 16, height: 16,
          background: '#29D9D9', borderRadius: '50%', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          fontSize: 'var(--fs-xs)', color: '#000', fontWeight: 700, lineHeight: 1,
        }}>✓</div>
      )}
      {hovered && (
        <button className="nopan nodrag"
          onClick={e => { e.stopPropagation(); onDelete() }}
          style={{
            position: 'absolute', top: 2, left: 2, width: 18, height: 18, padding: 0,
            background: 'rgba(227,64,84,0.85)', border: 'none', borderRadius: '50%',
            fontSize: 'var(--fs-xs)', color: '#fff', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >✕</button>
      )}
    </div>
  )
}

// 캐릭터 참조 목록 (참조 없음 + 캐릭터 체크)
function CharacterRefPanel({ id, data, characters, deleteCharacter, updateNodeData }) {
  const [hoveredCharId, setHoveredCharId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const noCharRef = data.noCharRef ?? false
  return (
    <div style={{ flex: 1, padding: '7px 9px', minWidth: 0, ...panelStyle }}>
      <div style={sectionTitleStyle}>
        캐릭터 참조
      </div>

      {/* 참조 없음 옵션 */}
      <label className="nopan nodrag" style={{
        display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer',
        padding: '3px 4px', borderRadius: 4, transition: 'all 0.15s',
        marginBottom: characters.length > 0 ? 4 : 0,
        background: noCharRef ? 'rgba(227,64,84,0.07)' : 'transparent',
        border: `1px solid ${noCharRef ? 'rgba(227,64,84,0.25)' : 'transparent'}`,
      }}>
        <input type="checkbox" checked={noCharRef} className="nopan nodrag"
          onChange={() => {
            const next = !noCharRef
            updateNodeData(id, { noCharRef: next, ...(next ? { selectedCharacterIds: [] } : {}) })
          }}
          style={{ accentColor: '#E34054', width: 11, height: 11, flexShrink: 0 }}
        />
        <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: noCharRef ? '#E34054' : 'var(--t4)' }}>
          참조 없음
        </span>
      </label>

      {characters.length > 0 && (
        <div style={{ height: 1, background: 'var(--sep)', margin: '0 2px 5px' }} />
      )}

      {characters.length === 0 ? (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>캐릭터 없음</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {characters.map(c => {
            const checked = (data.selectedCharacterIds ?? []).includes(c.id)
            const disabled = noCharRef

            if (confirmDeleteId === c.id) return (
              <CharDeleteConfirm key={c.id}
                onCancel={() => setConfirmDeleteId(null)}
                onConfirm={() => { deleteCharacter(c.id); setConfirmDeleteId(null) }}
              >
                ⚠ 다시 쓸 캐릭터라면 먼저 저장해두세요.<br/>삭제 시 복구할 수 없습니다.
              </CharDeleteConfirm>
            )

            return (
              <label key={c.id} className="nopan nodrag"
                onMouseEnter={() => !disabled && setHoveredCharId(c.id)}
                onMouseLeave={() => setHoveredCharId(null)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  padding: '3px 4px', borderRadius: 4, transition: 'all 0.15s',
                  opacity: disabled ? 0.35 : 1,
                  background: !disabled && checked ? 'rgba(41,217,217,0.07)' : 'transparent',
                  border: `1px solid ${!disabled && checked ? 'rgba(41,217,217,0.2)' : 'transparent'}`,
                }}>
                <input type="checkbox" checked={!disabled && checked} disabled={disabled}
                  className="nopan nodrag"
                  onChange={() => {
                    const cur = data.selectedCharacterIds ?? []
                    const next = checked ? cur.filter(x => x !== c.id) : [...cur, c.id]
                    updateNodeData(id, { selectedCharacterIds: next, noCharRef: false })
                  }}
                  style={{ accentColor: '#29D9D9', width: 11, height: 11, flexShrink: 0 }}
                />
                <span style={{ fontSize: 'var(--fs-xs)', flex: 1,
                  color: !disabled && checked ? 'var(--t1)' : 'var(--t3)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.name}
                </span>
                <CharacterThumb char={c} />
                {!disabled && hoveredCharId === c.id && (
                  <RowDeleteButton onClick={() => setConfirmDeleteId(c.id)} />
                )}
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

// 결과를 캐릭터로 저장 (이름 입력)
function SaveAsCharacter({ resultUrl, saveCharacter }) {
  const [savingName, setSavingName] = useState('')
  const [showSaveInput, setShowSaveInput] = useState(false)
  const save = () => {
    if (!savingName.trim()) return
    saveCharacter(savingName.trim(), resultUrl)
    setSavingName(''); setShowSaveInput(false)
  }
  return showSaveInput ? (
    <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
      <input
        autoFocus
        value={savingName}
        onChange={e => setSavingName(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') setShowSaveInput(false)
        }}
        placeholder="캐릭터 이름..."
        className="nopan nodrag"
        style={{
          flex: 1, background: 'var(--node-input)', border: '1px solid var(--sep2)',
          borderRadius: 5, padding: '4px 7px', fontSize: 'var(--fs-xs)',
          color: 'var(--t1)', fontFamily: 'inherit', outline: 'none',
        }}
      />
      <button className="nopan nodrag"
        onClick={save}
        style={{ padding: '4px 8px', background: 'rgba(41,217,217,0.1)',
          border: '1px solid rgba(41,217,217,0.3)', borderRadius: 5,
          fontSize: 'var(--fs-xs)', color: '#29D9D9', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }}
      >저장</button>
      <button className="nopan nodrag"
        onClick={() => setShowSaveInput(false)}
        style={{ padding: '4px 7px', background: 'var(--node-bg)',
          border: '1px solid var(--sep)', borderRadius: 5,
          fontSize: 'var(--fs-xs)', color: 'var(--t4)', cursor: 'pointer', fontFamily: 'inherit' }}
      >✕</button>
    </div>
  ) : (
    <button className="nopan nodrag"
      onClick={() => setShowSaveInput(true)}
      style={{
        width: '100%', padding: '5px 0', marginTop: 6,
        background: 'var(--node-bg)', border: '1px solid var(--sep2)',
        borderRadius: 6, fontSize: 'var(--fs-sm)', fontWeight: 700,
        color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit',
      }}
    >👤 캐릭터로 저장</button>
  )
}

// 캐릭터 시트 생성 (캐릭터 생성 노드만)
function CharacterSheetButton({ id, data }) {
  return (
    <>
      {data.sheetGenerating ? (
        <div style={{
          marginTop: 6, padding: '7px 10px',
          background: 'rgba(200,241,53,0.07)',
          border: '1px solid rgba(200,241,53,0.35)',
          borderRadius: 6, fontSize: 'var(--fs-xs)', fontWeight: 600,
          color: 'var(--t1)', fontFamily: 'inherit',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ animation: 'pulse 1.2s ease-in-out infinite' }}>⚙</span>
          캐릭터 시트 생성 중...
        </div>
      ) : (
        <button className="nopan nodrag"
          onClick={() => higgsfieldSheetHandlerRef.current?.(id)}
          style={{
            width: '100%', padding: '5px 0', marginTop: 6,
            background: 'rgba(200,241,53,0.07)', border: '1px solid rgba(200,241,53,0.45)',
            borderRadius: 6, fontSize: 'var(--fs-sm)', fontWeight: 700,
            color: 'var(--t1)', cursor: 'pointer', fontFamily: 'inherit',
          }}
        >📋 캐릭터 시트 생성</button>
      )}
      {data.sheetError && (
        <div style={{ marginTop: 4, fontSize: 'var(--fs-xs)', color: 'rgba(227,64,84,0.8)' }}>
          ⚠ {data.sheetError}
        </div>
      )}
    </>
  )
}

export default function ImageGenNode({ id, data, selected }) {
  const { characters, saveCharacter, deleteCharacter } = useContext(CharactersContext)
  const { assets, deleteAsset } = useContext(AssetsContext)
  const g = useGenNode(id, data, { isVideo: false })
  const { updateNodeData } = g

  const hasRef = data.hasRef ?? false
  const promptTop = hasRef ? '25%' : '50%'

  const model       = data.model       ?? 'gpt_image_2'
  const quality     = data.quality     ?? 'high'
  const aspectRatio = data.aspectRatio ?? '9:16'

  const description = hasRef ? '프롬프트 + 캐릭터 참조 → 이미지 생성' : '프롬프트 → 이미지 생성'

  const handleModel = (v) => {
    const newQuality = v === 'gpt_image_2' ? 'high' : '1k'
    const newAspect = v === 'gpt_image_2' ? '9:16' : 'auto'
    updateNodeData(id, { model: v, quality: newQuality, aspectRatio: newAspect })
  }
  const handleQuality = (v) => updateNodeData(id, { quality: v })
  const handleAspect = (v) => updateNodeData(id, { aspectRatio: v })

  return (
    <div style={{ ...nodeBase, ...selectedGlow(selected) }}>

      {/* 프롬프트 핸들 */}
      <Handle id="prompt" type="target" position={Position.Left}
        style={{ top: promptTop, background: 'rgba(200,241,53,0.4)', border: '1.5px solid #C8F135' }} />
      {hasRef && (
        <Handle id="ref" type="target" position={Position.Left}
          style={{ top: '68%', background: 'rgba(200,241,53,0.4)', border: '1.5px solid #C8F135' }} />
      )}

      <NodeHeader label={data.label} description={description} />

      {/* 모델/퀄리티/비율 선택 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10,
        padding: '8px 9px', ...panelStyle }}>
        <SelectRow label="모델" value={model} onChange={handleModel} options={IMAGE_MODELS} />
        <SelectRow label="퀄리티" value={quality} onChange={handleQuality} options={model === 'gpt_image_2' ? GPT_QUALITY_OPTIONS : QUALITY_OPTIONS} />
        <SelectRow label="비율" value={aspectRatio} onChange={handleAspect} options={ASPECT_OPTIONS} />
      </div>

      {/* 캐릭터 참조 + 제품 참조 (나란히) */}
      {(hasRef || assets.length > 0) && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>

          {hasRef && (
            <CharacterRefPanel id={id} data={data} characters={characters}
              deleteCharacter={deleteCharacter} updateNodeData={updateNodeData} />
          )}

          {/* 제품 참조 */}
          {assets.length > 0 && (
            <div style={{ flex: 1, padding: '7px 9px', minWidth: 0, ...panelStyle }}>
              <div style={sectionTitleStyle}>
                제품 참조
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                {assets.map(a => {
                  const checked = (data.selectedAssetIds ?? []).includes(a.id)
                  return (
                    <AssetThumb key={a.id} asset={a} checked={checked}
                      onToggle={() => {
                        const cur = data.selectedAssetIds ?? []
                        const next = checked ? cur.filter(x => x !== a.id) : [...cur, a.id]
                        updateNodeData(id, { selectedAssetIds: next })
                      }}
                      onDelete={() => deleteAsset(a.id)}
                    />
                  )
                })}
              </div>
            </div>
          )}

        </div>
      )}

      {hasRef && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
          <InputBadge handle="prompt"  icon="📝" label="프롬프트" color="#6488ff" connected={g.connected} onFlash={g.flashSource} />
          <InputBadge handle="ref" icon="🎭" label="캐릭터" color="#29D9D9" connected={g.connected} onFlash={g.flashSource} />
        </div>
      )}

      <GenStatus id={id} data={data} isVideo={false} status={g.status} cfg={g.cfg}
        isLoading={g.isLoading} elapsed={g.elapsed} resultUrl={g.resultUrl} />

      <ResultPreview id={id} data={data} isVideo={false}
        resultUrl={g.resultUrl} resultHistory={g.resultHistory} resultIndex={g.resultIndex}
        navigateHistory={g.navigateHistory} downloadFilename={g.downloadFilename}
        beforeApprove={<SaveAsCharacter resultUrl={g.resultUrl} saveCharacter={saveCharacter} />}
        afterApprove={data.label === '캐릭터 생성' && <CharacterSheetButton id={id} data={data} />}
      />

      <NodeFooter isLoading={g.isLoading} isDone={g.isDone} onGenerate={() => higgsfieldHandlerRef.current?.(id)} />
    </div>
  )
}
