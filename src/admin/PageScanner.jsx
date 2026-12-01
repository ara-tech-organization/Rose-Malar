import { useEffect, useRef } from 'react'
import { siteUrl } from './sitePages'

/** Loads a page invisibly and lists every text, link and image on it. */
export default function PageScanner({ slug, onDone }) {
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  function onLoad(e) {
    const win = e.target.contentWindow
    let last = -1
    let stable = 0
    let tries = 0
    const tick = () => {
      tries++
      let res
      try {
        res = win.__cmsScan?.()
      } catch {
        res = null
      }
      const n = res ? res.texts.length + res.images.length + res.links.length : 0
      stable = n > 0 && n === last ? stable + 1 : 0
      last = n
      if ((res && stable >= 2) || tries > 14) return onDone(res || { texts: [], images: [], links: [] })
      timer.current = setTimeout(tick, 700)
    }
    timer.current = setTimeout(tick, 900)
  }
  return <iframe title="scan" name="rm-scan" className="ad-scan" src={siteUrl(slug)} onLoad={onLoad} aria-hidden="true" tabIndex={-1} />
}
