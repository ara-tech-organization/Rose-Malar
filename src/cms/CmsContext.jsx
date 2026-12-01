import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, decodeContent, encodeContent, getToken, WS_URL } from './api'
import { focusItem, setOverrides, startDom } from './dom'
import { resolveList } from './lists'
import './cms.css'

const EMPTY = { texts: {}, links: {}, images: {}, lists: {} }
const CACHE = 'rm_content_cache'
const Ctx = createContext(null)

// The dashboard's phone preview and page scanner run in read-only frames.
const isReadonlyFrame = () => ['rm-preview', 'rm-scan'].includes(window.name) || /[?&]cms-(preview|scan)\b/.test(window.location.search)

function loadCache() {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(CACHE)) }
  } catch {
    return EMPTY
  }
}

export function CmsProvider({ children }) {
  const { pathname } = useLocation()
  const [saved, setSaved] = useState(loadCache)
  const [draft, setDraft] = useState(null)
  const [live, setLive] = useState(false)
  const [preview, setPreview] = useState(null) // draft pushed from the dashboard editor into a preview frame
  const [authed, setAuthed] = useState(() => !!getToken())
  const [readonly] = useState(isReadonlyFrame)

  const refresh = useCallback(async () => {
    try {
      const c = decodeContent(await api('/content'))
      setSaved(c)
      localStorage.setItem(CACHE, JSON.stringify(c))
      return c
    } catch {
      return null // the site keeps working with its built-in content
    }
  }, [])

  useEffect(() => {
    // initial fetch from the server; state is set once the response arrives
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
  }, [refresh])

  useEffect(() => {
    const onAuth = () => {
      setAuthed(!!getToken())
    }
    window.addEventListener('rm-auth-expired', onAuth)
    window.addEventListener('rm-auth-changed', onAuth)
    window.addEventListener('storage', onAuth)
    return () => {
      window.removeEventListener('rm-auth-expired', onAuth)
      window.removeEventListener('rm-auth-changed', onAuth)
      window.removeEventListener('storage', onAuth)
    }
  }, [])

  // Live updates: the server pushes every saved change, so open pages update without a reload.
  useEffect(() => {
    let ws
    let timer
    let tries = 0
    let closed = false
    const connect = () => {
      try {
        ws = new WebSocket(WS_URL)
      } catch {
        return
      }
      ws.onopen = () => {
        if (tries > 0) refresh() // catch up on anything missed while offline
        tries = 0
        setLive(true)
      }
      ws.onmessage = (e) => {
        let m
        try {
          m = JSON.parse(e.data)
        } catch {
          return
        }
        if (m.type === 'content') {
          const c = decodeContent(m.content)
          setSaved(c)
          setPreview(null)
          try {
            localStorage.setItem(CACHE, JSON.stringify(c))
          } catch {
            /* storage full or blocked */
          }
        }
        window.dispatchEvent(new CustomEvent('rm-ws', { detail: m }))
      }
      ws.onclose = () => {
        if (closed) return
        setLive(false)
        tries += 1
        timer = setTimeout(connect, Math.min(1000 * 2 ** tries, 15000))
      }
    }
    connect()
    return () => {
      closed = true
      clearTimeout(timer)
      ws?.close()
    }
  }, [refresh])

  // The dashboard's content editor shows unsaved typing in its preview frame through this message.
  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin) return
      if (e.data?.type === 'rm-preview') setPreview(e.data.content)
      if (e.data?.type === 'rm-focus') focusItem(e.data.payload)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const effective = useMemo(() => {
    if (preview) return { ...saved, ...preview }
    return draft ? { ...saved, ...draft } : saved
  }, [saved, draft, preview])

  useEffect(() => {
    startDom()
    setOverrides({ texts: effective.texts, links: effective.links, images: effective.images, path: pathname })
  }, [effective, pathname])

  // phone preview: hide scrollbars so the page lays out at the true device width
  useEffect(() => {
    if (!readonly) return undefined
    const st = document.createElement('style')
    st.textContent = 'html{scrollbar-width:none}::-webkit-scrollbar{display:none}'
    document.head.appendChild(st)
    const block = (e) => {
      if (e.target.closest('a,button,form')) e.preventDefault() // view only: no navigating or submitting
      // phone preview: a click on a menu link opens that page in the dashboard editor
      const a = e.target.closest('a[href]')
      if (a && window.name === 'rm-preview' && window.parent !== window) {
        try {
          const u = new URL(a.href, window.location.href)
          if (u.origin === window.location.origin) {
            const base = import.meta.env.BASE_URL.replace(/\/$/, '')
            const path = u.pathname.startsWith(base) ? u.pathname.slice(base.length) || '/' : u.pathname
            window.parent.postMessage({ type: 'rm-goto', path: path.replace(/(.)\/$/, '$1') }, window.location.origin)
          }
        } catch {
          /* not a normal link */
        }
      }
    }
    document.addEventListener('click', block, true)
    document.addEventListener('submit', block, true)
    return () => {
      st.remove()
      document.removeEventListener('click', block, true)
      document.removeEventListener('submit', block, true)
    }
  }, [readonly])

  // kind: texts | links | images; a null value removes the override
  const edit = useCallback(
    (kind, key, value) => {
      setDraft((d) => {
        const base = d || { texts: saved.texts, links: saved.links, images: saved.images }
        const map = { ...base[kind] }
        if (value === null || value === undefined) delete map[key]
        else map[key] = value
        return { ...base, [kind]: map }
      })
    },
    [saved],
  )

  const dirty = useMemo(() => {
    if (!draft) return 0
    let n = 0
    for (const kind of ['texts', 'links', 'images']) {
      const a = draft[kind]
      const b = saved[kind]
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) n++
    }
    return n
  }, [draft, saved])

  const persist = useCallback(async (next, keepDraft = false) => {
    const res = decodeContent(await api('/admin/content', { method: 'PUT', body: encodeContent(next) }))
    setSaved(res)
    localStorage.setItem(CACHE, JSON.stringify(res))
    if (!keepDraft) setDraft(null)
    return res
  }, [])

  const save = useCallback(() => persist({ ...saved, ...draft }), [persist, saved, draft])
  // lists publish on their own; unsaved text edits stay unsaved
  const saveLists = useCallback((lists) => persist({ ...saved, lists }, true), [persist, saved])

  const value = {
    content: effective,
    saved,
    edit,
    dirty,
    save,
    discard: () => setDraft(null),
    saveLists,
    refresh,
    authed,
    live,
  }
  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCms = () => useContext(Ctx)

/** A managed list: the saved version if the admin has edited it, otherwise the built-in defaults. */
// eslint-disable-next-line react-refresh/only-export-components
export function useCmsList(name, defaults, imageFields = []) {
  const { saved } = useCms()
  const stored = saved.lists?.[name]
  return useMemo(
    () => (Array.isArray(stored) ? resolveList(stored, defaults, imageFields) : defaults),
    [stored, defaults, imageFields],
  )
}

/** A settings object saved from the dashboard (merged over the defaults you pass in). */
// eslint-disable-next-line react-refresh/only-export-components
export function useCmsSetting(name, defaults) {
  const { saved } = useCms()
  const v = saved.lists?.[name]
  return useMemo(() => (v && typeof v === 'object' && !Array.isArray(v) ? { ...defaults, ...v } : defaults), [v, defaults])
}
