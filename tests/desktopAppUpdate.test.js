import { describe, it, expect } from 'vitest'
import { compareVersions, guessLegacyVersion, pickInstaller } from '../src/lib/desktopAppUpdate'

describe('compareVersions', () => {
  it('버전을 숫자로 비교한다', () => {
    expect(compareVersions('1.2.0', '1.1.0')).toBe(1)
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1)
    expect(compareVersions('v1.2.0', '1.2.0')).toBe(0)
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1)
  })
})

describe('guessLegacyVersion', () => {
  it('기능 목록으로 예전 앱 버전을 구분한다', () => {
    expect(guessLegacyVersion(undefined)).toBe('1.0.0')
    expect(guessLegacyVersion(['login', 'download'])).toBe('1.1.0')
  })
})

describe('pickInstaller', () => {
  const assets = [
    { name: 'Canvas-1.2.0-mac.dmg.blockmap', browser_download_url: 'b' },
    { name: 'Canvas-1.2.0-mac.dmg', browser_download_url: 'dmg' },
    { name: 'Canvas-1.2.0-windows-setup.exe', browser_download_url: 'exe' },
    { name: 'latest.yml', browser_download_url: 'y' },
  ]
  it('운영체제에 맞는 설치 파일을 고른다', () => {
    expect(pickInstaller(assets, 'darwin')).toBe('dmg')
    expect(pickInstaller(assets, 'win32')).toBe('exe')
    expect(pickInstaller([], 'darwin')).toBeNull()
  })
})
