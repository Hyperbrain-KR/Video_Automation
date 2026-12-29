// 상단 바(프로젝트 선택기·씬 카드) 스타일과 표시용 작은 도우미

export const STATUS_DOT = {
  done:       { color: '#22c55e', glow: '0 0 6px #22c55e', pulse: false },
  generating: { color: '#F59E0B', glow: '0 0 6px #F59E0B', pulse: true },
  loading:    { color: '#F59E0B', glow: '0 0 6px #F59E0B', pulse: true },
  error:      { color: '#E34054', glow: '0 0 6px #E34054', pulse: false },
  auth_error: { color: '#E34054', glow: '0 0 6px #E34054', pulse: false },
  idle:       { color: 'rgba(180,180,200,0.5)', glow: 'none', pulse: false },
}

export const fmtTime = (d) => d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
export const fmtDate = (iso) => {
  const d = new Date(iso)
  return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })
}

export const STYLES = `
  @keyframes spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  @keyframes sceneDotPulse {
    0%, 100% { opacity: 1;    transform: scale(1);    }
    50%       { opacity: 0.35; transform: scale(0.65); }
  }
  @keyframes sceneIconPulse {
    0%, 100% { opacity: 0.4; }
    50%       { opacity: 0.15; }
  }

  /* ─────────────────────────────────────────────────────
     상단 바 레이아웃
     bar = flex row; left = project area; right = scrollable scenes
     overflow: visible on bar → cards drop below freely
     overflow-x: clip on scenes area → horizontal clip only
  ───────────────────────────────────────────────────── */
  .scene-nav-bar {
    height: 72px;
    flex-shrink: 0;
    display: flex;
    align-items: stretch;
    position: relative;
    z-index: 10;
    overflow: visible;
    backdrop-filter: blur(28px) saturate(190%);
    -webkit-backdrop-filter: blur(28px) saturate(190%);
  }

  [data-theme="dark"] .scene-nav-bar {
    background: rgba(8, 13, 28, 0.85);
    border-bottom: 1px solid rgba(255,255,255,0.07);
    box-shadow: 0 2px 20px rgba(0,0,0,0.45), inset 0 -1px 0 rgba(255,255,255,0.03);
  }

  [data-theme="light"] .scene-nav-bar {
    background: rgba(238, 244, 255, 0.92);
    border-bottom: 1px solid rgba(0,0,0,0.07);
    box-shadow: 0 2px 20px rgba(0,0,0,0.07), inset 0 1px 0 rgba(255,255,255,0.95);
  }

  /* ── 왼쪽 프로젝트 영역 ── */
  .scene-nav-left {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    padding: 0 14px;
    min-width: 160px;
    position: relative;
  }
  [data-theme="dark"]  .scene-nav-left { border-right: 1px solid rgba(255,255,255,0.07); }
  [data-theme="light"] .scene-nav-left { border-right: 1px solid rgba(0,0,0,0.07); }

  /* ── 오른쪽 씬 스크롤 래퍼 (flex 아이템, 72px) ── */
  .scene-nav-scenes-wrap {
    flex: 1;
    position: relative;
    overflow: visible;
  }

  /* ── 실제 스크롤 컨테이너 (absolute, 96px = 72px 보이는 영역 + 24px 카드 확장 여유) ── */
  .scene-nav-scenes {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 96px;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }
  .scene-nav-scenes::-webkit-scrollbar { display: none; }

  /* 씬 내부 행 */
  .scene-nav-inner {
    display: flex;
    align-items: flex-start;
    padding-top: 6px;
    padding-inline: 14px;
    gap: 7px;
    width: max-content;
    min-height: 100%;
  }

  /* ── 씬 카드 래퍼: flex 레이아웃 담당 ── */
  .scene-card-wrap {
    flex-shrink: 0;
    width: 94px;
    height: 54px;
    position: relative;
    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .scene-card-wrap:hover { width: 110px; }

  /* ── 씬 카드: absolute → 아래로 overflow ── */
  .scene-card {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 54px;
    border-radius: 9px;
    cursor: pointer;
    padding: 0;
    overflow: hidden;
    z-index: 1;
    transition:
      height       0.24s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow   0.22s ease,
      border-color 0.15s ease;
  }
  .scene-card-wrap:hover .scene-card { height: 80px; z-index: 20; }

  [data-theme="dark"] .scene-card {
    background: rgba(255,255,255,0.07);
    border: 1px solid rgba(255,255,255,0.12);
    box-shadow: 0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.09);
  }
  [data-theme="dark"] .scene-card-wrap:hover .scene-card {
    border-color: rgba(41,217,217,0.55);
    box-shadow: 0 12px 32px rgba(0,0,0,0.55), 0 0 0 1px rgba(41,217,217,0.3), inset 0 1px 0 rgba(255,255,255,0.14);
  }
  [data-theme="light"] .scene-card {
    background: rgba(255,255,255,0.88);
    border: 1px solid rgba(0,0,0,0.09);
    box-shadow: 0 2px 10px rgba(0,0,0,0.09), inset 0 1px 0 rgba(255,255,255,1);
  }
  [data-theme="light"] .scene-card-wrap:hover .scene-card {
    border-color: rgba(41,217,217,0.6);
    box-shadow: 0 12px 32px rgba(0,0,0,0.16), 0 0 0 1px rgba(41,217,217,0.35);
  }

  [data-theme="dark"] .scene-card-approved {
    border-color: rgba(34,197,94,0.7) !important;
    box-shadow: 0 0 0 1px rgba(34,197,94,0.35), 0 0 10px rgba(34,197,94,0.2), 0 2px 8px rgba(0,0,0,0.35) !important;
  }
  [data-theme="light"] .scene-card-approved {
    border-color: rgba(34,197,94,0.8) !important;
    box-shadow: 0 0 0 1px rgba(34,197,94,0.3), 0 0 8px rgba(34,197,94,0.15), 0 2px 10px rgba(0,0,0,0.09) !important;
  }

  .scene-card-empty {
    width: 100%; height: 100%;
    display: flex; align-items: center; justify-content: center;
  }
  [data-theme="dark"]  .scene-card-empty { background: rgba(20, 28, 50, 0.7); }
  [data-theme="light"] .scene-card-empty { background: rgba(215, 224, 245, 0.6); }

  .scene-card-label {
    position: absolute;
    bottom: 0; left: 0; right: 0;
    padding: 3px 6px 4px;
    display: flex; align-items: center; justify-content: space-between;
  }
  [data-theme="dark"]  .scene-card-label { background: linear-gradient(to top, rgba(0,0,0,0.76) 0%, transparent 100%); }
  [data-theme="light"] .scene-card-label { background: rgba(220,228,248,0.92); border-top: 1px solid rgba(0,0,0,0.06); }

  .scene-label-text { font-size: var(--fs-xs); font-weight: 800; letter-spacing: 0.04em; line-height: 1; }
  [data-theme="dark"]  .scene-label-text { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
  [data-theme="light"] .scene-label-text { color: rgba(20,30,70,0.82); }

  /* ── 씬 삭제 버튼 ── */
  .scene-delete-btn {
    position: absolute; top: 4px; right: 4px; z-index: 30;
    width: 18px; height: 18px; border-radius: 50%;
    border: none; cursor: pointer; font-size: var(--fs-xs); line-height: 1;
    display: flex; align-items: center; justify-content: center;
    opacity: 0; transition: opacity 0.15s, transform 0.15s;
    pointer-events: none;
    background: rgba(227,64,84,0.85);
    color: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,0.4);
  }
  .scene-card-wrap:hover .scene-delete-btn {
    opacity: 1; pointer-events: auto;
  }
  .scene-delete-btn:hover { transform: scale(1.15); background: #E34054; }

  /* ── 씬 삭제 확인 오버레이 ── */
  .scene-confirm-overlay {
    position: absolute; inset: 0; z-index: 25; border-radius: 8px;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 5px;
    backdrop-filter: blur(4px);
  }
  [data-theme="dark"]  .scene-confirm-overlay { background: rgba(10,15,30,0.88); }
  [data-theme="light"] .scene-confirm-overlay { background: rgba(220,228,248,0.92); }

  /* ── + 씬 추가 버튼 ── */
  .scene-add-btn {
    flex-shrink: 0;
    height: 54px; padding-inline: 16px;
    border-radius: 9px; cursor: pointer;
    font-family: inherit; font-size: var(--fs-md); font-weight: 700;
    letter-spacing: 0.03em; color: #29D9D9;
    display: flex; align-items: center; gap: 5px;
    transition:
      height       0.24s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow   0.18s ease,
      background   0.15s ease,
      border-color 0.15s ease;
  }
  .scene-add-btn:hover { height: 80px; }
  [data-theme="dark"] .scene-add-btn {
    border: 1.5px dashed rgba(41,217,217,0.38);
    background: rgba(41,217,217,0.06);
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  }
  [data-theme="dark"] .scene-add-btn:hover {
    background: rgba(41,217,217,0.12); border-color: rgba(41,217,217,0.7);
    box-shadow: 0 8px 20px rgba(41,217,217,0.12), 0 0 0 1px rgba(41,217,217,0.2);
  }
  [data-theme="light"] .scene-add-btn {
    border: 1.5px dashed rgba(41,217,217,0.55);
    background: rgba(255,255,255,0.82);
    box-shadow: 0 2px 8px rgba(0,0,0,0.07), inset 0 1px 0 rgba(255,255,255,1);
  }
  [data-theme="light"] .scene-add-btn:hover {
    background: rgba(41,217,217,0.08); border-color: rgba(41,217,217,0.8);
    box-shadow: 0 8px 20px rgba(41,217,217,0.1), 0 0 0 1px rgba(41,217,217,0.25);
  }

  /* ── 프로젝트 드롭다운 ── */
  .proj-trigger {
    display: flex; align-items: center; gap: 6px;
    background: none; border: none; cursor: pointer;
    padding: 4px 6px; border-radius: 6px;
    font-family: inherit;
    width: 100%;
    transition: background 0.12s;
  }
  .proj-trigger:hover { background: rgba(255,255,255,0.06); }
  [data-theme="light"] .proj-trigger:hover { background: rgba(0,0,0,0.04); }

  .proj-dropdown {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 240px;
    max-height: 440px;
    overflow-y: auto;
    overflow-x: hidden;
    border-radius: 10px;
    z-index: 200;
    box-shadow: 0 16px 40px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06);
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.12) transparent;
  }
  [data-theme="dark"]  .proj-dropdown { background: rgba(14, 20, 40, 0.96); border: 1px solid rgba(255,255,255,0.09); }
  [data-theme="light"] .proj-dropdown { background: rgba(240, 245, 255, 0.97); border: 1px solid rgba(0,0,0,0.09); }

  .proj-item {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 12px;
    cursor: pointer;
    border: none; background: none; width: 100%;
    font-family: inherit; text-align: left;
    transition: background 0.1s;
  }
  .proj-item:hover { background: rgba(41,217,217,0.07); }
  .proj-item.active { background: rgba(41,217,217,0.09); }

  .proj-sep { height: 1px; margin: 4px 10px; }
  [data-theme="dark"]  .proj-sep { background: rgba(255,255,255,0.07); }
  [data-theme="light"] .proj-sep { background: rgba(0,0,0,0.07); }

  .proj-new-btn {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 12px;
    width: 100%; border: none; background: none;
    cursor: pointer; font-family: inherit; text-align: left;
    font-size: var(--fs-md); font-weight: 700; color: #29D9D9;
    transition: background 0.1s;
  }
  .proj-new-btn:hover { background: rgba(41,217,217,0.07); }

  /* ── 날짜 그룹 헤더 ── */
  .proj-date-header {
    display: flex; align-items: center; gap: 6px;
    padding: 8px 12px 3px;
    font-size: var(--fs-xs); font-weight: 800; letter-spacing: 0.07em;
    text-transform: uppercase; pointer-events: none;
  }
  [data-theme="dark"]  .proj-date-header { color: rgba(255,255,255,0.5); }
  [data-theme="light"] .proj-date-header { color: rgba(0,0,0,0.55); }
  .proj-date-header::after {
    content: ''; flex: 1; height: 1px;
  }
  [data-theme="dark"]  .proj-date-header::after { background: rgba(255,255,255,0.07); }
  [data-theme="light"] .proj-date-header::after { background: rgba(0,0,0,0.07); }

  /* ── 폴더 행 ── */
  .proj-folder-row {
    display: flex; align-items: center; gap: 5px;
    padding: 5px 10px 5px 12px;
    cursor: pointer; transition: background 0.1s;
    border: none; background: none; width: 100%; font-family: inherit; text-align: left;
  }
  .proj-folder-row:hover { background: rgba(41,217,217,0.07); }

  /* ── 폴더 / 프로젝트 액션 버튼 (hover 시에만 표시) ── */
  .proj-row-wrap { display: flex; align-items: center; }
  .proj-row-actions { display: none; align-items: center; flex-shrink: 0; }
  .proj-row-wrap:hover .proj-row-actions { display: flex; }
  .proj-row-wrap:hover .proj-folder-row { background: rgba(41,217,217,0.07); }

  /* ── 폴더 이동 피커 ── */
  .proj-move-picker {
    margin: 0 10px 4px;
    border-radius: 7px; padding: 5px 0;
  }
  [data-theme="dark"]  .proj-move-picker { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); }
  [data-theme="light"] .proj-move-picker { background: rgba(0,0,0,0.03); border: 1px solid rgba(0,0,0,0.07); }

  .proj-move-opt {
    display: flex; align-items: center; gap: 6px;
    padding: 5px 10px; cursor: pointer;
    font-size: var(--fs-sm); color: var(--t2);
    border: none; background: none; width: 100%; font-family: inherit; text-align: left;
    transition: background 0.1s;
  }
  .proj-move-opt:hover { background: rgba(41,217,217,0.09); }
`
