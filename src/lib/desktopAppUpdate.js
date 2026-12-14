// 데스크톱 앱 새 버전 알림.
// 앱 껍데기 자체는 웹 배포로 바뀌지 않으므로, 웹 화면이 앱 버전을 보고 새 설치 파일을 안내한다.
// (1.0.0·1.1.0 처럼 자동 업데이트 기능이 없는 앱에도 알림이 뜬다)
export const DESKTOP_RELEASES = { owner: 'Hyperbrain-KR', repo: 'canvas-desktop-releases' }
const LATEST_API = `https://api.github.com/repos/${DESKTOP_RELEASES.owner}/${DESKTOP_RELEASES.repo}/releases/latest`
const CACHE_KEY = 'canvas-desktop-latest'
const CACHE_MS = 60 * 60 * 1000

const desktop = () => (typeof window !== 'undefined' ? window.canvasDesktop : undefined)

export function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0)
  const pb = String(b).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return Math.sign(d)
  }
  return 0
}

// 앱 버전 알아내기: 1.2.0 부터는 앱이 직접 알려 주고, 그 전 앱은 열어 준 기능으로 구분한다
export function guessLegacyVersion(features) {
  if (!features) return '1.0.0'
  if (features.includes('download')) return '1.1.0'
  return '1.0.0'
}

export function pickInstaller(assets, platform) {
  const ext = platform === 'win32' ? '.exe' : '.dmg'
  return (assets ?? []).find(a => a.name?.toLowerCase().endsWith(ext))?.browser_download_url ?? null
}

const guessPlatform = () => (/Windows/i.test(navigator.userAgent) ? 'win32' : 'darwin')

export async function getDesktopAppInfo() {
  const d = desktop()
  if (!d) return null
  if (d.features?.includes('update') && d.getInfo) {
    try { return { ...(await d.getInfo()), canUpdate: true } } catch { /* 아래로 */ }
  }
  return { version: guessLegacyVersion(d.features), platform: guessPlatform(), canUpdate: false }
}

async function fetchLatestRelease() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.release
  } catch { /* 무시 */ }
  const res = await fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) return null
  const j = await res.json()
  const release = { version: String(j.tag_name ?? '').replace(/^v/, ''), assets: (j.assets ?? []).map(a => ({ name: a.name, browser_download_url: a.browser_download_url })) }
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), release })) } catch { /* 무시 */ }
  return release
}

// 안내할 새 버전: { version, url } 또는 null
export async function findDesktopUpdate(info) {
  if (!info) return null
  // 자동 업데이트가 되는 윈도우 앱은 앱이 알아서 받아 두므로 '받기' 안내를 하지 않는다
  if (info.canUpdate && info.platform === 'win32') return null
  const latest = await fetchLatestRelease().catch(() => null)
  if (!latest?.version || compareVersions(latest.version, info.version) <= 0) return null
  const url = pickInstaller(latest.assets, info.platform)
  return url ? { version: latest.version, url } : null
}

export function startInstallerDownload(info, url) {
  const d = desktop()
  // 1.2.0 이상: 앱이 받아서 열어 준다 (진행 상황은 다운로드 알림에)
  if (info?.canUpdate && d?.downloadUpdate) return d.downloadUpdate(url)
  // 예전 앱: 기본 브라우저로 받는다
  window.open(url, '_blank')
}

export const installReadyUpdate = () => desktop()?.installUpdate?.()
export const onDesktopUpdateEvent = cb => desktop()?.onUpdateEvent?.(cb) ?? (() => {})
