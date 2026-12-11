import { useState, useCallback, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { ProjectConflictError, sameVersion } from '../lib/projectVersion'

const KEY_ACTIVE = 'canvas-active-project'
const genId = () => `proj_${Date.now()}`

export function getActiveProjectId() {
  return localStorage.getItem(KEY_ACTIVE) || null
}

// 더 이상 사용 안 함 — 데이터는 Supabase에서 비동기 로드
export function loadSavedProject() { return null }

export function useProjects(user) {
  const [projects, setProjects] = useState([])
  const [activeId, setActiveId] = useState(() => localStorage.getItem(KEY_ACTIVE))
  const [loading, setLoading] = useState(true)
  // 이 창이 마지막으로 불러오거나 저장한 버전(updated_at) — 다른 창이 그 뒤에 저장했는지 알기 위함
  const versionsRef = useRef(new Map())

  const _setActive = (id) => {
    if (id) localStorage.setItem(KEY_ACTIVE, id)
    else localStorage.removeItem(KEY_ACTIVE)
    setActiveId(id)
  }

  useEffect(() => {
    if (!user) return
    supabase.from('projects')
      .select('id, name, updated_at')
      .order('updated_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) console.error('[projects] 로드 실패:', error)
        if (data) setProjects(data.map(p => ({ id: p.id, name: p.name, updatedAt: p.updated_at })))
        setLoading(false)
      })
      .catch(err => {
        console.error('[projects] 쿼리 실패:', err)
        setLoading(false)
      })
  }, [user])

  const loadProject = useCallback(async (id) => {
    if (!id) return null
    const { data, error } = await supabase.from('projects')
      .select('nodes, edges, characters, defaults, updated_at')
      .eq('id', id)
      .single()
    if (error) { console.error('[loadProject]', error); return null }
    versionsRef.current.set(id, data.updated_at)
    return data
  }, [])

  const saveProjectDefaults = useCallback(async (id, defaults) => {
    if (!id || !user) return
    const { error } = await supabase.from('projects').update({ defaults }).eq('id', id)
    if (error) console.error('[saveProjectDefaults]', error)
  }, [user])

  // 같은 프로젝트 저장은 순서대로 — 앞 저장이 끝나기 전에 뒤 저장이 옛 버전으로 확인해 충돌로 오인하지 않게
  const saveQueueRef = useRef(new Map())

  // force: 다른 창이 먼저 저장했더라도 이 화면 내용으로 덮어쓴다 (사용자가 고른 경우만)
  const saveNow = useCallback(async (id, nodes, edges, characters, { force = false } = {}) => {
    const now = new Date().toISOString()
    const base = versionsRef.current.get(id)
    if (base && !force) {
      // 이 창이 아는 버전일 때만 저장 — 그사이 다른 창이 저장했으면 0행이 바뀐다
      const { data, error } = await supabase.from('projects')
        .update({ nodes, edges, characters, updated_at: now })
        .eq('id', id).eq('updated_at', base)
        .select('id')
      if (error) { console.error('[saveProject]', error); throw error }
      if (!data?.length) throw new ProjectConflictError(id)
    } else {
      const { error } = await supabase.from('projects').upsert({
        id, user_id: user.id, nodes, edges, characters, updated_at: now,
      })
      if (error) { console.error('[saveProject]', error); throw error }
    }
    versionsRef.current.set(id, now)
    setProjects(prev => prev.map(p =>
      p.id === id ? { ...p, updatedAt: now } : p
    ))
  }, [user])

  const saveProject = useCallback((id, nodes, edges, characters, opts) => {
    if (!id || !user) return Promise.resolve()
    const prev = saveQueueRef.current.get(id) ?? Promise.resolve()
    const run = prev.catch(() => {}).then(() => saveNow(id, nodes, edges, characters, opts))
    saveQueueRef.current.set(id, run)
    return run
  }, [user, saveNow])

  const createProject = useCallback(async (name, nodes, edges, characters) => {
    if (!user) return null
    const id = genId()
    const now = new Date().toISOString()
    const { error } = await supabase.from('projects').insert({
      id, user_id: user.id, name, nodes, edges, characters, updated_at: now,
    })
    if (error) { console.error('[createProject]', error); return null }
    versionsRef.current.set(id, now)
    setProjects(prev => [{ id, name, updatedAt: new Date().toISOString() }, ...prev])
    // _setActive는 호출자가 직접 처리 (레이스 컨디션 방지)
    return id
  }, [user])

  const setActiveProjectId = useCallback((id) => _setActive(id), [])

  const switchProject = useCallback(async (id) => {
    const data = await loadProject(id)
    if (data) _setActive(id)
    return data
  }, [loadProject])

  const deleteProject = useCallback(async (id) => {
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) console.error('[deleteProject]', error)
    const list = projects.filter(p => p.id !== id)
    setProjects(list)
    return list
  }, [projects])

  const renameProject = useCallback(async (id, name) => {
    await supabase.from('projects').update({ name }).eq('id', id)
    setProjects(prev => prev.map(p => p.id === id ? { ...p, name } : p))
  }, [])

  // 다른 창이 이 창 이후에 저장했는지 (서버 버전 ≠ 이 창이 아는 버전)
  const isChangedElsewhere = useCallback(async (id) => {
    const known = versionsRef.current.get(id)
    if (!id || !known) return false
    const { data, error } = await supabase.from('projects').select('updated_at').eq('id', id).maybeSingle()
    if (error || !data) return false
    return !sameVersion(data.updated_at, known)
  }, [])

  const activeProject = projects.find(p => p.id === activeId) ?? null

  return {
    projects, activeId, activeProject, loading,
    loadProject, saveProject, saveProjectDefaults, createProject, setActiveProjectId, switchProject, deleteProject, renameProject,
    isChangedElsewhere,
  }
}
