// 상단 바의 씬 카드: 썸네일(이미지 → 없으면 비디오 첫 프레임), 상태 점, 승인 표시, 삭제 확인
import { useRef, useState, useEffect } from 'react'
import { sceneStatus } from '../../lib/projectList'
import { STATUS_DOT } from './styles'

export default function SceneCard({ scene, onClick, onDelete }) {
  const { imgStatus, vidStatus, imgResultUrl, vidResultUrl, vidApproved } = scene
  const overallStatus = sceneStatus(imgStatus, vidStatus)
  const dot = STATUS_DOT[overallStatus] ?? STATUS_DOT.idle
  const isVidDone    = vidStatus === 'done'
  const isGenerating = overallStatus === 'generating' || overallStatus === 'loading'
  const [confirm, setConfirm] = useState(false)
  const canDelete = scene.uid !== null  // 씬 1은 삭제 불가

  // 스텝2 이미지 없고 스텝3 비디오만 있을 때 첫 프레임을 캔버스로 추출
  const [vidThumb, setVidThumb] = useState(null)
  const thumbAttempted = useRef(false)
  useEffect(() => {
    if (!vidResultUrl || imgResultUrl) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVidThumb(null)
      thumbAttempted.current = false
      return
    }
    if (thumbAttempted.current) return
    thumbAttempted.current = true
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'metadata'
    video.src = vidResultUrl
    const capture = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 320
        canvas.height = video.videoHeight || 180
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
        setVidThumb(canvas.toDataURL('image/jpeg', 0.75))
      } catch {
        // CORS 등으로 추출 실패 시 video 엘리먼트로 폴백
        setVidThumb('__video__')
      }
    }
    video.addEventListener('seeked', capture, { once: true })
    video.addEventListener('loadedmetadata', () => { video.currentTime = 0.01 }, { once: true })
    video.addEventListener('error', () => setVidThumb('__video__'), { once: true })
    video.load()
  }, [imgResultUrl, vidResultUrl])

  const thumbSrc = imgResultUrl || (vidThumb && vidThumb !== '__video__' ? vidThumb : null)
  const showVideoFallback = !imgResultUrl && vidResultUrl && vidThumb === '__video__'

  return (
    <div className="scene-card-wrap">
      <button
        className={`scene-card${vidApproved ? ' scene-card-approved' : ''}`}
        onClick={confirm ? undefined : onClick}
      >
        {thumbSrc ? (
          <>
            <img
              src={thumbSrc} alt={`씬 ${scene.index}`}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
            {isVidDone && (
              <div style={{
                position: 'absolute', inset: 0,
                background: 'rgba(70,20,150,0.50)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 18, opacity: 0.9, filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.5))' }}>▶</span>
              </div>
            )}
          </>
        ) : showVideoFallback ? (
          <>
            <video
              src={vidResultUrl} muted preload="metadata"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              onLoadedMetadata={e => { e.target.currentTime = 0.01 }}
            />
            <div style={{
              position: 'absolute', inset: 0,
              background: 'rgba(70,20,150,0.50)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: 18, opacity: 0.9, filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.5))' }}>▶</span>
            </div>
          </>
        ) : (
          <div className="scene-card-empty">
            <span style={{
              fontSize: 20,
              opacity: isGenerating ? 0.45 : 0.2,
              animation: isGenerating ? 'sceneIconPulse 1.4s ease-in-out infinite' : 'none',
            }}>🎬</span>
          </div>
        )}

        {vidApproved && (
          <div style={{
            position: 'absolute', top: 4, right: 4, zIndex: 10,
            width: 16, height: 16, borderRadius: '50%',
            background: '#22c55e',
            boxShadow: '0 0 6px rgba(34,197,94,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 'var(--fs-xs)', fontWeight: 900, color: '#fff', lineHeight: 1,
          }}>✓</div>
        )}

        <div className="scene-card-label">
          <span className="scene-label-text">씬 {scene.index}</span>
          <span style={{
            width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
            background: dot.color, boxShadow: dot.glow,
            animation: dot.pulse ? 'sceneDotPulse 1.2s ease-in-out infinite' : 'none',
          }} />
        </div>

        {/* 삭제 확인 오버레이 */}
        {confirm && (
          <div className="scene-confirm-overlay" onClick={e => e.stopPropagation()}>
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--t3)', letterSpacing: '0.04em' }}>씬 삭제?</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                onClick={e => { e.stopPropagation(); setConfirm(false) }}
                style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, padding: '3px 7px', borderRadius: 4,
                  border: '1px solid var(--sep2)', background: 'var(--node-section)',
                  color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit' }}
              >취소</button>
              <button
                onClick={e => { e.stopPropagation(); onDelete(scene.uid) }}
                style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, padding: '3px 7px', borderRadius: 4,
                  border: '1px solid rgba(227,64,84,0.4)', background: 'rgba(227,64,84,0.15)',
                  color: '#E34054', cursor: 'pointer', fontFamily: 'inherit' }}
              >삭제</button>
            </div>
          </div>
        )}
      </button>

      {/* 씬 1 제외 삭제 버튼 */}
      {canDelete && !confirm && (
        <button
          className="scene-delete-btn"
          onClick={e => { e.stopPropagation(); setConfirm(true) }}
          title="씬 삭제"
        >✕</button>
      )}
    </div>
  )
}
