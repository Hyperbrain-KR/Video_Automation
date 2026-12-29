// ⚙ 생성 기본값 설정 창 — 열릴 때마다 현재 기본값으로 초안을 새로 만든다
import { useState } from 'react'
import { VIDEO_MODEL_OPTIONS, videoModelSpec, clampDuration, resolutionFor, wanFrameMode, frameModeData, FRAME_MODE_OPTIONS } from '../../lib/videoModels'

const selectStyle = {
  flex: 1, background: 'var(--node-input,#1a1b2e)', border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 5, color: 'var(--t2)', padding: '4px 6px', fontSize: 'var(--fs-xs)', fontFamily: 'inherit',
}

function SelectRow({ label, value, opts, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 44, flexShrink: 0 }}>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} style={selectStyle}>
        {opts.map(([v, l]) => <option key={v} value={v} style={{ background: '#0d1020' }}>{l}</option>)}
      </select>
    </div>
  )
}

// onSave(draft, applyToAll)
export default function DefaultsModal({ initial, onClose, onSave }) {
  // 방식이 없던 때 저장한 기본값이면 모델 기본값을 채워 보여 준다
  const [draft, setDraft] = useState(() => ({ ...initial, video: { ...initial.video, ...frameModeData(initial.video.videoModel, initial.video) } }))

  const imageRows = [
    { label: '모델', key: 'model', opts: [['nano_banana_pro','나노바나나 Pro'],['gpt_image_2','GPT 이미지 2']] },
    { label: '퀄리티', key: 'quality', opts: draft.image.model === 'gpt_image_2'
        ? [['low','Low'],['medium','Medium'],['high','High']]
        : [['720','720p'],['1k','1K'],['2k','2K'],['4k','4K']] },
    { label: '비율', key: 'aspectRatio', opts: [['auto','Auto'],['1:1','1:1'],['3:4','3:4'],['4:3','4:3'],['9:16','9:16'],['16:9','16:9']] },
  ]
  const videoSpec = videoModelSpec(draft.video.videoModel)
  const videoRows = [
    { label: '모델', key: 'videoModel', opts: VIDEO_MODEL_OPTIONS },
    ...(videoSpec.hasFrameMode ? [{ label: '방식', key: 'wanFrameMode', opts: FRAME_MODE_OPTIONS }] : []),
    ...(videoSpec.hasMode ? [{ label: '모드', key: 'videoMode', opts: [['std','Standard'],['pro','Pro'],['4k','4K']] }] : []),
    ...(videoSpec.resolutions ? [{ label: '화질', key: 'resolution', opts: videoSpec.resolutions.map(r => [r, r]) }] : []),
    { label: '비율', key: 'videoAspect', opts: [['16:9','16:9'],['9:16','9:16'],['1:1','1:1']] },
    ...(!videoSpec.noAudio ? [{ label: '오디오', key: 'sound', opts: [['off','Off'],['on','On']] }] : []),
  ]

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.6)', display: 'flex',
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--node-bg, #12131f)', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 12, padding: 24, width: 300,
          backdropFilter: 'blur(20px)', boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
          display: 'flex', flexDirection: 'column', gap: 16,
        }}
      >
        <div style={{ fontSize: 'var(--fs-lg)', fontWeight: 800, color: 'var(--t1)' }}>⚙ 생성 기본값 설정</div>

        {/* 이미지 */}
        <div>
          <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: '#29D9D9', marginBottom: 8, letterSpacing: '0.06em' }}>이미지</div>
          {imageRows.map(({ label, key, opts }) => (
            <SelectRow key={key} label={label} opts={opts} value={draft.image[key]}
              onChange={v => setDraft(d => ({ ...d, image: { ...d.image, [key]: v,
                ...(key === 'model' ? { quality: v === 'gpt_image_2' ? 'high' : '1k' } : {}) } }))}
            />
          ))}
        </div>

        {/* 비디오 */}
        <div>
          <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'rgba(170,110,255,1)', marginBottom: 8, letterSpacing: '0.06em' }}>비디오</div>
          {videoRows.map(({ label, key, opts }) => (
            <SelectRow key={key} label={label} opts={opts}
              value={key === 'resolution' ? resolutionFor(draft.video.videoModel, draft.video.resolution)
                : key === 'wanFrameMode' ? wanFrameMode(draft.video) : draft.video[key]}
              onChange={v => setDraft(d => ({ ...d, video: { ...d.video, [key]: v,
                // 모델을 바꾸면 길이를 그 모델 범위 안으로 맞추고 (예: Happy Wan 40초 → Kling 15초), 방식은 그 모델 기본값으로
                ...(key === 'videoModel' ? { duration: clampDuration(v, d.video.duration), resolution: resolutionFor(v, d.video.resolution) ?? d.video.resolution, wanFrameMode: frameModeData(v).wanFrameMode } : {}) } }))}
            />
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t3)', width: 44, flexShrink: 0 }}>길이</span>
            <input
              type="range" min={videoSpec.minDur} max={videoSpec.maxDur} step={1}
              value={draft.video.duration}
              onChange={e => setDraft(d => ({ ...d, video: { ...d.video, duration: Number(e.target.value) } }))}
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--t2)', width: 24 }}>{draft.video.duration}s</span>
          </div>
        </div>

        {/* 버튼 */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => onSave(draft, false)}
            style={{ flex: 1, padding: '7px 0', borderRadius: 7, border: 'none',
              background: '#29D9D9', color: '#0a0a0f', fontSize: 'var(--fs-sm)', fontWeight: 700, cursor: 'pointer' }}
          >저장</button>
          <button
            onClick={() => onSave(draft, true)}
            style={{ flex: 1, padding: '7px 0', borderRadius: 7,
              border: '1px solid rgba(170,110,255,0.5)',
              background: 'rgba(170,110,255,0.1)', color: 'rgba(170,110,255,1)',
              fontSize: 'var(--fs-sm)', fontWeight: 700, cursor: 'pointer' }}
          >저장 + 전체 적용</button>
        </div>
      </div>
    </div>
  )
}
