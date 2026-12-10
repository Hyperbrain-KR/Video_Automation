import { useMemo, useRef, useState, useCallback, useEffect } from 'react'
import { useReactFlow } from '@xyflow/react'
import { ownResultUrl } from '../lib/nodeResult'
import { STYLES } from './sceneNav/styles'
import { loadCreditsByProject, saveCreditsByProject } from './sceneNav/storage'
import ProjectSelector from './sceneNav/ProjectSelector'
import SceneCard from './sceneNav/SceneCard'

// ── SceneNavBar ────────────────────────────────────────────────────────────
export default function SceneNavBar({
  nodes, onAddScene, onDeleteScene,
  projects, activeProject, saveState, savedAt,
  isSwitching, pendingProjectId,
  onSwitchProject, onCreateProject, onDeleteProject, onRenameProject, onResetProject,
}) {
  const { fitBounds, getNodes, setNodes } = useReactFlow()
  const scenesRef = useRef()
  const [resetConfirm, setResetConfirm] = useState(false)
  const [creditsByProject, setCreditsByProject] = useState(loadCreditsByProject)

  const totalCredits = useMemo(() =>
    nodes
      .filter(n => n.type === 'higgsfieldNode' && (n.data?.creditsUsed ?? 0) > 0)
      .reduce((sum, n) => sum + (n.data.creditsUsed ?? 0), 0)
  , [nodes])

  // 현재 프로젝트 크레딧이 바뀔 때마다 localStorage에 저장
  useEffect(() => {
    if (!activeProject?.id) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCreditsByProject(prev => {
      const updated = { ...prev, [activeProject.id]: totalCredits }
      saveCreditsByProject(updated)
      return updated
    })
  }, [activeProject?.id, totalCredits])
  // non-passive wheel → 페이지 스크롤 방지 후 씬 영역만 스크롤
  useEffect(() => {
    const el = scenesRef.current
    if (!el) return
    const handler = (e) => {
      if (el.scrollWidth <= el.clientWidth) return
      e.preventDefault()
      el.scrollLeft += e.deltaX !== 0 ? e.deltaX : e.deltaY
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
  }, [])

  const scenes = useMemo(() => {
    return nodes
      .filter(n => n.id === 'bg-s2' || n.id.startsWith('bg-s2-'))
      .sort((a, b) => a.position.y - b.position.y)
      .map((bg, i) => {
        const uid         = bg.id === 'bg-s2' ? null : bg.id.replace('bg-s2-', '')
        const imgNode     = nodes.find(n => n.id === (uid ? `higgsfieldImage-${uid}` : 'higgsfieldImage'))
        const vidNode     = nodes.find(n => n.id === (uid ? `higgsfieldVideo-${uid}` : 'higgsfieldVideo'))
        return {
          index: i + 1,
          uid,
          bgX: bg.position.x,
          bgY: bg.position.y,
          imgStatus:    imgNode?.data?.status    ?? 'idle',
          imgResultUrl: imgNode?.data?.resultUrl ?? null,
          vidStatus:    vidNode?.data?.status    ?? 'idle',
          vidResultUrl: vidNode?.data?.status === 'done' ? ownResultUrl(vidNode.data) : null,
          vidApproved:  vidNode?.data?.approved  ?? false,
        }
      })
  }, [nodes])

  const goToScene = useCallback((scene) => {
    const liveNodes = getNodes()
    const uid = scene.uid
    const imgNode        = liveNodes.find(n => n.id === (uid ? `higgsfieldImage-${uid}`    : 'higgsfieldImage'))
    const vidNode        = liveNodes.find(n => n.id === (uid ? `higgsfieldVideo-${uid}`    : 'higgsfieldVideo'))
    const claudeImgNode  = liveNodes.find(n => n.id === (uid ? `claudeImage-${uid}`        : 'claudeImage'))
    const claudeVidNode  = liveNodes.find(n => n.id === (uid ? `claudeVideo-${uid}`        : 'claudeVideo'))
    const reviewImgPmt   = liveNodes.find(n => n.id === (uid ? `reviewImagePrompt-${uid}` : 'reviewImagePrompt'))
    const reviewVidPmt   = liveNodes.find(n => n.id === (uid ? `reviewVideoPrompt-${uid}` : 'reviewVideoPrompt'))

    // 진행 중인 노드 우선: loading/generating/slow 상태이면 그 노드로 화면 고정
    const IN_PROGRESS = ['loading', 'generating', 'slow']
    const loadingNode = [imgNode, vidNode, claudeImgNode, claudeVidNode].find(n => IN_PROGRESS.includes(n?.data?.status))
    if (loadingNode) {
      const w = loadingNode.measured?.width  ?? 280
      const h = loadingNode.measured?.height ?? 400
      setNodes(nds => nds.map(n => ({ ...n, selected: n.id === loadingNode.id })))
      fitBounds(
        { x: loadingNode.position.x, y: loadingNode.position.y, width: w, height: h },
        { duration: 420, padding: 0.15 },
      )
      return
    }

    // 결과 노드: measured.height에서 결과 섹션 추정 높이를 빼서 yOff 동적 계산
    const resultBounds = (node, resultSectionH, w) => {
      if (!node?.data?.generatedAt) return null
      const totalH = node.measured?.height ?? (resultSectionH + 350)
      const yOff = Math.max(0, totalH - resultSectionH)
      return { ts: node.data.generatedAt, nodeId: node.id, pos: node.position, w, h: resultSectionH, yOff }
    }

    const candidates = [
      resultBounds(imgNode,     530, 280),  // 이미지 결과: 이미지+버튼 ≈ 530px
      resultBounds(vidNode,     560, 280),  // 비디오 결과: 비디오+버튼 ≈ 560px
      reviewImgPmt?.data?.generatedAt ? { ts: reviewImgPmt.data.generatedAt, nodeId: reviewImgPmt.id, pos: reviewImgPmt.position, w: 340, h: 380, yOff: -10 } : null,
      reviewVidPmt?.data?.generatedAt ? { ts: reviewVidPmt.data.generatedAt, nodeId: reviewVidPmt.id, pos: reviewVidPmt.position, w: 340, h: 380, yOff: -10 } : null,
    ].filter(Boolean)

    const latest = candidates.length ? candidates.reduce((a, b) => a.ts >= b.ts ? a : b) : null

    if (latest) {
      const { nodeId, pos, w, h, yOff } = latest
      // 대상 노드를 선택 상태로 만들어 다른 노드 위로 올림
      setNodes(nds => nds.map(n => ({ ...n, selected: n.id === nodeId })))
      fitBounds(
        { x: pos.x - 10, y: pos.y + yOff, width: w, height: h },
        { duration: 420, padding: 0.12 },
      )
    } else {
      fitBounds(
        { x: scene.bgX, y: scene.bgY ?? -30, width: 3120, height: 800 },
        { duration: 420, padding: 0.05 },
      )
    }
  }, [fitBounds, getNodes, setNodes])

  // 키보드 단축키:
  // 1~9, 0           → 씬 1~10
  // Shift+1~9, Shift+0 → 씬 11~20
  // Alt+1~9, Alt+0   → 씬 21~30
  // Shift+Alt+1~9, Shift+Alt+0 → 씬 31~40
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return
      if (!e.code.startsWith('Digit')) return
      if (e.ctrlKey || e.metaKey) return
      const digit = parseInt(e.code.replace('Digit', ''), 10)
      const d = digit === 0 ? 10 : digit
      let idx
      if (e.altKey && e.shiftKey) idx = d + 30
      else if (e.altKey)          idx = d + 20
      else if (e.shiftKey)        idx = d + 10
      else                        idx = d
      const scene = scenes[idx - 1]
      if (scene) goToScene(scene)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [scenes, goToScene])

  return (
    <>
      <style>{STYLES}</style>
      <div className="scene-nav-bar">

        {/* 왼쪽: 프로젝트 선택기 */}
        <ProjectSelector
          projects={projects}
          activeProject={activeProject}
          saveState={saveState}
          savedAt={savedAt}
          totalCredits={totalCredits}
          creditsByProject={creditsByProject}
          isSwitching={isSwitching}
          pendingProjectId={pendingProjectId}
          onSwitch={onSwitchProject}
          onCreate={onCreateProject}
          onDelete={onDeleteProject}
          onRename={onRenameProject}
        />

        {/* 오른쪽: 씬 카드 스크롤 영역 */}
        <div className="scene-nav-scenes-wrap">
        <div ref={scenesRef} className="scene-nav-scenes">
          <div className="scene-nav-inner">
            {scenes.map(scene => (
              <SceneCard key={scene.uid ?? 'scene1'} scene={scene} onClick={() => goToScene(scene)} onDelete={onDeleteScene} />
            ))}

            <button className="scene-add-btn" onClick={onAddScene}>
              <span style={{ fontSize: 16, lineHeight: 1 }}>+</span>
              씬 추가
            </button>
          </div>
        </div>
        </div>

        {/* 오른쪽 끝: 초기화 버튼 */}
        <div style={{
          display: 'flex', alignItems: 'center', padding: '0 10px', flexShrink: 0,
          borderLeft: '1px solid var(--sep)',
        }}>
          <button
            onClick={() => setResetConfirm(true)}
            title="현재 프로젝트 생성 결과 초기화"
            style={{
              background: 'none', border: '1px solid rgba(227,64,84,0.3)',
              borderRadius: 5, padding: '3px 9px', fontSize: 10,
              color: 'rgba(227,64,84,0.65)', cursor: 'pointer', fontFamily: 'inherit',
              whiteSpace: 'nowrap',
            }}
          >
            초기화
          </button>
        </div>

      </div>

      {/* 초기화 확인 모달 */}
      {resetConfirm && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }} onClick={() => setResetConfirm(false)}>
          <div style={{
            background: 'var(--node-bg)', border: '1px solid rgba(227,64,84,0.4)',
            borderRadius: 12, padding: '24px 28px', maxWidth: 360, width: '90%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--t1)', marginBottom: 10 }}>
              생성 결과 초기화
            </div>
            <div style={{ fontSize: 12, color: 'var(--t3)', lineHeight: 1.7, marginBottom: 22 }}>
              <strong style={{ color: 'var(--t2)' }}>「{activeProject?.name ?? '현재 프로젝트'}」</strong>의 모든 Higgsfield 생성 결과(이미지·비디오)를 삭제합니다.<br />
              프롬프트·설정은 유지되며, 이 작업은 되돌릴 수 없습니다.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setResetConfirm(false)}
                style={{
                  background: 'none', border: '1px solid var(--sep)',
                  borderRadius: 6, padding: '6px 16px', fontSize: 12,
                  color: 'var(--t3)', cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                취소
              </button>
              <button
                onClick={() => { onResetProject?.(); setResetConfirm(false) }}
                style={{
                  background: 'rgba(227,64,84,0.15)', border: '1px solid rgba(227,64,84,0.5)',
                  borderRadius: 6, padding: '6px 16px', fontSize: 12,
                  color: '#E34054', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
