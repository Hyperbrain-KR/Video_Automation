// Higgsfield 생성 노드: 저장된 노드 종류(higgsfieldNode)는 그대로 두고, data.type 으로 이미지/비디오 노드를 고른다.
// (한 노드의 type 은 바뀌지 않으므로 두 컴포넌트가 서로 전환되는 일은 없다)
import ImageGenNode from './higgsfield/ImageGenNode'
import VideoGenNode from './higgsfield/VideoGenNode'

export default function HiggsfieldNode(props) {
  return props.data.type === 'video' ? <VideoGenNode {...props} /> : <ImageGenNode {...props} />
}
