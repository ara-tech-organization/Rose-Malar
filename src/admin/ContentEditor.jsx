import { useSearchParams } from 'react-router-dom'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCms } from '../cms/CmsContext'
import { pageKey } from '../cms/dom'
import { placeOf, reorderByList } from '../cms/placement'
import MediaPicker from '../cms/MediaPicker'
import { Icon } from './Icon'
import ListManager from './ListManager'
import MenuManager from './MenuManager'
import SectionModal, { newSection } from './SectionModal'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import { PageHead } from './pages'
import { PAGES, siteUrl } from './sitePages'
import Scanner from './PageScanner'

// The active tab lives in the address (?tab=products) so a refresh reopens the same tab.
const tabOf = (slug) => (slug === '' ? 'home' : slug.replace(/^__/, ''))
const slugOf = (tab) => PAGES.find((p) => tabOf(p[0]) === tab)?.[0]
const LAST_TAB = 'rm_ce_tab'
const PAGE_ICON = { '': 'home', about: 'info', products: 'wallet', impact: 'chart', leadership: 'users', 'photo-gallery': 'image', 'media-room': 'news', contact: 'mail', thankyou: 'check', __header: 'edit', __footer: 'edit' }

// Texts that sit together on the page (a title and its description, a card, a footer column)
// share one box, in page order.
function groupTexts(texts) {
  const blocks = []
  const byId = new Map()
  for (const t of texts) {
    if (!byId.has(t.group)) {
      const b = { rows: [] }
      byId.set(t.group, b)
      blocks.push(b)
    }
    byId.get(t.group).rows.push(t)
  }
  return blocks
}

function TextRow({ item, path, scope, content, edit, onFocus }) {
  const scoped = pageKey(path, item.key)
  const value = content.texts[scoped] ?? content.texts[item.key] ?? item.key
  const changed = value !== item.key
  const long = item.key.length > 70
  const title = item.kind === 'Heading'
  function change(v) {
    const clean = v.replace(/\s+/g, ' ') // keep spaces while typing; the server trims on save
    edit('texts', scoped, null)
    edit('texts', item.key, null)
    edit('texts', scope === 'page' ? scoped : item.key, clean) // always kept in MongoDB, even when it matches the original
  }
  function reset() {
    edit('texts', scoped, null)
    edit('texts', item.key, item.key)
  }
  return (
    <div className={`ad-fr ${changed ? 'is-changed' : ''} ${title ? 'is-title' : ''}`}>
      <span className="ad-fr-kind">{item.kind}</span>
      <div className="ad-fr-main">
        {long ? (
          <textarea rows={Math.min(7, Math.ceil(value.length / 62))} value={value} onFocus={() => onFocus('text', item.key)} onChange={(e) => change(e.target.value)} />
        ) : (
          <input type="text" value={value} onFocus={() => onFocus('text', item.key)} onChange={(e) => change(e.target.value)} />
        )}
        {changed && <small className="ad-cf-was">Original: {item.key}</small>}
      </div>
      {changed && <button type="button" className="ad-cf-reset" onClick={reset}><Icon name="undo" size={13} /> Reset</button>}
    </div>
  )
}

function ImageRow({ item, content, edit, onPick, onFocus }) {
  const current = content.images[item.key] || item.original
  const changed = current !== item.original
  const video = item.kind === 'Video'
  return (
    <div className={`ad-ci ${changed ? 'is-changed' : ''}`} onMouseEnter={() => onFocus('image', item.key)}>
      <span className="ad-ci-thumb">{video ? <video src={current} muted preload="metadata" /> : <img src={current} alt="" />}</span>
      <div className="ad-ci-info">
        <span className="ad-cf-kind">{item.kind}</span>
        <small title={item.key}>{item.alt || item.key}</small>
        <div className="ad-actions">
          <button type="button" className="ad-btn" onClick={() => onPick(item)}><Icon name="upload" size={14} /> Replace</button>
          {changed && <button type="button" className="ad-btn ad-btn--ghost" onClick={() => edit('images', item.key, item.original)}><Icon name="undo" size={13} /> Reset</button>}
        </div>
      </div>
    </div>
  )
}

function LinkRow({ item, content, edit, onFocus }) {
  const value = content.links[item.key] ?? item.key
  const changed = value !== item.key
  return (
    <div className={`ad-fr ${changed ? 'is-changed' : ''}`}>
      <span className="ad-fr-kind">Link</span>
      <div className="ad-fr-main">
        <input type="text" value={value} onFocus={() => onFocus('link', item.key)} onChange={(e) => edit('links', item.key, e.target.value.trim() ? e.target.value : item.key)} />
        <small className="ad-cf-was">“{item.label.slice(0, 50)}”</small>
      </div>
      {changed && <button type="button" className="ad-cf-reset" onClick={() => edit('links', item.key, item.key)}><Icon name="undo" size={13} /> Reset</button>}
    </div>
  )
}

/** A drop target between sections, shown while an added section is being dragged. */
function DropSlot({ i, over, setOver, onDrop }) {
  return (
    <div
      className={`ad-slot ${over ? 'is-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(i) }}
      onDragLeave={() => setOver((v) => (v === i ? null : v))}
      onDrop={(e) => { e.preventDefault(); onDrop(i) }}
    >
      <span><Icon name="down" size={14} /> Drop the section here</span>
    </div>
  )
}

// iPhone 15 Pro: 393 x 852 pt. The page inside lays out at the real phone width.
const SCREEN_W = 390
const SCREEN_H = 930
const BEZEL = 12
const FRAME_W = SCREEN_W + BEZEL * 2
const FRAME_H = SCREEN_H + BEZEL * 2

function IPhone({ frameRef, slug, onLoad }) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(1, Math.max(0.6, (window.innerHeight - 100) / FRAME_H)))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false })
  return (
    <div className="ad-iphone-wrap" style={{ width: FRAME_W * scale, height: FRAME_H * scale }}>
      <div className="ad-iphone" style={{ transform: `scale(${scale})` }} aria-label="iPhone preview (view only)">
        <i className="ad-iphone-btn ad-iphone-btn--mute" /><i className="ad-iphone-btn ad-iphone-btn--vol1" /><i className="ad-iphone-btn ad-iphone-btn--vol2" /><i className="ad-iphone-btn ad-iphone-btn--power" />
        <div className="ad-iphone-screen">
          <div className="ad-iphone-status">
            <b>{time}</b>
            <span className="ad-iphone-island" />
            <span className="ad-iphone-sys">
              <svg viewBox="0 0 18 12" width="18" height="12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
              <svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M8 2.5c2.2 0 4.2.9 5.7 2.4l1-1.1A9.6 9.6 0 0 0 8 1 9.6 9.6 0 0 0 1.3 3.8l1 1.1A8.1 8.1 0 0 1 8 2.5zm0 3.4c1.3 0 2.5.5 3.4 1.4l1-1.1A6.6 6.6 0 0 0 8 4.4c-1.8 0-3.5.7-4.7 1.8l1 1.1A5 5 0 0 1 8 5.9zm0 3.3c.6 0 1.1.2 1.5.6L8 11.4 6.5 9.8c.4-.4.9-.6 1.5-.6z" /></svg>
              <span className="ad-iphone-bat"><i /></span>
            </span>
          </div>
          <iframe ref={frameRef} key={slug} name="rm-preview" title="Phone preview (view only)" className="ad-iphone-frame" src={siteUrl(slug)} onLoad={onLoad} />
          <div className="ad-iphone-home"><i /></div>
        </div>
      </div>
    </div>
  )
}

export default function ContentEditor() {
  const { content, edit, dirty, save, discard, saved, saveLists } = useCms()
  const toast = useToast()
  const ask = useConfirm()
  const [params, setParams] = useSearchParams()
  const slug = slugOf(params.get('tab')) ?? slugOf(localStorage.getItem(LAST_TAB)) ?? ''
  useEffect(() => {
    localStorage.setItem(LAST_TAB, tabOf(slug))
  }, [slug])
  const [scans, setScans] = useState({})
  const [q, setQ] = useState('')
  // a menu link clicked inside the phone preview opens that page here
  useEffect(() => {
    const onGoto = (e) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'rm-goto') return
      const hit = PAGES.find((p) => !p[0].startsWith('__') && p[2] === e.data.path)
      if (hit) {
        setParams({ tab: tabOf(hit[0]) })
        setQ('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
    window.addEventListener('message', onGoto)
    return () => window.removeEventListener('message', onGoto)
  }, [setParams])
  // Remembered, so a refresh keeps it.
  const [showPreview, setShowPreviewState] = useState(() => localStorage.getItem('rm_ce_preview') !== 'off')
  const setShowPreview = (v) => {
    localStorage.setItem('rm_ce_preview', v ? 'on' : 'off')
    setShowPreviewState(v)
  }
  const [picker, setPicker] = useState(null)
  const [sectionModal, setSectionModal] = useState(null) // { item, isNew }
  const [dragId, setDragId] = useState(null)
  const [overSlot, setOverSlot] = useState(null)
  const [openSec, setOpenSec] = useState({}) // sections opened, by id (folded by default)
  const secKey = (id) => `${slug}:${id}`
  const fold = (id) => setOpenSec((m) => ({ ...m, [secKey(id)]: isShut(id) }))
  const [undo, setUndo] = useState(null) // { sections, order, label } = how things were before the last move
  const previewRef = useRef(null)
  const path = PAGES.find((p) => p[0] === slug)[2]
  const shared = slug.startsWith('__') // Header / Footer tabs
  const scan = scans[slug]

  const sections = useMemo(() => {
    if (!scan) return []
    const map = new Map()
    const add = (it, bucket) => {
      const isShared = it.id === 'header' || it.id === 'footer'
      // Header and Footer have their own tabs, so the page tabs only list the page's own sections
      if (slug === '__header' ? it.id !== 'header' : slug === '__footer' ? it.id !== 'footer' : isShared) return
      if (!map.has(it.id)) map.set(it.id, { id: it.id, idx: it.idx, anchor: it.anchor, shared: !!it.shared, title: it.title, texts: [], images: [], links: [] })
      map.get(it.id)[bucket].push(it)
    }
    scan.texts.forEach((t) => add(t, 'texts'))
    scan.images.forEach((t) => add(t, 'images'))
    scan.links.forEach((t) => add(t, 'links'))
    const needle = q.trim().toLowerCase()
    const hit = (txt) => (txt || '').toLowerCase().includes(needle)
    return [...map.values()]
      .sort((a, b) => a.idx - b.idx)
      .map((s) => (!needle ? s : {
        ...s,
        texts: s.texts.filter((t) => hit(t.key) || hit(content.texts[t.key]) || hit(s.title)),
        images: s.images.filter((t) => hit(t.key) || hit(t.alt)),
        links: s.links.filter((t) => hit(t.key) || hit(t.label)),
      }))
      .filter((s) => s.texts.length + s.images.length + s.links.length)
  }, [scan, slug, q, content.texts])

  // what you changed, so the page can show a summary and mark edited sections
  const editedOf = (sec) =>
    sec.texts.filter((t) => (content.texts[pageKey(path, t.key)] ?? content.texts[t.key] ?? t.key) !== t.key).length
    + sec.images.filter((t) => (content.images[t.key] || t.original) !== t.original).length
    + sec.links.filter((t) => (content.links[t.key] ?? t.key) !== t.key).length
  const isShut = (id) => {
    if (q.trim()) return false
    const k = secKey(id)
    if (k in openSec) return !openSec[k]
    return id !== ordered.find((o) => o.s)?.s.id // first section open by default
  }

  // Unsaved typing shows up in the phone instantly; Save publishes it to everyone.
  const draftSig = useMemo(() => JSON.stringify([content.texts, content.links, content.images]), [content.texts, content.links, content.images])
  const sendPreview = useCallback(() => {
    previewRef.current?.contentWindow?.postMessage(
      { type: 'rm-preview', content: { texts: content.texts, links: content.links, images: content.images } },
      window.location.origin,
    )
  }, [content.texts, content.links, content.images])
  useEffect(() => {
    const t = setTimeout(sendPreview, 120)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftSig, showPreview, slug])

  // Focusing a field scrolls the phone to that spot and highlights it.
  const focusTimer = useRef(null)
  const locate = useCallback((kind, key) => {
    clearTimeout(focusTimer.current)
    focusTimer.current = setTimeout(() => {
      previewRef.current?.contentWindow?.postMessage({ type: 'rm-focus', payload: { kind, key } }, window.location.origin)
    }, 150)
  }, [])

  async function doSave() {
    try {
      await save()
      toast('Published. Every open page updated instantly.')
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  const total = (s) => s.texts.length + s.images.length + s.links.length
  const pageName = PAGES.find((p) => p[0] === slug)[1]
  const heading = pageName // the same name as the sidebar item
  const subtitle = slug === '__header' ? 'Menu and top line, shown on every page.'
    : slug === '__footer' ? 'Footer text and links, shown on every page.'
      : `Edit the ${pageName} page.`

  // Sections you added yourself, shown where they sit on the page. Drag one to move it.
  const allCustom = saved.lists?.sections || []
  const customs = q.trim() || shared ? [] : allCustom.filter((c) => (c.page || '/') === path)
  const mids0 = sections.filter((s) => s.id !== 'header' && s.id !== 'footer')
  const midKeys = mids0.map((s) => s.anchor || s.id)
  const byKey = new Map(mids0.map((s) => [s.anchor || s.id, s]))
  const mids = reorderByList(midKeys, saved.lists?.order?.[path]).map((k) => byKey.get(k))
  const canSort = !shared && !q.trim()
  const anchorSet = new Set(mids.map((s) => s.anchor).filter(Boolean))
  const at = (key) => customs.filter((c) => placeOf(c) === key)
  const usedAnchors = new Set()
  const ordered = shared
    ? sections.map((s) => ({ s }))
    : [
        ...at('top').map((c) => ({ c })),
        ...mids.flatMap((s) => {
          const mine = s.anchor && !usedAnchors.has(s.anchor) ? at(s.anchor) : []
          if (s.anchor) usedAnchors.add(s.anchor)
          return [{ s }, ...mine.map((c) => ({ c }))]
        }),
        ...at('bottom').map((c) => ({ c })),
        ...customs.filter((c) => !['top', 'bottom'].includes(placeOf(c)) && !anchorSet.has(placeOf(c))).map((c) => ({ c })),
      ]
  const anyOpen = sections.some((x) => !isShut(x.id))
  const toggleAll = () => setOpenSec(Object.fromEntries(sections.map((x) => [secKey(x.id), !anyOpen])))
  const anchorOptions = mids.filter((s) => s.anchor).map((s) => ({ value: s.anchor, label: `After “${s.title}”` }))
  const placeLabel = (c) => {
    const p = placeOf(c)
    if (p === 'top') return 'At the start of the page'
    if (p === 'bottom') return 'At the end of the page'
    const sec = mids.find((s) => s.anchor === p)
    return sec ? `After “${sec.title}”` : 'Its section was not found: drag it to a new place'
  }
  const showOnPhone = (id) => setTimeout(() => locate('section', id), 800)

  async function saveSection(item) {
    const exists = allCustom.some((c) => c.id === item.id)
    const next = exists ? allCustom.map((c) => (c.id === item.id ? item : c)) : [...allCustom, item]
    await saveLists({ ...saved.lists, sections: next })
    toast(exists ? 'Section updated. It is live now.' : 'Section added. It is live now.')
    setSectionModal(null)
    showOnPhone(item.id)
  }
  async function removeSection(c) {
    if (!(await ask({ title: 'Delete this section?', message: `“${c.heading || 'Untitled'}” will disappear from the website.`, confirmText: 'Delete', tone: 'danger' }))) return
    try {
      await saveLists({ ...saved.lists, sections: allCustom.filter((x) => x.id !== c.id) })
      toast('Section deleted')
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  // Move a section into the gap before ordered[slot] (slot = ordered.length means the end).
  async function placeAt(id, slot) {
    const c = allCustom.find((x) => x.id === id)
    if (!c) return
    const prev = ordered[slot - 1]
    let after = 'bottom'
    let afterId = null
    const next = ordered[slot]
    if (!prev || prev.s?.id === 'header') after = 'top'
    else if (prev.c) {
      if (prev.c.id === id) return // dropped where it already is
      after = placeOf(prev.c)
      afterId = prev.c.id
    } else if (next && next.s?.id !== 'footer') {
      for (let k = slot - 1; k >= 0 && after === 'bottom'; k--) if (ordered[k].s?.anchor) after = ordered[k].s.anchor
    }
    const rest = allCustom.filter((x) => x.id !== id)
    let idx
    if (afterId) idx = rest.findIndex((x) => x.id === afterId) + 1
    else {
      const first = rest.findIndex((x) => (x.page || '/') === path && placeOf(x) === after)
      idx = first >= 0 ? first : rest.length
    }
    const moved = { ...c, after, place: after === 'top' ? 'top' : 'bottom' }
    try {
      const before = { sections: allCustom, order: saved.lists?.order, label: c.heading || 'The section' }
      await saveLists({ ...saved.lists, sections: [...rest.slice(0, idx), moved, ...rest.slice(idx)] })
      setUndo(before)
      toast('Section moved. It is live now.')
      showOnPhone(id)
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  // Move one of the website's own sections into the gap before ordered[slot].
  async function moveBuiltin(sid, slot) {
    const seq = mids.map((m) => m.id)
    const k = ordered.slice(0, slot).filter((o) => o.s && o.s.id !== sid).length
    const next = seq.filter((x) => x !== sid)
    next.splice(k, 0, sid)
    if (next.join() === seq.join()) return
    const byId = new Map(mids.map((m) => [m.id, m]))
    const list = next.map((id) => byId.get(id).anchor).filter(Boolean)
    try {
      const before = { sections: allCustom, order: saved.lists?.order, label: byId.get(sid)?.title || 'The section' }
      await saveLists({ ...saved.lists, order: { ...(saved.lists?.order || {}), [path]: list } })
      setUndo(before)
      toast('Section moved. It is live now.')
      showOnPhone(sid)
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  async function undoMove() {
    if (!undo) return
    const { sections: sec, order } = undo
    try {
      const next = { ...saved.lists, sections: sec }
      if (order) next.order = order
      else delete next.order
      await saveLists(next)
      setUndo(null)
      toast('Moved back to where it was')
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  // Put the whole tab back to the original website: wording, links, pictures, order and added sections.
  const PAGE_LISTS = { __header: ['menu'], __footer: ['footerLinks'], 'photo-gallery': ['groups', 'gallery'], leadership: ['board', 'advisors'], 'media-room': ['press'] }
  async function resetPage() {
    if (!scan) return
    const mine = (it) => (slug === '__header' ? it.id === 'header' : slug === '__footer' ? it.id === 'footer' : it.id !== 'header' && it.id !== 'footer' && !it.shared)
    const keys = { texts: [], links: [], images: [] }
    const orig = { texts: (it) => it.key, links: (it) => it.key, images: (it) => it.original }
    for (const k of Object.keys(keys)) for (const it of scan[k] || []) if (mine(it) && content[k]?.[it.key] !== undefined && content[k][it.key] !== orig[k](it)) keys[k].push(it)
    const edited = keys.texts.length + keys.links.length + keys.images.length
    if (!(await ask({ title: `Reset ${pageName}?`, message: `Every change on the ${pageName} page goes back to the original website${edited ? ` (${edited} edited ${edited === 1 ? 'item' : 'items'})` : ''}, including the order of sections, added sections and lists. This cannot be undone.`, confirmText: 'Reset page', tone: 'danger' }))) return
    try {
      keys.texts.forEach((it) => edit('texts', it.key, it.key))
      keys.links.forEach((it) => edit('links', it.key, it.key))
      keys.images.forEach((it) => edit('images', it.key, it.original))
      if (edited) await save()
      const lists = { ...saved.lists }
      for (const n of PAGE_LISTS[slug] || []) delete lists[n]
      if (!shared) {
        lists.sections = allCustom.filter((c) => (c.page || '/') !== path)
        const order = { ...(lists.order || {}) }
        delete order[path]
        lists.order = order
      }
      await saveLists(lists)
      setUndo(null)
      toast(`${pageName} is back to the original`)
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  const handleDrop = (i) => {
    const id = dragId
    setDragId(null)
    setOverSlot(null)
    if (allCustom.some((c) => c.id === id)) placeAt(id, i)
    else moveBuiltin(id, i)
  }
  const startDrag = (e, id) => {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
    const card = e.currentTarget.closest('section')
    if (card) e.dataTransfer.setDragImage(card, 24, 24)
    setTimeout(() => setDragId(id), 0)
  }
  const endDrag = () => { setDragId(null); setOverSlot(null) }

  return (
    <>
      <PageHead icon={PAGE_ICON[slug] || 'globe'} title={heading} sub={subtitle}>
        <div className="ad-ce-tools ad-ce-tools--head">
          <label className="ad-searchbox"><Icon name="search" size={16} /><input placeholder={`Search ${pageName.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {!!sections.length && <button type="button" className="ad-btn" onClick={toggleAll}><Icon name="down" size={16} /> {anyOpen ? 'Collapse all' : 'Expand all'}</button>}
          <button type="button" className={`ad-btn ${showPreview ? 'ad-btn--soft' : ''}`} onClick={() => setShowPreview(!showPreview)}><Icon name="phone" size={16} /> Phone preview</button>
          <button type="button" className="ad-btn" disabled={!scan} onClick={resetPage} title="Put this page back to the original website"><Icon name="undo" size={16} /> Reset</button>
          <button type="button" className="ad-btn ad-btn--primary" disabled={!scan} hidden={shared} onClick={() => setSectionModal({ item: newSection(path), isNew: true })}><Icon name="plus" size={16} /> Add section</button>
        </div>
      </PageHead>

      <div className={`ad-ce ${showPreview ? 'has-preview' : ''}`}>
        <div className={`ad-ce-main ${dragId ? 'is-sorting' : ''}`}>
          {slug === '__header' && <MenuManager />}
          {slug === '__footer' && <ListManager name="footerLinks" />}
          {slug === 'photo-gallery' && (<><ListManager name="groups" /><ListManager name="gallery" /></>)}
          {slug === 'leadership' && (<><ListManager name="board" /><ListManager name="advisors" /></>)}
          {slug === 'media-room' && <ListManager name="press" />}
          {undo && (
            <div className="ad-undobar" role="status">
              <span><Icon name="check" size={16} /> “{undo.label}” was moved.</span>
              <button type="button" className="ad-btn ad-btn--soft" onClick={undoMove}><Icon name="undo" size={15} /> Undo</button>
              <button type="button" className="ad-iconbtn" aria-label="Dismiss" onClick={() => setUndo(null)}>×</button>
            </div>
          )}
          {!scan && (
            <section className="ad-card"><div className="ad-skel"><i /><i /><i /><i /></div><p className="ad-muted">Reading the whole page, header to footer…</p></section>
          )}
          {scan && !sections.length && (
            <section className="ad-card"><div className="ad-emptystate"><span><Icon name="search" size={26} /></span><strong>Nothing found</strong><p>Try a different search.</p></div></section>
          )}
          {ordered.map((o, n) => (
            <Fragment key={o.c ? o.c.id : o.s.id}>
              {!shared && dragId && <DropSlot i={n} over={overSlot === n} setOver={setOverSlot} onDrop={handleDrop} />}
              {o.c ? (
            <section
              className={`ad-card ad-ce-section ad-ce-custom ${dragId === o.c.id ? 'is-dragging' : ''}`}
            >
              <div className={`ad-card-head ${canSort ? 'is-grab' : ''}`} draggable={canSort} onDragStart={(e) => startDrag(e, o.c.id)} onDragEnd={endDrag}>
                <h2 className="ad-h2up">
                  {canSort && <span className="ad-grip" title="Hold and drag to move this section"><Icon name="grip" size={18} /></span>}
                  <span className="ad-ce-no">{n + 1}</span>{o.c.heading || 'New section'}
                </h2>
                <span className="ad-actions">
                  <span className="ad-pill ad-pill--custom">Added by you</span>
                  <button type="button" className="ad-iconbtn ad-iconbtn--edit" aria-label="Edit section" title="Edit" onClick={() => setSectionModal({ item: { ...o.c, after: placeOf(o.c) }, isNew: false })}><Icon name="edit" size={16} /></button>
                  <button type="button" className="ad-iconbtn ad-iconbtn--danger" aria-label="Delete section" title="Delete" onClick={() => removeSection(o.c)}><Icon name="trash" size={16} /></button>
                </span>
              </div>
              <div className="ad-ce-custom-body">
                {o.c.image && o.c.layout !== 'text' && <img src={o.c.image} alt="" />}
                <div>
                  {o.c.eyebrow && <small>{o.c.eyebrow}</small>}
                  {o.c.body && <p>{o.c.body}</p>}
                  <small>{placeLabel(o.c)} · {o.c.layout === 'text' ? 'Text only' : `Picture on the ${o.c.layout}`}</small>
                </div>
              </div>
            </section>
              ) : (
            <section className={`ad-card ad-ce-section ${dragId === o.s.id ? 'is-dragging' : ''}`}>
              <div className={`ad-card-head ${canSort && o.s.anchor ? 'is-grab' : ''}`} draggable={canSort && !!o.s.anchor} onDragStart={(e) => startDrag(e, o.s.id)} onDragEnd={endDrag}>
                <h2 className="ad-h2up">
                  {canSort && o.s.anchor && <span className="ad-grip" title="Hold and drag to move this section"><Icon name="grip" size={18} /></span>}
                  <span className="ad-ce-no">{n + 1}</span><span className="ad-ce-title" onClick={() => fold(o.s.id)}>{o.s.title}</span>
                </h2>
                <span className="ad-actions">
                  {o.s.shared && <span className="ad-pill ad-pill--shared" title="Changes here appear on every page">On every page</span>}
                  {editedOf(o.s) > 0 && <span className="ad-pill ad-pill--edited">{editedOf(o.s)} edited</span>}
                  <span className="ad-pill">{total(o.s)} {total(o.s) === 1 ? "field" : "fields"}</span>
                  <button type="button" className={`ad-iconbtn ad-fold ${isShut(o.s.id) ? 'is-shut' : ''}`} aria-label={isShut(o.s.id) ? 'Open section' : 'Fold section'} title={isShut(o.s.id) ? 'Open' : 'Fold'} onClick={() => fold(o.s.id)}><Icon name="down" size={16} /></button>
                </span>
              </div>
              {!isShut(o.s.id) && groupTexts(o.s.texts).map((b, bi) => (
                <div className="ad-blk" key={`${bi}-${b.rows[0].key}`}>
                  {b.rows.map((t) => <TextRow key={t.key} item={t} path={path} scope="all" content={content} edit={edit} onFocus={locate} />)}
                </div>
              ))}
              {!isShut(o.s.id) && o.s.images.length > 0 && (
                <div className="ad-blk">
                  <span className="ad-blk-title">Pictures &amp; videos</span>
                  <div className="ad-ci-grid">{o.s.images.map((t) => <ImageRow key={t.key} item={t} content={content} edit={edit} onPick={setPicker} onFocus={locate} />)}</div>
                </div>
              )}
              {!isShut(o.s.id) && o.s.links.length > 0 && (
                <div className="ad-blk">
                  <span className="ad-blk-title">Links</span>
                  {o.s.links.map((t) => <LinkRow key={t.key} item={t} content={content} edit={edit} onFocus={locate} />)}
                </div>
              )}
            </section>
              )}
            </Fragment>
          ))}
          {!shared && dragId && <DropSlot i={ordered.length} over={overSlot === ordered.length} setOver={setOverSlot} onDrop={handleDrop} />}
          {scan && !shared && (
            <button type="button" className="ad-addsection" onClick={() => setSectionModal({ item: newSection(path), isNew: true })}>
              <span><Icon name="plus" size={20} /></span>
              <strong>Add a new section to {pageName}</strong>
              <small>Heading, text, picture and button, published instantly</small>
            </button>
          )}
        </div>

        {showPreview && (
          <aside className="ad-ce-preview">
            <IPhone frameRef={previewRef} slug={slug} onLoad={sendPreview} />
          </aside>
        )}
      </div>

      {sectionModal && <SectionModal initial={sectionModal.item} isNew={sectionModal.isNew} pageName={pageName} anchors={anchorOptions} onSave={saveSection} onClose={() => setSectionModal(null)} />}
      {!scan && <Scanner key={slug} slug={slug} onDone={(res) => setScans((m) => ({ ...m, [slug]: res }))} />}
      {picker && (
        <MediaPicker
          accept={picker.kind === 'Video' ? 'video' : 'image'}
          onClose={() => setPicker(null)}
          onPick={(m) => {
            edit('images', picker.key, m.url)
            setPicker(null)
          }}
        />
      )}
      {dirty > 0 && (
        <div className="ad-savebar"><span><i /> {dirty} unsaved change{dirty > 1 ? 's' : ''}</span><button type="button" className="ad-btn" onClick={discard}>Discard</button><button type="button" className="ad-btn ad-btn--primary" onClick={doSave}><Icon name="save" size={16} /> Save changes</button></div>
      )}
    </>
  )
}
