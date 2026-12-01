// Applies saved overrides (text, links, images, videos) onto the rendered React DOM
// without touching each component. Originals are remembered so edits can be undone.
const SKIP_SEL = 'script,style,noscript,textarea,select,option,svg,[data-cms-ui],[data-cms-skip]'
export const norm = (s) => s.replace(/\s+/g, ' ').trim()

let state = { texts: {}, links: {}, images: {}, path: '/' }
const textRec = new WeakMap() // text node -> { original, applied }
const attrRec = new WeakMap() // element -> { [attr]: { original, applied } }

export const pageKey = (path, text) => `@${path}::${text}`

export function mediaKey(url) {
  if (!url || /^(data:|blob:)/.test(url) || url.includes('/api/media/')) return null
  let base = url.split(/[?#]/)[0].split('/').pop()
  try { base = decodeURIComponent(base) } catch { /* keep raw */ }
  return base.replace(/-[A-Za-z0-9_-]{8}(?=\.[A-Za-z0-9]+$)/, '').toLowerCase()
}

const lookupText = (key) => state.texts[pageKey(state.path, key)] ?? state.texts[key]

export function originalText(node) {
  const rec = textRec.get(node)
  return rec && node.nodeValue === rec.applied ? rec.original : node.nodeValue
}

function applyText(node) {
  const parent = node.parentElement
  if (!parent || parent.closest(SKIP_SEL)) return
  const original = originalText(node)
  const key = norm(original)
  if (!key) return
  const rep = lookupText(key)
  if (rep === undefined) {
    if (textRec.has(node)) {
      if (node.nodeValue !== original) node.nodeValue = original
      textRec.delete(node)
    }
    return
  }
  const lead = original.match(/^\s*/)[0]
  const trail = original.match(/\s*$/)[0]
  const next = lead + rep + trail
  if (node.nodeValue !== next) node.nodeValue = next
  textRec.set(node, { original, applied: next })
}

const ATTRS = [
  ['A', 'href', 'links'],
  ['IMG', 'src', 'images'],
  ['IMG', 'srcset', 'images'],
  ['SOURCE', 'src', 'images'],
  ['VIDEO', 'src', 'images'],
  ['VIDEO', 'poster', 'images'],
]

export function originalAttr(el, attr) {
  const rec = attrRec.get(el)?.[attr]
  return rec && el.getAttribute(attr) === rec.applied ? rec.original : el.getAttribute(attr)
}

function applyAttr(el, attr, map) {
  if (el.closest('[data-cms-ui]')) return
  const original = originalAttr(el, attr)
  if (!original) return
  const key = map === 'links' ? original : mediaKey(original)
  const rep = key && state[map][key]
  const recs = attrRec.get(el) || {}
  if (!rep) {
    if (recs[attr]) {
      if (el.getAttribute(attr) !== original) el.setAttribute(attr, original)
      delete recs[attr]
    }
    return
  }
  const value = attr === 'srcset' ? '' : rep
  if (attr === 'srcset') {
    el.removeAttribute('srcset')
    return
  }
  if (el.getAttribute(attr) !== value) {
    el.setAttribute(attr, value)
    if (el.tagName === 'SOURCE') el.parentElement?.load?.()
  }
  recs[attr] = { original, applied: value }
  attrRec.set(el, recs)
}

function walk(root) {
  if (root.nodeType === 3) return applyText(root)
  if (root.nodeType !== 1 || root.closest?.('[data-cms-ui]')) return
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let n
  while ((n = tw.nextNode())) applyText(n)
  const els = [root, ...root.querySelectorAll('a[href],img,source,video')]
  for (const el of els) for (const [tag, attr, map] of ATTRS) if (el.tagName === tag && el.hasAttribute(attr)) applyAttr(el, attr, map)
}

// A section's anchor: its id, or its heading's original text. Custom sections attach to it.
export function sectionAnchor(el) {
  if (el.id) return `id:${el.id}`
  const h = el.querySelector('.section-eyebrow, h1, h2, h3')
  if (!h) return null
  const t = [...h.childNodes].find((n) => n.nodeType === 3 && norm(n.nodeValue))
  return t ? `h:${norm(originalText(t))}` : null
}

export function findAnchorElement(anchor) {
  for (const el of document.querySelectorAll('main section')) {
    if (!el.closest('[data-cms-skip]') && sectionAnchor(el) === anchor) return el
  }
  return null
}

let ORDER = []
function sectionOf(el) {
  const hf = el.closest('header,footer')
  if (hf) return { id: hf.tagName === 'HEADER' ? 'header' : 'footer', idx: ORDER.indexOf(hf), shared: true, title: hf.tagName === 'HEADER' ? 'Header & menu' : 'Footer' }
  const s = el.closest('section')
  if (!s) return { id: 'page', idx: ORDER.length, title: 'Page' }
  const title = s.querySelector('.section-eyebrow')?.textContent.trim() || s.querySelector('h1,h2')?.textContent.trim() || s.id || 'Section'
  return { id: `s${ORDER.indexOf(s)}`, idx: ORDER.indexOf(s), anchor: sectionAnchor(s), title }
}

const KIND = { H1: 'Heading', H2: 'Heading', H3: 'Heading', H4: 'Heading', P: 'Paragraph', A: 'Link text', BUTTON: 'Button', LI: 'List item', SPAN: 'Text', LABEL: 'Label' }

// Lists every editable text, link and image on the rendered page (used by the dashboard content editor).
export function scanPage() {
  ORDER = [...document.querySelectorAll('header, section, footer')]
  const texts = []
  const images = []
  const links = []
  const seen = new Set()
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let n
  const entries = []
  while ((n = tw.nextNode())) {
    const parent = n.parentElement
    if (!parent || parent.closest(SKIP_SEL) || parent.closest('[data-cms-list]')) continue
    const key = norm(originalText(n))
    if (!key || !/[\p{L}\p{N}]/u.test(key) || seen.has(`t:${key}`)) continue
    seen.add(`t:${key}`)
    entries.push({ key, parent, kind: KIND[parent.tagName] || 'Text' })
  }
  // A "unit" is the smallest element on the page that holds two or more of these texts, e.g. a
  // title with its description, a card, or a footer column. Texts in the same unit share one box.
  const count = new Map()
  for (const e of entries) {
    const stop = e.parent.closest('section,header,footer') || document.body
    for (let el = e.parent; el; el = el.parentElement) {
      count.set(el, (count.get(el) || 0) + 1)
      if (el === stop) break
    }
  }
  const unitId = new Map()
  for (const e of entries) {
    const stop = e.parent.closest('section,header,footer') || document.body
    let unit = e.parent
    for (let el = e.parent; el; el = el.parentElement) {
      if (count.get(el) >= 2) {
        unit = el
        break
      }
      if (el === stop) break
    }
    if (!unitId.has(unit)) unitId.set(unit, unitId.size)
    texts.push({ key: e.key, kind: e.kind, group: unitId.get(unit), ...sectionOf(e.parent) })
  }
  for (const el of document.querySelectorAll('img,video')) {
    if (el.closest('[data-cms-ui],[data-cms-skip]')) continue
    for (const attr of el.tagName === 'IMG' ? ['src'] : ['poster', 'src']) {
      const holder = attr === 'src' && el.tagName === 'VIDEO' && !el.hasAttribute('src') ? el.querySelector('source[src]') : el
      if (!holder || !holder.hasAttribute(attr)) continue
      const original = originalAttr(holder, attr)
      const key = mediaKey(original)
      if (!key || seen.has(`i:${key}`)) continue
      seen.add(`i:${key}`)
      images.push({ key, original, alt: el.getAttribute('alt') || '', kind: el.tagName === 'VIDEO' ? (attr === 'poster' ? 'Video cover' : 'Video') : 'Image', ...sectionOf(el) })
    }
  }
  for (const a of document.querySelectorAll('a[href]')) {
    if (a.closest('[data-cms-ui],[data-cms-skip]')) continue
    const href = originalAttr(a, 'href')
    if (!/^(tel:|mailto:|https?:)/.test(href) || seen.has(`l:${href}`)) continue
    seen.add(`l:${href}`)
    links.push({ key: href, label: norm(a.textContent) || href, ...sectionOf(a) })
  }
  return { texts, images, links }
}

// Scrolls to and highlights a text or media item (used by the dashboard's live preview).
export function focusItem({ kind, key }) {
  let el = null
  if (kind === 'text') {
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let n
    while ((n = tw.nextNode())) {
      if (!n.parentElement?.closest(SKIP_SEL) && norm(originalText(n)) === key) {
        el = n.parentElement
        break
      }
    }
  } else if (kind === 'image') {
    for (const m of document.querySelectorAll('img,video')) {
      for (const attr of ['src', 'poster']) {
        const holder = m.hasAttribute(attr) ? m : m.querySelector('source[src]')
        if (holder && mediaKey(originalAttr(holder, attr === 'poster' ? 'poster' : 'src')) === key) el = m
      }
      if (el) break
    }
  } else if (kind === 'section') {
    el = document.querySelector(`[data-cs-id="${key}"]`)
  } else if (kind === 'link') {
    el = [...document.querySelectorAll('a[href]')].find((a) => originalAttr(a, 'href') === key) || null
  }
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.classList.remove('cms-flash')
  void el.offsetWidth
  el.classList.add('cms-flash')
  setTimeout(() => el.classList.remove('cms-flash'), 2000)
}

let observer
export function startDom(root = document.body) {
  window.__cmsScan = scanPage
  if (observer) return
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') applyText(r.target)
      else if (r.type === 'attributes') {
        const hit = ATTRS.find(([t, a]) => t === r.target.tagName && a === r.attributeName)
        if (hit) applyAttr(r.target, hit[1], hit[2])
      } else r.addedNodes.forEach(walk)
    }
  })
  observer.observe(root, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['src', 'srcset', 'poster', 'href'],
  })
}

export function setOverrides(next) {
  state = { ...state, ...next }
  walk(document.body)
}
