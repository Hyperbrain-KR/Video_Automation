// Higgsfield 비디오 생성 노드 (Kling 3.0·4.5 / Seedance 2.0 / Happy Wan) — 모델별 설정은 lib/videoModels.js
import { useState, useEffect, useContext } from 'react'
import { Handle, Position, useStore } from '@xyflow/react'
import { higgsfieldHandlerRef } from '../../lib/higgsfieldHandlerRef'
import { CharactersContext } from '../../lib/CharactersContext'
import { AssetsContext } from '../../lib/AssetsContext'
import { loadImage as loadImageDB } from '../../lib/imageDB'
import { SelectRow, CharacterThumb, RowDeleteButton, CharDeleteConfirm, NodeHeader, InputBadge, NodeFooter } from './shared'
import { C, nodeBase, selectedGlow, panelStyle, sectionTitleStyle } from './styles'
import { useGenNode } from './useGenNode'
import GenStatus from './GenStatus'
import ResultPreview from './ResultPreview'
import ElementsPicker from './ElementsPicker'
import { VIDEO_MODEL_OPTIONS, videoModelId, videoModelSpec, clampDuration, resolutionFor, wanFrameMode, isRefMode } from '../../lib/videoModels'

const VIDEO_MODE_OPTIONS = [['std','Standard'], ['pro','Pro'], ['4k','4K']]
const VIDEO_ASPECT_OPTIONS = [['auto','Auto'], ['16:9','16:9'], ['9:16','9:16'], ['4:3','4:3'], ['3:4','3:4'], ['1:1','1:1'], ['21:9','21:9']]
const WAN_FRAME_MODE_OPTIONS = [['frame','첫 프레임'], ['ref','레퍼런스']]

function AssetRowThumb({ asset }) {
  const [src, setSrc] = useState(() => asset.hasLocalImage ? null : (asset.resultUrl ?? null))
  useEffect(() => {
    if (!asset.hasLocalImage) return
    loadImageDB(`asset-${asset.id}`).then(url => setSrc(url ?? null)).catch(() => setSrc(null))
  }, [asset.id, asset.hasLocalImage])
  if (!src) return null
  return <img src={src} alt={asset.name} style={{ width: 20, height: 20, borderRadius: 3, objectFit: 'cover', flexShrink: 0 }} />
}

// Seedance 레퍼런스 한 줄: Ref / Start / End 역할 버튼
// refOnly: Happy Wan·Kling 4.5 레퍼런스 방식 — Ref 버튼만 (시작·끝 프레임은 레퍼런스와 같이 못 씀)
function SeedanceRow({ roleKey, name, thumb, onDelete, roles, imageIdx, startLocked, hovered, onHover, onRoleChange, refOnly = false }) {
  const curRole = roles[roleKey] ?? null
  const ROLE_BTNS = [
    { role: 'image',       label: 'Ref',   color: '#29D9D9', bg: 'rgba(41,217,217,0.12)', border: 'rgba(41,217,217,0.35)', locked: false },
    { role: 'start_image', label: 'Start', color: '#22c55e', bg: 'rgba(34,197,94,0.12)',  border: 'rgba(34,197,94,0.35)',  locked: startLocked },
    { role: 'end_image',   label: 'End',   color: '#e040a0', bg: 'rgba(224,64,160,0.12)', border: 'rgba(224,64,160,0.35)', locked: false },
  ].filter(b => !refOnly || b.role === 'image')
  return (
    <div className="nopan nodrag"
      onMouseEnter={() => onHover(roleKey)}
      onMouseLeave={() => onHover(null)}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '3px 6px', borderRadius: 4,
        background: curRole ? 'rgba(255,255,255,0.03)' : 'transparent',
        border: `1px solid ${curRole ? 'var(--sep2)' : 'transparent'}`,
      }}>
      {thumb}
      {/* 이름 아래 줄에 @imageN — 한 줄에 두면 이름 자리가 거의 안 남는다 */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 'var(--fs-sm)', color: curRole ? 'var(--t1)' : 'var(--t3)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name}
        </span>
        {curRole && imageIdx && (
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', fontWeight: 600, letterSpacing: '0.02em' }}>
            @image{imageIdx}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
        {ROLE_BTNS.map(({ role, label, color, bg, border, locked }) => {
          const active = curRole === role
          return (
            <button key={role} className="nopan nodrag"
              disabled={locked && !active}
              title={locked && !active ? 'Step 02 이미지가 Start 프레임으로 자동 설정됩니다' : undefined}
              onClick={() => {
                if (locked && !active) return
                const next = { ...roles }
                if (active) delete next[roleKey]
                else next[roleKey] = role
                onRoleChange(next)
              }}
              style={{
                padding: '2px 5px', fontSize: 'var(--fs-xs)', fontWeight: 700,
                borderRadius: 3, fontFamily: 'inherit',
                cursor: locked && !active ? 'not-allowed' : 'pointer',
                color: locked && !active ? 'var(--t5)' : active ? color : 'var(--t4)',
                background: active ? bg : 'transparent',
                border: `1px solid ${locked && !active ? 'var(--sep1)' : active ? border : 'var(--sep2)'}`,
                opacity: locked && !active ? 0.4 : 1,
                transition: 'all 0.1s',
              }}
            >{label}</button>
          )
        })}
      </div>
      {onDelete && hovered && !curRole && (
        <RowDeleteButton onClick={onDelete} />
      )}
    </div>
  )
}

// Kling 프레임 캐릭터 한 줄: 체크 순서대로 첫 프레임 → 끝 프레임 (최대 2개)
function KlingFrameRow({ c, frameIds, hovered, onHover, onChange, onDelete }) {
  const slotIdx = frameIds.indexOf(c.id)
  const isFirst = slotIdx === 0
  const isEnd = slotIdx === 1
  const isChecked = slotIdx >= 0
  const accentColor = isFirst ? '#22c55e' : isEnd ? '#e040a0' : '#29D9D9'
  return (
    <label className="nopan nodrag"
      onMouseEnter={() => onHover(c.id)}
      onMouseLeave={() => onHover(null)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        cursor: 'pointer', padding: '3px 6px', borderRadius: 4,
        transition: 'all 0.15s',
        background: isFirst ? 'rgba(34,197,94,0.07)' : isEnd ? 'rgba(224,64,160,0.07)' : 'transparent',
        border: `1px solid ${isFirst ? 'rgba(34,197,94,0.22)' : isEnd ? 'rgba(224,64,160,0.22)' : 'transparent'}`,
      }}>
      <input type="checkbox" checked={isChecked} className="nopan nodrag"
        style={{ accentColor, width: 11, height: 11, flexShrink: 0 }}
        onChange={() => {
          let next
          if (isChecked) {
            next = frameIds.filter(x => x !== c.id)
          } else if (frameIds.length < 2) {
            next = [...frameIds, c.id]
          } else {
            return
          }
          onChange(next)
        }}
      />
      <span style={{ fontSize: 'var(--fs-sm)', flex: 1, color: isChecked ? 'var(--t1)' : 'var(--t3)',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {c.name}
      </span>
      {isFirst && <span style={{ fontSize: 'var(--fs-xs)', color: '#22c55e', fontWeight: 700, flexShrink: 0 }}>첫프레임</span>}
      {isEnd  && <span style={{ fontSize: 'var(--fs-xs)', color: '#e040a0', fontWeight: 700, flexShrink: 0 }}>끝프레임</span>}
      <CharacterThumb char={c} />
      {hovered && !isChecked && (
        <RowDeleteButton onClick={onDelete} />
      )}
    </label>
  )
}

// 프레임 캐릭터(Kling·Happy Wan 첫 프레임 방식) / 레퍼런스 이미지(Seedance·Happy Wan 레퍼런스 방식) 목록
function FrameReferencePanel({ id, data, videoModel, characters, assets, deleteCharacter, updateNodeData }) {
  const [hoveredCharId, setHoveredCharId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const isWanRef = isRefMode(videoModel, data)
  const isSeedance = videoModel === 'seedance_2_0' || isWanRef
  const rolesKey = isWanRef ? 'wanRefRoles' : 'seedanceMediaRoles'
  const roles = data[rolesKey] ?? {}

  // Seedance: Step02 이미지가 start로 자동 첨부되는지 여부 (Start 버튼 잠금용)
  const step02HasResult = useStore(s => {
    const imgEdge = s.edges.find(e => e.target === id && e.targetHandle === 'image')
    if (!imgEdge) return false
    const srcNode = s.nodes.find(n => n.id === imgEdge.source)
    return srcNode?.type === 'higgsfieldNode' && srcNode?.data?.type === 'image' && !!srcNode?.data?.resultUrl
  })

  // Seedance @imageN 인덱스 사전 계산 (characters 배열 순서 기준)
  const charImageIdx = {}
  if (isSeedance) {
    // Seedance: @image1 = step02 자동, @image2부터 / Happy Wan 레퍼런스: 씬 이미지가 있을 때만 @image1
    let idx = isWanRef && !step02HasResult ? 1 : 2
    for (const ch of characters) {
      if (roles[ch.id]) charImageIdx[ch.id] = idx++
    }
    for (const a of assets) {
      if (roles[`asset-${a.id}`]) charImageIdx[`asset-${a.id}`] = idx++
    }
  }

  const seedanceRow = ({ roleKey, name, thumb, onDelete }) => (
    <SeedanceRow key={roleKey} roleKey={roleKey} name={name} thumb={thumb} onDelete={onDelete}
      roles={roles} imageIdx={charImageIdx[roleKey]} startLocked={step02HasResult} refOnly={isWanRef}
      hovered={hoveredCharId === roleKey} onHover={setHoveredCharId}
      onRoleChange={next => updateNodeData(id, { [rolesKey]: next })}
    />
  )

  const charRows = characters.map(c => {
    if (confirmDeleteId === c.id) return (
      <CharDeleteConfirm key={c.id}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => { deleteCharacter(c.id); setConfirmDeleteId(null) }}
      >
        ⚠ 삭제 시 복구할 수 없습니다.
      </CharDeleteConfirm>
    )
    if (isSeedance) {
      return seedanceRow({
        roleKey: c.id, name: c.name, thumb: <CharacterThumb char={c} />,
        onDelete: () => setConfirmDeleteId(c.id),
      })
    }
    return (
      <KlingFrameRow key={c.id} c={c} frameIds={data.videoFrameCharIds ?? []}
        hovered={hoveredCharId === c.id} onHover={setHoveredCharId}
        onChange={next => updateNodeData(id, { videoFrameCharIds: next })}
        onDelete={() => setConfirmDeleteId(c.id)}
      />
    )
  })
  // 제품 이미지는 브라우저별 목록이라 삭제는 제품 패널에서만 한다
  const assetRows = isSeedance
    ? assets.map(a => seedanceRow({
        roleKey: `asset-${a.id}`, name: a.name, thumb: <AssetRowThumb asset={a} />,
      }))
    : []

  return (
    <div style={{ marginBottom: 10, padding: '7px 9px', ...panelStyle }}>
      <div style={sectionTitleStyle}>
        {isSeedance ? '레퍼런스 이미지' : '프레임 캐릭터'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {[...charRows, ...assetRows]}
      </div>
    </div>
  )
}

// 길이 슬라이더 (범위는 모델마다 — Kling 3~15, Seedance 4~15, Happy Wan 2~45초)
function DurationSlider({ duration, videoModel, onChange }) {
  const { minDur, maxDur } = videoModelSpec(videoModel)
  const range = maxDur - minDur
  const pct = ((duration - minDur) / range) * 100
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 36, flexShrink: 0 }}>길이</span>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, color: C.cyan }}>{duration}s</span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)' }}>{minDur}–{maxDur}</span>
        </div>
        <input
          type="range"
          min={minDur} max={maxDur} step={1}
          value={duration}
          onChange={e => onChange(e.target.value)}
          className="nopan nodrag"
          style={{
            width: '100%', cursor: 'pointer', height: 4,
            accentColor: '#29D9D9', appearance: 'none', WebkitAppearance: 'none',
            background: `linear-gradient(to right, #29D9D9 0%, #29D9D9 ${pct}%, var(--sep2) ${pct}%, var(--sep2) 100%)`,
            borderRadius: 2, outline: 'none', border: 'none',
            '--pct': `${pct}%`,
          }}
        />
      </div>
    </div>
  )
}

function SoundToggle({ sound, onToggle }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 36, flexShrink: 0 }}>오디오</span>
      <button
        onClick={onToggle}
        className="nopan"
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '3px 10px 3px 4px',
          background: sound === 'on'
            ? 'linear-gradient(135deg, rgba(34,197,94,0.18), rgba(34,197,94,0.10))'
            : 'linear-gradient(135deg, rgba(202,184,25,0.28), rgba(202,184,25,0.16))',
          border: sound === 'on'
            ? '1px solid rgba(34,197,94,0.5)'
            : '1px solid rgba(180,150,0,0.55)',
          borderRadius: 20, cursor: 'pointer', fontFamily: 'inherit',
          transition: 'all 0.2s',
        }}
      >
        {/* 토글 원형 */}
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          background: sound === 'on'
            ? 'radial-gradient(circle at 40% 40%, #4ade80, #16a34a)'
            : 'radial-gradient(circle at 40% 40%, #fde047, #ca8a04)',
          boxShadow: sound === 'on'
            ? '0 0 6px rgba(34,197,94,0.7)'
            : '0 0 6px rgba(202,184,25,0.6)',
          border: '1.5px solid rgba(255,255,255,0.2)',
          flexShrink: 0,
          transition: 'all 0.2s',
        }} />
        <span style={{
          fontSize: 'var(--fs-sm)', fontWeight: 700,
          color: sound === 'on' ? 'rgba(74,222,128,0.9)' : 'rgba(180,140,0,1)',
        }}>
          {sound === 'on' ? 'ON' : 'OFF'}
        </span>
      </button>
    </div>
  )
}

export default function VideoGenNode({ id, data, selected }) {
  const { characters, deleteCharacter } = useContext(CharactersContext)
  const { assets } = useContext(AssetsContext)
  const g = useGenNode(id, data, { isVideo: true })
  const { updateNodeData } = g

  const duration    = Number(data.duration  ?? 5)
  const videoModel  = videoModelId(data.videoModel)
  const spec        = videoModelSpec(videoModel)
  const resolution  = resolutionFor(videoModel, data.resolution)
  const frameMode   = wanFrameMode(data)
  const videoMode   = data.videoMode    ?? 'pro'
  const sound       = data.sound       ?? 'off'
  const videoAspect = data.videoAspect ?? '1:1'

  const handleDuration = (v) => updateNodeData(id, { duration: String(Number(v)) })
  const handleVideoModel = (v) => updateNodeData(id, { videoModel: v, duration: String(clampDuration(v, duration)) })
  const handleResolution = (v) => updateNodeData(id, { resolution: v })
  const handleFrameMode = (v) => updateNodeData(id, { wanFrameMode: v })
  const handleVideoMode = (v) => updateNodeData(id, { videoMode: v })
  const handleSound = () => updateNodeData(id, { sound: sound === 'on' ? 'off' : 'on' })
  const handleVideoAspect = (v) => updateNodeData(id, { videoAspect: v })
  const handleVideoElements = (v) => updateNodeData(id, { videoElements: v })

  const usesRefList = videoModel === 'seedance_2_0' || isRefMode(videoModel, data)
  const showFramePanel = characters.length > 0 || (usesRefList && assets.length > 0)

  return (
    <div style={{ ...nodeBase, ...selectedGlow(selected) }}>

      {/* 프롬프트 / 첫 프레임 / 끝 프레임 핸들 */}
      <Handle id="prompt" type="target" position={Position.Left}
        style={{ top: '18%', background: 'rgba(200,241,53,0.4)', border: '1.5px solid #C8F135' }} />
      <Handle id="image" type="target" position={Position.Left}
        style={{ top: '62%', background: 'rgba(41,217,217,0.6)', border: '1.5px solid #29D9D9' }} />
      <Handle id="end_image" type="target" position={Position.Left}
        style={{ top: '80%', background: 'rgba(176,31,101,0.6)', border: '1.5px solid #b01f65' }} />

      <NodeHeader label={data.label} description="프롬프트 + 첫 프레임 → 영상 생성" />

      {showFramePanel && (
        <FrameReferencePanel id={id} data={data} videoModel={videoModel}
          characters={characters} assets={assets}
          deleteCharacter={deleteCharacter} updateNodeData={updateNodeData} />
      )}

      {/* 모델 컨트롤 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10,
        padding: '8px 9px', ...panelStyle }}>
        <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'rgba(41,217,217,0.6)',
          letterSpacing: '0.08em', marginBottom: 4 }}>VIDEO</div>

        <SelectRow label="모델" value={videoModel} onChange={handleVideoModel} options={VIDEO_MODEL_OPTIONS} />

        {spec.hasFrameMode && (
          <SelectRow label="방식" value={frameMode} onChange={handleFrameMode} options={WAN_FRAME_MODE_OPTIONS} />
        )}

        <DurationSlider duration={duration} videoModel={videoModel} onChange={handleDuration} />

        {spec.hasMode && (
          <SelectRow label="모드" value={videoMode} onChange={handleVideoMode} options={VIDEO_MODE_OPTIONS} />
        )}

        {spec.resolutions && (
          <SelectRow label="화질" value={resolution} onChange={handleResolution}
            options={spec.resolutions.map(r => [r, r])} />
        )}

        <SelectRow label="비율" value={videoAspect} onChange={handleVideoAspect} options={VIDEO_ASPECT_OPTIONS} />

        <ElementsPicker value={data.videoElements} onChange={handleVideoElements} />

        {!spec.noAudio && <SoundToggle sound={sound} onToggle={handleSound} />}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
        <InputBadge handle="prompt"    icon="📝" label="프롬프트" color="#6488ff"  connected={g.connected} onFlash={g.flashSource} />
        <InputBadge handle="image"     icon="🖼" label="첫 프레임" color="#29D9D9" connected={g.connected} onFlash={g.flashSource} />
        <InputBadge handle="end_image" icon="🏁" label="끝 프레임" color="#e040a0" connected={g.connected} onFlash={g.flashSource} />
      </div>

      <GenStatus id={id} data={data} isVideo status={g.status} cfg={g.cfg}
        isLoading={g.isLoading} elapsed={g.elapsed} resultUrl={g.resultUrl} />

      <ResultPreview id={id} data={data} isVideo
        resultUrl={g.resultUrl} resultHistory={g.resultHistory} resultIndex={g.resultIndex}
        navigateHistory={g.navigateHistory} downloadFilename={g.downloadFilename}
      />

      <NodeFooter isLoading={g.isLoading} isDone={g.isDone} onGenerate={() => higgsfieldHandlerRef.current?.(id)} />
    </div>
  )
}
