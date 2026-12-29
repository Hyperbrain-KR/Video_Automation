// 캐릭터 연출·이미지 연출 입력 노드 (공통 부품은 ./direction)
import { useState, useContext, useCallback, useMemo } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { ProjectContext } from '../lib/ProjectContext'
import { CharactersContext } from '../lib/CharactersContext'
import { AssetsContext } from '../lib/AssetsContext'
import { useMentionEditor } from '../hooks/useMentionEditor'
import { imageFrameItems } from '../lib/frameItems'
import { nodeBase, selectedGlow, useThumbs, useDirectionImage, runLinkedClaude } from './direction/hooks'
import { NodeHeader, SuggestButton, MentionEditorBox, DirectionImageAttach, OutputHandle } from './direction/components'
import SuggestionPanel from './direction/SuggestionPanel'

const BASE = nodeBase(240)

export default function TextInputNode({ id, data, selected }) {
  const { updateNodeData, getNodes, getEdges } = useReactFlow()
  const projectId = useContext(ProjectContext)
  const { characters } = useContext(CharactersContext)
  const { assets } = useContext(AssetsContext)
  const [value, setValue] = useState(data.value ?? data.defaultValue ?? '')
  const [syncedDataValue, setSyncedDataValue] = useState(data.value)
  const [syncedProjectId, setSyncedProjectId] = useState(projectId)
  const [showSuggest, setShowSuggest] = useState(false)

  const handleChange = useCallback((text) => {
    setValue(text)
    updateNodeData(id, { value: text })
  }, [id, updateNodeData])

  // imageDirection 노드일 때만 대응하는 higgsfieldImage 노드의 참조 선택을 읽는다
  const isImgDirNode = id.startsWith('imageDirection')
  const hiStr = useStore(s => {
    if (!isImgDirNode) return ''
    const suffix = id.replace(/^imageDirection/, '')
    const hi = s.nodes.find(n => n.id === `higgsfieldImage${suffix}`)
    if (!hi || hi.type !== 'higgsfieldNode' || hi.data?.type !== 'image') return ''
    return JSON.stringify({
      charIds: hi.data?.selectedCharacterIds ?? [],
      assetIds: hi.data?.selectedAssetIds ?? [],
      noCharRef: hi.data?.noCharRef ?? false,
    })
  })

  const charThumbs = useThumbs(characters, 'char', isImgDirNode)
  const assetThumbs = useThumbs(assets, 'asset', isImgDirNode)

  // 선택된 참조들 → @image1, @image2, ... 순서
  const frameItems = useMemo(
    () => (hiStr ? imageFrameItems(JSON.parse(hiStr), characters, assets, charThumbs, assetThumbs) : []),
    [hiStr, characters, charThumbs, assets, assetThumbs],
  )

  const mention = useMentionEditor({ value, onChange: handleChange, frameItems, resetKey: projectId })

  const isDirectionNode = data.label?.includes('연출')
  const isVideo = data.label?.includes('비디오')

  const styleAnchor = (() => {
    const anchorNode = getNodes().find(n => n.id === 'styleAnchor')
    return isVideo ? anchorNode?.data?.videoAnchor : anchorNode?.data?.imageAnchor
  })()

  // 프로젝트 전환 시 노드 data가 교체되거나 projectId가 바뀌면 로컬 state 동기화
  if (syncedProjectId !== projectId || syncedDataValue !== data.value) {
    setSyncedProjectId(projectId)
    setSyncedDataValue(data.value)
    setValue(data.value ?? data.defaultValue ?? '')
  }

  // 연출 노드만 참고 이미지를 쓴다
  const image = useDirectionImage({ id, projectId, enabled: isDirectionNode, hasDirectionImage: data.hasDirectionImage, directionKey: data.directionKey, updateNodeData })

  return (
    <div style={{ ...BASE, ...selectedGlow(selected) }}>
      <NodeHeader icon="✏️" label={data.label}>
        {isDirectionNode && <SuggestButton active={showSuggest} onClick={() => setShowSuggest(v => !v)} />}
      </NodeHeader>

      <MentionEditorBox
        value={value}
        placeholder={data.placeholder ?? '내용을 입력하세요...'}
        mention={mention}
        onKeyDown={e => runLinkedClaude(e, id, getNodes, getEdges)}
      />

      {isDirectionNode && showSuggest && (
        <SuggestionPanel
          nodeId={id}
          data={data}
          updateNodeData={updateNodeData}
          isVideo={isVideo}
          onApply={handleChange}
          onClose={() => setShowSuggest(false)}
          projectId={projectId}
          styleAnchor={styleAnchor}
          directionImage={image.meta}
        />
      )}

      {isDirectionNode && <DirectionImageAttach image={image} />}

      <OutputHandle />
    </div>
  )
}
