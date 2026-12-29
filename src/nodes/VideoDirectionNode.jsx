// 비디오 연출 입력 노드 — 연출 + 한/영 대사 + 참고 이미지 (공통 부품은 ./direction)
import { useState, useRef, useEffect, useContext, useCallback, useMemo } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { ProjectContext } from '../lib/ProjectContext'
import { CharactersContext } from '../lib/CharactersContext'
import { AssetsContext } from '../lib/AssetsContext'
import { useMentionEditor } from '../hooks/useMentionEditor'
import { videoFrameItems } from '../lib/frameItems'
import { nodeBase, selectedGlow, useThumbs, useDirectionImage, runLinkedClaude } from './direction/hooks'
import { NodeHeader, SuggestButton, MentionEditorBox, DirectionImageAttach, OutputHandle } from './direction/components'
import SuggestionPanel from './direction/SuggestionPanel'

const BASE = nodeBase(260)

// ── 대사 입력 필드 ────────────────────────────────────────────────────────
function DialogueInput({ label, value, onChange, placeholder }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [value])

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{
        fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.07em',
        textTransform: 'uppercase', color: value ? 'var(--t2)' : 'var(--t3)', marginBottom: 4,
        transition: 'color 0.15s',
      }}>
        {label}
        {value ? (
          <span style={{ marginLeft: 5, fontSize: 7, color: '#4ade80', lineHeight: 1 }}>●</span>
        ) : (
          <span style={{
            marginLeft: 5, fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--t3)',
            background: 'var(--node-section)', border: '1px solid var(--sep)',
            borderRadius: 3, padding: '1px 4px',
          }}>선택</span>
        )}
      </div>
      <textarea
        ref={ref}
        className="nopan nodrag nowheel"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={1}
        style={{
          width: '100%',
          background: 'var(--node-input)',
          border: `1px solid ${value ? 'rgba(41,217,217,0.35)' : 'var(--sep)'}`,
          borderRadius: 6,
          padding: '6px 9px',
          fontSize: 'var(--fs-sm)',
          fontFamily: 'inherit',
          outline: 'none',
          color: 'var(--t2)',
          lineHeight: 1.5,
          boxSizing: 'border-box',
          resize: 'none',
          overflow: 'hidden',
          transition: 'border-color 0.15s',
        }}
      />
    </div>
  )
}

// ── 메인 노드 ─────────────────────────────────────────────────────────────

export default function VideoDirectionNode({ id, data, selected }) {
  const { updateNodeData, getNodes, getEdges } = useReactFlow()
  const projectId = useContext(ProjectContext)
  const { characters } = useContext(CharactersContext)
  const { assets } = useContext(AssetsContext)

  const [value, setValue] = useState(data.value ?? data.defaultValue ?? '')
  const [syncedDataValue, setSyncedDataValue] = useState(data.value)
  const [syncedProjectId, setSyncedProjectId] = useState(projectId)
  const [koreanDialogue, setKoreanDialogue] = useState(data.koreanDialogue ?? '')
  const [syncedKorean, setSyncedKorean] = useState(data.koreanDialogue)
  const [englishDialogue, setEnglishDialogue] = useState(data.englishDialogue ?? '')
  const [syncedEnglish, setSyncedEnglish] = useState(data.englishDialogue)
  const [showSuggest, setShowSuggest] = useState(false)

  const handleChange = useCallback((text) => {
    setValue(text)
    updateNodeData(id, { value: text })
  }, [id, updateNodeData])

  const charThumbs = useThumbs(characters, 'char')
  const assetThumbs = useThumbs(assets, 'asset')

  // 대응하는 HiggsfieldVideo 노드 데이터 감지 (ID 패턴 기반: vidDirection[-x] → higgsfieldVideo[-x])
  const hvStr = useStore(s => {
    const suffix = id.replace(/^vidDirection/, '')
    const hv = s.nodes.find(n => n.id === `higgsfieldVideo${suffix}`)
    if (!hv || hv.type !== 'higgsfieldNode' || hv.data?.type !== 'video') return ''
    const imgEdge = s.edges.find(e => e.target === hv.id && e.targetHandle === 'image')
    const s02 = imgEdge ? s.nodes.find(n => n.id === imgEdge.source) : null
    const step02Url = (s02?.type === 'higgsfieldNode' && s02?.data?.type === 'image')
      ? (s02.data.resultUrl ?? '') : ''
    return JSON.stringify({
      videoModel: hv.data?.videoModel ?? 'kling3_0',
      seedanceMediaRoles: hv.data?.seedanceMediaRoles ?? {},
      wanFrameMode: hv.data?.wanFrameMode ?? 'frame',
      wanRefRoles: hv.data?.wanRefRoles ?? {},
      step02Url,
    })
  })

  const frameItems = useMemo(
    () => (hvStr ? videoFrameItems(JSON.parse(hvStr), characters, assets, charThumbs, assetThumbs) : []),
    [hvStr, characters, charThumbs, assets, assetThumbs],
  )

  const mention = useMentionEditor({ value, onChange: handleChange, frameItems, resetKey: projectId })

  const styleAnchor = getNodes().find(n => n.id === 'styleAnchor')?.data?.videoAnchor

  // 프로젝트 전환 시 node data 교체 또는 projectId 변경 → 로컬 state 동기화
  if (syncedProjectId !== projectId || syncedDataValue !== data.value) {
    setSyncedProjectId(projectId)
    setSyncedDataValue(data.value)
    setValue(data.value ?? data.defaultValue ?? '')
  }
  if (syncedKorean !== data.koreanDialogue) {
    setSyncedKorean(data.koreanDialogue)
    setKoreanDialogue(data.koreanDialogue ?? '')
  }
  if (syncedEnglish !== data.englishDialogue) {
    setSyncedEnglish(data.englishDialogue)
    setEnglishDialogue(data.englishDialogue ?? '')
  }

  const image = useDirectionImage({ id, projectId, hasDirectionImage: data.hasDirectionImage, directionKey: data.directionKey, updateNodeData })

  return (
    <div style={{ ...BASE, ...selectedGlow(selected) }}>
      <NodeHeader icon="🎬" label={data.label}>
        <SuggestButton active={showSuggest} onClick={() => setShowSuggest(v => !v)} />
      </NodeHeader>

      <MentionEditorBox
        value={value}
        placeholder={data.placeholder ?? '원하는 영상 연출을 설명해주세요.\n예) 카메라가 천천히 줌인하며...'}
        mention={mention}
        onKeyDown={e => runLinkedClaude(e, id, getNodes, getEdges)}
      />

      {showSuggest && (
        <SuggestionPanel
          nodeId={id}
          data={data}
          updateNodeData={updateNodeData}
          isVideo
          onApply={handleChange}
          onClose={() => setShowSuggest(false)}
          projectId={projectId}
          styleAnchor={styleAnchor}
          directionImage={image.meta}
        />
      )}

      {/* 구분선 + 대사 섹션 */}
      <div style={{ margin: '10px 0 6px', borderTop: '1px solid var(--sep)', paddingTop: 8 }}>
        <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--t3)' }}>
          대사
        </div>
      </div>

      <DialogueInput
        label="Korean Dialogue"
        value={koreanDialogue}
        placeholder={"한 명: 안녕하세요, 오늘 날씨가 참 좋네요.\n여러 명:\nA: 오늘 어디 가?\nB: 카페 갈건데, 같이 갈래?"}
        onChange={v => { setKoreanDialogue(v); updateNodeData(id, { koreanDialogue: v }) }}
      />
      <DialogueInput
        label="English Dialogue"
        value={englishDialogue}
        placeholder={"Single: Hello, the weather is so nice today.\nMultiple:\nA: Where are you going?\nB: To a cafe, wanna join?"}
        onChange={v => { setEnglishDialogue(v); updateNodeData(id, { englishDialogue: v }) }}
      />

      <DirectionImageAttach image={image} compact />

      <OutputHandle />
    </div>
  )
}
