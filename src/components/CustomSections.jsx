import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { useCmsList } from '../cms/CmsContext'
import { findAnchorElement } from '../cms/dom'
import { placeOf } from '../cms/placement'
import './CustomSections.css'

const NONE = []

const pageOf = (pathname) => pathname.replace(/\/+$/, '') || '/'

function SectionView({ s }) {
  const external = /^https?:/.test(s.buttonLink || '')
  const button = s.buttonText && s.buttonLink && (external || /^(mailto:|tel:)/.test(s.buttonLink)
    ? <a className="cs-btn" href={s.buttonLink} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{s.buttonText}</a>
    : <Link className="cs-btn" to={s.buttonLink}>{s.buttonText}</Link>)
  return (
    <section data-cs-id={s.id} className={`cs cs--${s.layout || 'text'} ${s.bg === 'soft' ? 'cs--soft' : ''}`}>
      <div className="cs-inner">
        {s.image && s.layout !== 'text' && (
          <div className="cs-media"><img src={s.image} alt={s.heading || ''} loading="lazy" decoding="async" /></div>
        )}
        <div className="cs-text">
          {s.eyebrow && <span className="cs-eyebrow">{s.eyebrow}</span>}
          {s.heading && <h2>{s.heading}</h2>}
          {s.body && <p>{s.body}</p>}
          {button}
        </div>
      </div>
    </section>
  )
}

// Sections added from the dashboard at the start or the end of a page.
export default function CustomSections({ place }) {
  const { pathname } = useLocation()
  const all = useCmsList('sections', NONE)
  const items = all.filter((s) => (s.page || '/') === pageOf(pathname) && placeOf(s) === place)
  if (!items.length) return null
  return (
    <div data-cms-skip>
      {items.map((s) => <SectionView key={s.id} s={s} />)}
    </div>
  )
}

// Sections placed in the middle of a page, right after one of its existing sections.
export function AnchoredSections() {
  const { pathname } = useLocation()
  const all = useCmsList('sections', NONE)
  const page = pageOf(pathname)
  const mid = useMemo(() => all.filter((s) => (s.page || '/') === page && !['top', 'bottom'].includes(placeOf(s))), [all, page])
  const sig = mid.map((s) => placeOf(s)).join('|')
  const [hosts, setHosts] = useState({})

  useEffect(() => {
    if (!sig) return undefined
    const anchors = [...new Set(sig.split('|'))]
    const created = []
    let queued = false
    const sync = () => {
      queued = false
      const next = {}
      for (const a of anchors) {
        const el = findAnchorElement(a)
        if (!el) continue
        let host = el.nextElementSibling
        if (!(host && host.dataset?.csHost === a)) {
          host = document.createElement('div')
          host.dataset.csHost = a
          host.setAttribute('data-cms-skip', '')
          el.after(host)
          created.push(host)
        }
        next[a] = host
      }
      setHosts((prev) => {
        const kn = Object.keys(next)
        return kn.length === Object.keys(prev).length && kn.every((k) => prev[k] === next[k]) ? prev : next
      })
    }
    sync()
    // sections load lazily, so keep looking for the one we are anchored to
    const mo = new MutationObserver(() => {
      if (!queued) {
        queued = true
        setTimeout(sync, 40) // a timer, not rAF, so it also runs in background tabs
      }
    })
    mo.observe(document.querySelector('main') || document.body, { childList: true, subtree: true })
    return () => {
      mo.disconnect()
      created.forEach((h) => h.remove())
      setHosts({})
    }
  }, [pathname, sig])

  return Object.entries(hosts).map(([anchor, host]) => createPortal(
    <>{mid.filter((s) => placeOf(s) === anchor).map((s) => <SectionView key={s.id} s={s} />)}</>,
    host,
    anchor,
  ))
}
