import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useCmsSetting } from '../cms/CmsContext'
import { findAnchorElement } from '../cms/dom'
import { reorderByList } from '../cms/placement'

const NONE = {}

// Shows the page's sections in the order chosen in the dashboard (drag and drop).
// It only sets the CSS `order` of each section, so React's own DOM is never moved.
export default function SectionOrder() {
  const { pathname } = useLocation()
  const page = pathname.replace(/\/+$/, '') || '/'
  const order = useCmsSetting('order', NONE)
  const list = order[page]
  const sig = Array.isArray(list) ? list.join('|') : ''

  useEffect(() => {
    if (!sig) return undefined
    const wanted = sig.split('|')
    let parent = null
    let queued = false
    const clear = () => {
      if (!parent) return
      parent.style.removeProperty('display')
      parent.style.removeProperty('flex-direction')
      for (const c of parent.children) c.style.removeProperty('order')
    }
    const apply = () => {
      queued = false
      const els = wanted.map((a) => [a, findAnchorElement(a)]).filter(([, el]) => el)
      if (els.length < 2) return
      let host = els[0][1].parentElement
      while (host && !els.every(([, el]) => host.contains(el))) host = host.parentElement
      if (!host) return
      if (parent && parent !== host) clear()
      parent = host
      const wrapperOf = (el) => { let w = el; while (w.parentElement !== host) w = w.parentElement; return w }
      const kids = [...host.children]
      const keyOf = new Map(els.map(([a, el]) => [wrapperOf(el), a]))
      const keys = kids.map((k, i) => keyOf.get(k) ?? `#${i}`)
      const next = reorderByList(keys, wanted)
      host.style.display = 'flex'
      host.style.flexDirection = 'column'
      kids.forEach((k, i) => { k.style.order = String(next.indexOf(keys[i]) * 10) })
      // sections added after one of these follow it
      kids.forEach((k, i) => {
        if (k.dataset?.csHost && i > 0) k.style.order = String(Number(kids[i - 1].style.order || 0) + 1)
      })
    }
    apply()
    const mo = new MutationObserver(() => {
      if (!queued) { queued = true; setTimeout(apply, 40) }
    })
    mo.observe(document.querySelector('main') || document.body, { childList: true, subtree: true })
    return () => { mo.disconnect(); clear() }
  }, [page, sig])

  return null
}
