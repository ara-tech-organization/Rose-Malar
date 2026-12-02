import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useCms } from '../cms/CmsContext'
import { resolveSeo } from '../data/seoDefaults'

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!value) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', value)
}

function setLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`)
  if (!href) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

// Puts admin-written HTML (meta tags, scripts) into the page. Scripts are rebuilt so they run.
function inject(html, group, where) {
  document.querySelectorAll(`[data-seo-group="${group}"]`).forEach((n) => n.remove())
  if (!html) return
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  const nodes = []
  tpl.content.childNodes.forEach((n) => {
    if (n.nodeType !== 1) return
    let el
    if (n.tagName === 'SCRIPT') {
      el = document.createElement('script')
      for (const a of n.attributes) el.setAttribute(a.name, a.value)
      el.text = n.textContent
    } else el = n.cloneNode(true)
    el.setAttribute('data-seo-group', group)
    nodes.push(el)
  })
  if (where === 'head') nodes.forEach((n) => document.head.appendChild(n))
  else if (where === 'bodyStart') [...nodes].reverse().forEach((n) => document.body.prepend(n))
  else nodes.forEach((n) => document.body.appendChild(n))
}

const pathOf = (pathname) => {
  const p = pathname.replace(/\/$/, '')
  return ['/about', '/products', '/impact', '/leadership', '/photo-gallery', '/media-room', '/contact', '/thankyou'].includes(p) ? p : '/'
}

/** Writes the page's title and search/social tags into <head>, from the admin SEO screen. */
export default function SeoHead() {
  const { pathname } = useLocation()
  const { saved } = useCms()
  const seo = saved.lists?.seo

  const site = seo?.site || {}
  const gaId = String(site.gaId || '').trim()
  const path = pathOf(pathname)
  const page = seo?.pages?.[path] || {}

  // Google tag (gtag): loaded once, then a page view is sent on every page change
  useEffect(() => {
    if (!/^[A-Za-z0-9-]{5,30}$/.test(gaId)) return undefined
    window.dataLayer = window.dataLayer || []
    window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments) }
    window.gtag('js', new Date())
    window.gtag('config', gaId, { send_page_view: false })
    const el = document.createElement('script')
    el.async = true
    el.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`
    el.setAttribute('data-seo-group', 'ga')
    document.head.appendChild(el)
    return () => el.remove()
  }, [gaId])
  useEffect(() => {
    if (/^[A-Za-z0-9-]{5,30}$/.test(gaId) && window.gtag) window.gtag('event', 'page_view', { page_path: pathname, page_title: document.title })
  }, [gaId, pathname])

  // snippets added in the SEO screen: each runs on all pages or only the pages chosen
  const allSnippets = seo?.snippets
  const snippets = useMemo(() => (Array.isArray(allSnippets) ? allSnippets : []).filter((x) => !x.off && (x.pages === 'all' || (Array.isArray(x.pages) && x.pages.includes(path)))), [allSnippets, path])
  const gaKey = snippets.filter((x) => x.type === 'gtag').map((x) => x.gaId).join(',')
  useEffect(() => {
    document.querySelectorAll('[data-seo-group^="s-"]').forEach((n) => n.remove())
    for (const x of snippets) if (x.type === 'code') inject(x.code, `s-${x.id}`, x.where)
  }, [snippets])
  useEffect(() => {
    const ids = gaKey.split(',').filter((id) => /^[A-Za-z0-9-]{5,30}$/.test(id))
    if (!ids.length) return
    window.dataLayer = window.dataLayer || []
    window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments) }
    window.__rmGa = window.__rmGa || {}
    for (const id of ids) {
      if (!window.__rmGa[id]) {
        window.__rmGa[id] = true
        window.gtag('js', new Date())
        window.gtag('config', id, { send_page_view: false })
        const el = document.createElement('script')
        el.async = true
        el.src = `https://www.googletagmanager.com/gtag/js?id=${id}`
        document.head.appendChild(el)
      }
      window.gtag('event', 'page_view', { send_to: id, page_path: pathname, page_title: document.title })
    }
  }, [gaKey, pathname])

  // custom code for every page
  useEffect(() => {
    inject(site.headCode, 'g-head', 'head')
    inject(site.bodyStartCode, 'g-bs', 'bodyStart')
    inject(site.bodyEndCode, 'g-be', 'bodyEnd')
  }, [site.headCode, site.bodyStartCode, site.bodyEndCode])
  // custom code for this page only
  useEffect(() => {
    inject(page.headCode, 'p-head', 'head')
    inject(page.bodyStartCode, 'p-bs', 'bodyStart')
    inject(page.bodyEndCode, 'p-be', 'bodyEnd')
  }, [path, page.headCode, page.bodyStartCode, page.bodyEndCode])

  useEffect(() => {
    const s = resolveSeo(path, seo)
    const abs = (u) => (!u ? '' : /^https?:/i.test(u) ? u : new URL(u, window.location.origin).href)
    const base = import.meta.env.BASE_URL.replace(/\/$/, '')
    const url = `${window.location.origin}${base}${path === '/' ? (base ? '' : '/') : path}`

    document.title = s.title
    setMeta('name', 'description', s.description)
    setMeta('name', 'keywords', s.keywords)
    setMeta('name', 'robots', s.noindex || s.site.blockAll ? 'noindex, nofollow' : 'index, follow')
    setLink('canonical', url)
    setMeta('property', 'og:type', 'website')
    setMeta('property', 'og:site_name', s.site.siteName)
    setMeta('property', 'og:title', s.title)
    setMeta('property', 'og:description', s.description)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', abs(s.image))
    setMeta('name', 'twitter:card', s.image ? 'summary_large_image' : 'summary')
    setMeta('name', 'twitter:title', s.title)
    setMeta('name', 'twitter:description', s.description)
    setMeta('name', 'twitter:image', abs(s.image))
    setMeta('name', 'twitter:site', s.site.twitter)
  }, [path, seo])

  return null
}
