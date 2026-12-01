import { useEffect, useMemo, useRef, useState } from 'react'
import { useCms } from '../cms/CmsContext'
import MediaPicker from '../cms/MediaPicker'
import { CODE_FIELDS, resolveSeo, scoreSeo, SEO_DEFAULT_SITE, SEO_PAGES } from '../data/seoDefaults'
import { Icon } from './Icon'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'

const FIELDS = ['title', 'description', 'keywords', 'image', ...CODE_FIELDS]
const WHERE = { head: 'Header (<head>)', bodyStart: 'Body (<body>)' }

function Ring({ score, tone, size = 46 }) {
  const r = (size - 8) / 2
  const c = 2 * Math.PI * r
  return (
    <span className={`seo-ring seo-ring--${tone}`} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="seo-ring-bg" />
        <circle cx={size / 2} cy={size / 2} r={r} className="seo-ring-fg" strokeDasharray={`${(c * score) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <b>{score}</b>
    </span>
  )
}

export default function SeoPage() {
  const toast = useToast()
  const ask = useConfirm()
  const { saved, saveLists, refresh } = useCms()
  const seo = useMemo(() => saved.lists?.seo || {}, [saved.lists?.seo])
  const site = { ...SEO_DEFAULT_SITE, ...(seo.site || {}) }

  const rows = useMemo(() => {
    const items = SEO_PAGES.map((p) => resolveSeo(p.path, seo))
    return items.map((it) => ({ ...it, rate: scoreSeo(it, items) }))
  }, [seo])
  const indexed = rows.filter((r) => !r.noindex)
  const avg = Math.round(indexed.reduce((n, r) => n + r.rate.score, 0) / (indexed.length || 1))
  const avgTone = avg >= 80 ? 'good' : avg >= 50 ? 'mid' : 'bad'

  const [openPath, setOpenPath] = useState(SEO_PAGES[0].path)
  const [form, setForm] = useState(null) // draft of the page being edited
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [siteForm, setSiteForm] = useState(site)
  const snippets = useMemo(() => (Array.isArray(seo.snippets) ? seo.snippets : []), [seo.snippets])
  const [ddOpen, setDdOpen] = useState(false)
  const ddRef = useRef(null)
  useEffect(() => {
    const close = (e) => ddRef.current && !ddRef.current.contains(e.target) && setDdOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const [sn, setSn] = useState({ type: 'gtag', all: true, pages: [], where: 'head', code: '', gaId: '' })

  const start = (path) => {
    const r = rows.find((x) => x.path === path)
    const mine = seo.pages?.[path] || {}
    setOpenPath(path)
    setForm({ title: mine.title ?? '', description: mine.description ?? '', keywords: mine.keywords ?? '', image: mine.image ?? '', headCode: mine.headCode ?? '', bodyStartCode: mine.bodyStartCode ?? '', bodyEndCode: mine.bodyEndCode ?? '', noindex: mine.noindex === undefined ? r.noindex : mine.noindex })
  }
  const cur = form ? rows.find((r) => r.path === openPath) : null

  // live preview and score of what is typed (before saving)
  const live = useMemo(() => {
    if (!form) return null
    const draft = { ...seo, pages: { ...(seo.pages || {}), [openPath]: form } }
    const items = SEO_PAGES.map((p) => resolveSeo(p.path, draft))
    const it = items.find((x) => x.path === openPath)
    return { it, rate: scoreSeo(it, items) }
  }, [form, seo, openPath])

  async function put(next, msg) {
    setBusy(true)
    try {
      await saveLists({ ...saved.lists, seo: next })
      toast(msg)
    } catch (e) {
      toast(e.message, 'err')
    }
    setBusy(false)
  }

  const savePage = () => {
    const entry = {}
    for (const f of FIELDS) if (form[f].trim()) entry[f] = form[f].trim()
    const base = SEO_PAGES.find((p) => p.path === openPath)
    if (form.noindex !== !!base.noindex) entry.noindex = form.noindex
    const pages = { ...(seo.pages || {}) }
    if (Object.keys(entry).length) pages[openPath] = entry
    else delete pages[openPath]
    return put({ ...seo, pages }, 'SEO saved. The website is updated.')
  }
  const removePage = async (path, label) => {
    if (!(await ask({ title: `Delete the SEO settings for ${label}?`, message: 'The page goes back to its original title, description and keywords.', confirmText: 'Delete', tone: 'danger' }))) return
    const pages = { ...(seo.pages || {}) }
    delete pages[path]
    await put({ ...seo, pages }, `${label} is back to the original SEO`)
    if (path === openPath) setForm(null)
  }
  const saveSite = () => put({ ...seo, site: { siteName: siteForm.siteName.trim() || SEO_DEFAULT_SITE.siteName, image: siteForm.image.trim(), twitter: siteForm.twitter.trim(), blockAll: !!siteForm.blockAll, gaId: siteForm.gaId.trim(), headCode: siteForm.headCode.trim(), bodyStartCode: siteForm.bodyStartCode.trim(), bodyEndCode: siteForm.bodyEndCode.trim() } }, 'Site SEO saved')

  async function addSnippet() {
    const code = sn.code.trim()
    const gaId = sn.gaId.trim()
    if (sn.type === 'gtag' && !/^[A-Za-z0-9-]{5,30}$/.test(gaId)) return toast('Type a valid Google tag ID, like G-XXXXXXXXXX', 'err')
    if (sn.type === 'code' && !code) return toast('Paste the code first', 'err')
    if (!sn.all && !sn.pages.length) return toast('Choose at least one page, or All pages', 'err')
    const item = { id: Date.now().toString(36), type: sn.type, pages: sn.all ? 'all' : sn.pages, where: sn.type === 'gtag' ? 'head' : sn.where, code: sn.type === 'code' ? code : '', gaId: sn.type === 'gtag' ? gaId : '' }
    await put({ ...seo, snippets: [...snippets, item] }, 'Added. The website is updated.')
    setSn({ ...sn, code: '', gaId: '' })
  }
  const toggleSnippet = (id) => put({ ...seo, snippets: snippets.map((x) => (x.id === id ? { ...x, off: !x.off } : x)) }, 'Updated')
  const removeSnippet = async (id) => {
    if (!(await ask({ title: 'Delete this code?', message: 'It stops running on the website.', confirmText: 'Delete', tone: 'danger' }))) return
    await put({ ...seo, snippets: snippets.filter((x) => x.id !== id) }, 'Deleted')
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const count = (k, lo, hi) => {
    const n = form[k].length || (cur ? cur[k].length : 0)
    return <small className={`seo-count ${n >= lo && n <= hi ? 'ok' : n ? 'warn' : ''}`}>{n} / {lo}–{hi}</small>
  }

  return (
    <>
      <header className="seo-hero">
        <span className="seo-hero-icon"><Icon name="search" size={26} /></span>
        <div className="seo-hero-text">
          <h1>SEO</h1>
          <p>How your pages look on Google and when shared.</p>
        </div>
        <div className="seo-hero-stats">
          <div className="seo-stat seo-stat--rate">
            <Ring score={avg} tone={avgTone} size={52} />
            <div><strong>{avg >= 80 ? 'Good' : avg >= 50 ? 'Needs work' : 'Poor'}</strong><small>Website rating</small></div>
          </div>
          <div className="seo-stat"><b>{indexed.length}</b><small>Pages on Google</small></div>
          <div className="seo-stat"><b>{rows.filter((r) => r.edited).length}</b><small>Pages edited</small></div>
          <div className="seo-stat"><b>{snippets.filter((x) => !x.off).length}</b><small>Code snippets</small></div>
        </div>
      </header>

      <div className="seo-top">
        <section className="ad-card seo-site seo-site--new">
          <header className="seo-card-head"><h2>Whole website</h2><p>Settings shared by every page.</p></header>
          <div className="seo-site-body">
            <div className="seo-share">
              <span className="seo-share-img">{siteForm.image ? <img src={siteForm.image} alt="" /> : <Icon name="image" size={28} />}</span>
              <div>
                <strong>Default share picture</strong>
                <small>Shown on WhatsApp and Facebook when a page has no picture.</small>
                <div className="seo-share-btns">
                  <button type="button" className="ad-btn" onClick={() => setPicking('site')}><Icon name="image" size={15} /> {siteForm.image ? 'Change' : 'Choose'}</button>
                  {siteForm.image && <button type="button" className="ad-btn" onClick={() => setSiteForm({ ...siteForm, image: '' })}>Remove</button>}
                </div>
              </div>
            </div>
            <div className="seo-site-fields">
              <label>Website name<input type="text" value={siteForm.siteName} onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })} /></label>
              <label>Twitter / X name<input type="text" value={siteForm.twitter} placeholder="@yourname" onChange={(e) => setSiteForm({ ...siteForm, twitter: e.target.value })} /></label>
              <label className={`seo-hide ${siteForm.blockAll ? 'is-on' : ''}`}>
                <span><strong>Hide the whole website from Google</strong><small>Turn on only while the site is not ready to be found.</small></span>
                <span className="seo-sw"><input type="checkbox" checked={!!siteForm.blockAll} onChange={(e) => setSiteForm({ ...siteForm, blockAll: e.target.checked })} /><i /></span>
              </label>
            </div>
          </div>
          <footer className="seo-card-foot"><button type="button" className="ad-btn ad-btn--primary" disabled={busy} onClick={saveSite}>Save website settings</button></footer>
        </section>
      </div>

      <section className="ad-card seo-track">
      <div className="seo-code seo-code--solo">
        <h3>Tracking and custom code</h3>
        <div className="seo-sn-form">
          <div className="seo-sn-row">
            <span className="seo-sn-lbl">Type</span>
            <div className="seo-seg">
              {[['gtag', 'Google tag (gtag)'], ['code', 'Custom code']].map(([v, l]) => <button key={v} type="button" className={sn.type === v ? 'on' : ''} onClick={() => setSn({ ...sn, type: v })}>{l}</button>)}
            </div>
          </div>
          <div className="seo-sn-row">
            <span className="seo-sn-lbl">Pages</span>
            <div className="seo-dd" ref={ddRef}>
              <button type="button" className="seo-dd-btn" aria-expanded={ddOpen} onClick={() => setDdOpen(!ddOpen)}>
                <span>{sn.all ? 'All pages' : sn.pages.map((x) => SEO_PAGES.find((q) => q.path === x)?.label).join(', ')}</span>
                <Icon name="down" size={15} />
              </button>
              {ddOpen && (
                <div className="seo-dd-menu">
                  <label className="seo-dd-item seo-dd-all"><input type="checkbox" checked={sn.all} onChange={() => setSn({ ...sn, all: true, pages: [] })} /> All pages</label>
                  {SEO_PAGES.map((p) => (
                    <label key={p.path} className="seo-dd-item"><input type="checkbox" checked={!sn.all && sn.pages.includes(p.path)} onChange={() => {
                      const pages = sn.pages.includes(p.path) ? sn.pages.filter((x) => x !== p.path) : [...sn.pages, p.path]
                      setSn({ ...sn, all: pages.length === 0, pages })
                    }} /> {p.label}</label>
                  ))}
                </div>
              )}
            </div>
          </div>
          {sn.type === 'code' && (
            <div className="seo-sn-row">
              <span className="seo-sn-lbl">Put it in</span>
              <div className="seo-seg">
                {Object.entries(WHERE).map(([v, l]) => <button key={v} type="button" className={sn.where === v ? 'on' : ''} onClick={() => setSn({ ...sn, where: v })}>{l}</button>)}
              </div>
            </div>
          )}
          {sn.type === 'gtag'
            ? <label>Google tag ID<input type="text" value={sn.gaId} placeholder="G-XXXXXXXXXX" onChange={(e) => setSn({ ...sn, gaId: e.target.value })} /></label>
            : <label>Code<textarea rows="4" spellCheck="false" value={sn.code} placeholder={'<meta name="google-site-verification" content="..." />'} onChange={(e) => setSn({ ...sn, code: e.target.value })} /></label>}
          <div className="seo-sn-foot"><small>Paste code only from sources you trust.</small><button type="button" className="ad-btn ad-btn--primary" disabled={busy} onClick={addSnippet}><Icon name="plus" size={15} /> Add</button></div>
        </div>

        {snippets.length > 0 && (
          <ul className="seo-sn-list">
            {snippets.map((x) => (
              <li key={x.id} className={x.off ? 'is-off' : ''}>
                <div>
                  <strong>{x.type === 'gtag' ? `Google tag ${x.gaId}` : WHERE[x.where] || 'Body (<body>)'}</strong>
                  <small>{x.pages === 'all' ? 'All pages' : x.pages.map((p) => SEO_PAGES.find((q) => q.path === p)?.label || p).join(', ')}</small>
                  {x.type === 'code' && <code>{x.code.length > 90 ? `${x.code.slice(0, 90)}...` : x.code}</code>}
                </div>
                <label className="seo-sw" title={x.off ? 'Turned off' : 'Running'}><input type="checkbox" checked={!x.off} onChange={() => toggleSnippet(x.id)} /><i /></label>
                <button type="button" className="ad-btn ad-btn--danger" disabled={busy} onClick={() => removeSnippet(x.id)}><Icon name="trash" size={14} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      </section>

      <div className="seo-grid">
        <section className="ad-card seo-list">
          <header className="seo-list-head">
            <div><h2>Pages</h2><small>{rows.length} pages · click a page to edit</small></div>
            <button type="button" className="ad-btn seo-refresh" onClick={async () => { setForm(null); setDdOpen(false); await refresh(); toast('Refreshed. No page is selected.') }}><Icon name="undo" size={14} /> Refresh</button>
          </header>
          <ul className="seo-rows">
            {rows.map((r) => (
              <li key={r.path} className={`seo-row ${r.path === openPath && form ? 'is-open' : ''}`}>
                <button type="button" className="seo-row-main" onClick={() => start(r.path)}>
                  <Ring score={r.rate.score} tone={r.rate.tone} size={44} />
                  <span className="seo-row-text">
                    <span className="seo-row-top"><strong>{r.label}</strong><small>{r.path}</small>{r.noindex && <em className="seo-tag">hidden</em>}{r.edited && <em className="seo-tag seo-tag--ed">edited</em>}</span>
                    <span className="seo-row-title">{r.title}</span>
                    <span className={`seo-row-rate seo-row-rate--${r.rate.tone}`}>{r.rate.label}</span>
                  </span>
                </button>
                <div className="seo-act">
                  <button type="button" className="ad-iconbtn seo-ib" aria-label={`Edit ${r.label}`} title="Edit" onClick={() => start(r.path)}><Icon name="edit" size={16} /></button>
                  <button type="button" className="ad-iconbtn seo-ib seo-ib--del" aria-label={`Delete SEO of ${r.label}`} disabled={!r.edited || busy} title={r.edited ? 'Delete my SEO settings' : 'Nothing to delete'} onClick={() => removePage(r.path, r.label)}><Icon name="trash" size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="ad-card seo-edit">
          {!form ? (
            <div className="seo-empty">
              <span className="seo-empty-icon"><Icon name="search" size={30} /></span>
              <h3>Select a page to edit</h3>
              <p>Pick any page from the list to change how it looks on Google and when shared.</p>
              <ul className="seo-empty-tips">
                <li><Icon name="text" size={15} /> Title and description</li>
                <li><Icon name="image" size={15} /> Share picture</li>
                <li><Icon name="eye" size={15} /> Show or hide on Google</li>
                <li><Icon name="spark" size={15} /> Live preview and rating</li>
              </ul>
            </div>
          ) : (
            <>
              <header className="seo-edit-head">
                <div><h2>{cur.label}</h2><small>{cur.path}</small></div>
                <Ring score={live.rate.score} tone={live.rate.tone} />
              </header>

              <div className="seo-snip">
                <small>How it looks on Google</small>
                <cite>{window.location.host}{import.meta.env.BASE_URL.replace(/\/$/, '')}{cur.path === '/' ? '' : cur.path}</cite>
                <h4>{live.it.title}</h4>
                <p>{live.it.description}</p>
              </div>

              <div className="ad-form">
                <label>Page title {count('title', 30, 60)}<input type="text" value={form.title} placeholder={SEO_PAGES.find((p) => p.path === openPath).title} onChange={(e) => set('title', e.target.value)} /></label>
                <label>Description {count('description', 70, 160)}<textarea rows="3" value={form.description} placeholder={SEO_PAGES.find((p) => p.path === openPath).description} onChange={(e) => set('description', e.target.value)} /></label>
                <label>Keywords (separate with commas)<input type="text" value={form.keywords} placeholder={SEO_PAGES.find((p) => p.path === openPath).keywords} onChange={(e) => set('keywords', e.target.value)} /></label>
                <label>Share picture
                  <span className="seo-pick"><input type="text" value={form.image} placeholder={site.image || 'Pick a picture'} onChange={(e) => set('image', e.target.value)} /><button type="button" className="ad-btn" onClick={() => setPicking('page')}><Icon name="image" size={15} /> Choose</button></span>
                </label>
                <label className="seo-block"><input type="checkbox" checked={!form.noindex} onChange={(e) => set('noindex', !e.target.checked)} /> Show this page on Google</label>
              </div>


              <ul className="seo-checks">
                {live.rate.checks.map((c) => <li key={c.id} className={c.ok ? 'ok' : c.got ? 'mid' : 'bad'}><Icon name={c.ok ? 'check' : 'x'} size={14} />{c.tip}</li>)}
              </ul>

              <div className="seo-foot">
                <button type="button" className="ad-btn" onClick={() => setForm(null)}>Close</button>
                <button type="button" className="ad-btn ad-btn--primary" disabled={busy} onClick={savePage}>{busy ? 'Saving…' : 'Save SEO'}</button>
              </div>
            </>
          )}
        </section>
      </div>

      {picking && <MediaPicker accept="image" onClose={() => setPicking(false)} onPick={(m) => { if (picking === 'site') setSiteForm((s) => ({ ...s, image: m.url })); else set('image', m.url); setPicking(false) }} />}
    </>
  )
}
