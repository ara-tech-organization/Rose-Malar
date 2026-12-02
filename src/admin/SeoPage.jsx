import { useEffect, useMemo, useRef, useState } from 'react'
import { useCms } from '../cms/CmsContext'
import MediaPicker from '../cms/MediaPicker'
import { CODE_FIELDS, resolveSeo, scoreSeo, SEO_DEFAULT_SITE, SEO_PAGES } from '../data/seoDefaults'
import { Icon } from './Icon'
import { TitleIcon } from './pages'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import './seo-google.css'

const FIELDS = ['title', 'description', 'keywords', 'image', ...CODE_FIELDS]
const WHERE = { head: 'Header (<head>)', bodyStart: 'Body (<body>)' }
const TABS = [
  { id: 'pages', label: 'Pages' },
  { id: 'tracking', label: 'Tracking & code' },
  { id: 'site', label: 'Site settings' },
]
const FILTERS = [['all', 'All'], ['good', 'Good'], ['mid', 'Needs work'], ['bad', 'Poor']]

/** Search Console style status mark: check, warning or error. */
function Status({ tone, size = 20 }) {
  const path = tone === 'good' ? 'M7 12.5l3.2 3.2L17 8.8' : tone === 'mid' ? 'M12 7.5v5.5M12 16.5h.01' : 'M8.5 8.5l7 7M15.5 8.5l-7 7'
  return (
    <span className={`gs-status gs-status--${tone}`} style={{ width: size, height: size }} title={tone === 'good' ? 'Good' : tone === 'mid' ? 'Needs work' : 'Poor'}>
      <svg viewBox="0 0 24 24" width={size - 6} height={size - 6} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    </span>
  )
}

/** Ring with the score in the middle. */
function Donut({ score, tone }) {
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <span className={`gs-donut gs-donut--${tone}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className="gs-donut-bg" />
        <circle cx="32" cy="32" r={r} className="gs-donut-fg" strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 32 32)" />
      </svg>
      <b>{score}</b>
    </span>
  )
}

const hostOf = () => window.location.host
const crumbs = (path) => [hostOf(), ...import.meta.env.BASE_URL.split('/').filter(Boolean), ...path.split('/').filter(Boolean)]

/** How the page shows in Google results. */
function Serp({ it }) {
  return (
    <div className="gs-serp">
      <div className="gs-serp-top">
        <span className="gs-serp-fav">{(it.site.siteName || 'R')[0]}</span>
        <div>
          <b>{it.site.siteName}</b>
          <cite>{crumbs(it.path).join(' › ')}</cite>
        </div>
      </div>
      <h4>{it.title}</h4>
      <p>{it.description}</p>
    </div>
  )
}

/** How a shared link looks on WhatsApp and Facebook. */
function ShareCard({ it }) {
  return (
    <div className="gs-share">
      <div className="gs-share-img">{it.image ? <img src={it.image} alt="" /> : <Icon name="image" size={30} />}</div>
      <div className="gs-share-text">
        <small>{hostOf().toUpperCase()}</small>
        <b>{it.title}</b>
        <span>{it.description}</span>
      </div>
    </div>
  )
}

function Meter({ n, lo, hi }) {
  const tone = !n ? 'none' : n > hi ? 'bad' : n >= lo ? 'good' : 'mid'
  return (
    <span className={`gs-meter gs-meter--${tone}`} title={`${n} letters. Best: ${lo}–${hi}`}>
      <span className="gs-meter-bar"><i style={{ width: `${Math.min(100, (n / hi) * 100)}%` }} /></span>
      <small>{n} / {hi}</small>
    </span>
  )
}

export default function SeoPage() {
  const toast = useToast()
  const ask = useConfirm()
  const { saved, saveLists, refresh } = useCms()
  const seo = useMemo(() => saved.lists?.seo || {}, [saved.lists?.seo])
  const site = useMemo(() => ({ ...SEO_DEFAULT_SITE, ...(seo.site || {}) }), [seo.site])
  const snippets = useMemo(() => (Array.isArray(seo.snippets) ? seo.snippets : []), [seo.snippets])

  const rows = useMemo(() => {
    const items = SEO_PAGES.map((p) => resolveSeo(p.path, seo))
    return items.map((it) => ({ ...it, rate: scoreSeo(it, items) }))
  }, [seo])
  const indexed = rows.filter((r) => !r.noindex)
  const avg = Math.round(indexed.reduce((n, r) => n + r.rate.score, 0) / (indexed.length || 1))
  const avgTone = avg >= 80 ? 'good' : avg >= 50 ? 'mid' : 'bad'
  const issues = indexed.reduce((n, r) => n + r.rate.checks.filter((c) => !c.ok).length, 0)

  const [tab, setTab] = useState(() => { const t = localStorage.getItem('rm-seo-tab'); return TABS.some((x) => x.id === t) ? t : 'pages' })
  const go = (t) => { setTab(t); localStorage.setItem('rm-seo-tab', t) }
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [openPath, setOpenPath] = useState(null) // page shown in the editor drawer
  const [form, setForm] = useState(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [siteForm, setSiteForm] = useState(site)
  const [sn, setSn] = useState({ type: 'gtag', all: true, pages: [], where: 'head', code: '', gaId: '' })
  const [ddOpen, setDdOpen] = useState(false)
  const ddRef = useRef(null)

  useEffect(() => {
    const close = (e) => ddRef.current && !ddRef.current.contains(e.target) && setDdOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((r) => (filter === 'all' || r.rate.tone === filter) && (!needle || `${r.label} ${r.path} ${r.title}`.toLowerCase().includes(needle)))
  }, [rows, filter, q])
  const countOf = (f) => (f === 'all' ? rows.length : rows.filter((r) => r.rate.tone === f).length)

  const start = (path) => {
    const r = rows.find((x) => x.path === path)
    const mine = seo.pages?.[path] || {}
    setOpenPath(path)
    setForm({ title: mine.title ?? '', description: mine.description ?? '', keywords: mine.keywords ?? '', image: mine.image ?? '', headCode: mine.headCode ?? '', bodyStartCode: mine.bodyStartCode ?? '', bodyEndCode: mine.bodyEndCode ?? '', noindex: mine.noindex === undefined ? r.noindex : mine.noindex })
  }
  const close = () => { setForm(null); setOpenPath(null) }
  const cur = form ? rows.find((r) => r.path === openPath) : null
  const base = openPath ? SEO_PAGES.find((p) => p.path === openPath) : null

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
  const savePage = async () => {
    const entry = {}
    for (const f of FIELDS) if (form[f].trim()) entry[f] = form[f].trim()
    if (form.noindex !== !!base.noindex) entry.noindex = form.noindex
    const pages = { ...(seo.pages || {}) }
    if (Object.keys(entry).length) pages[openPath] = entry
    else delete pages[openPath]
    await put({ ...seo, pages }, 'SEO saved. The website is updated.')
  }
  const removePage = async (path, label) => {
    if (!(await ask({ title: `Reset the SEO of ${label}?`, message: 'The page goes back to its original title, description and keywords.', confirmText: 'Reset', tone: 'danger' }))) return
    const pages = { ...(seo.pages || {}) }
    delete pages[path]
    await put({ ...seo, pages }, `${label} is back to the original SEO`)
    if (path === openPath) close()
  }
  const saveSite = () => put({ ...seo, site: { ...(seo.site || {}), siteName: siteForm.siteName.trim() || SEO_DEFAULT_SITE.siteName, image: siteForm.image.trim(), twitter: siteForm.twitter.trim(), blockAll: !!siteForm.blockAll } }, 'Site settings saved')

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

  return (
    <div className="gs">
      <header className="gs-head">
        <div>
          <h1><TitleIcon name="search" lead />SEO</h1>
          <p>Search appearance of your website</p>
        </div>
        <a className="gs-link" href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer"><Icon name="ext" size={15} /> View website</a>
      </header>

      <section className="gs-summary">
        <div className={`gs-card gs-card--score gs-card--${avgTone}`}>
          <Donut score={avg} tone={avgTone} />
          <div className="gs-score-text">
            <span className="gs-card-label">SEO score</span>
            <strong>{avg >= 80 ? 'Good' : avg >= 50 ? 'Needs work' : 'Poor'}</strong>
            <small>{avg} out of 100</small>
          </div>
        </div>
        <div className="gs-card"><span className="gs-card-label">Pages on Google</span><b>{indexed.length}</b><small>of {rows.length} pages</small></div>
        <div className="gs-card"><span className="gs-card-label">Things to improve</span><b className={issues ? 'is-warn' : 'is-ok'}>{issues}</b><small>{issues ? 'across your pages' : 'all clear'}</small></div>
        <div className="gs-card"><span className="gs-card-label">Pages you edited</span><b>{rows.filter((r) => r.edited).length}</b><small>{snippets.filter((x) => !x.off).length} code snippet{snippets.filter((x) => !x.off).length === 1 ? '' : 's'} running</small></div>
      </section>

      <nav className="gs-tabs" role="tablist">
        {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>{t.label}</button>)}
      </nav>

      {tab === 'pages' && (
        <section className="gs-panel">
          <div className="gs-toolbar">
            <div className="gs-chips">
              {FILTERS.map(([f, l]) => <button key={f} type="button" className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{l}<b>{countOf(f)}</b></button>)}
            </div>
            <label className="gs-search"><Icon name="search" size={16} /><input placeholder="Search pages" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <button type="button" className="gs-btn gs-btn--icon" aria-label="Refresh" data-tip="Refresh" onClick={async () => { close(); await refresh(); toast('Refreshed') }}><Icon name="refresh" size={17} /></button>
          </div>

          <table className="gs-table">
            <thead><tr><th /><th>Page</th><th>Title on Google</th><th>Score</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.path} className={r.path === openPath ? 'is-open' : ''} onClick={() => start(r.path)}>
                  <td className="gs-td-status"><Status tone={r.rate.tone} /></td>
                  <td>
                    <strong>{r.label}</strong>
                    <small>{r.path}</small>
                    {r.noindex && <em className="gs-tag">Hidden</em>}
                    {r.edited && <em className="gs-tag gs-tag--blue">Edited</em>}
                  </td>
                  <td className="gs-td-title">{r.title}</td>
                  <td>
                    <span className="gs-score"><i className={`gs-score-bar gs-score-bar--${r.rate.tone}`}><u style={{ width: `${r.rate.score}%` }} /></i><b>{r.rate.score}</b></span>
                  </td>
                  <td className="gs-td-act" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="gs-icon" title="Edit" aria-label={`Edit ${r.label}`} onClick={() => start(r.path)}><Icon name="edit" size={17} /></button>
                    <button type="button" className="gs-icon gs-icon--del" title={r.edited ? 'Reset to original' : 'Nothing to reset'} aria-label={`Reset ${r.label}`} disabled={!r.edited || busy} onClick={() => removePage(r.path, r.label)}><Icon name="trash" size={17} /></button>
                  </td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan="5" className="gs-none">No pages match.</td></tr>}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'tracking' && (
        <section className="gs-panel gs-pad">
          <h2>Add tracking or custom code</h2>
          <p className="gs-sub">Add your Google tag, verification tags or any code. Choose the pages and where it goes.</p>
          <div className="gs-form">
            <div className="gs-row">
              <span className="gs-lbl">Type</span>
              <div className="gs-seg">
                {[['gtag', 'Google tag (gtag)'], ['code', 'Custom code']].map(([v, l]) => <button key={v} type="button" className={sn.type === v ? 'on' : ''} onClick={() => setSn({ ...sn, type: v })}>{l}</button>)}
              </div>
            </div>
            <div className="gs-row">
              <span className="gs-lbl">Pages</span>
              <div className="gs-dd" ref={ddRef}>
                <button type="button" className="gs-dd-btn" aria-expanded={ddOpen} onClick={() => setDdOpen(!ddOpen)}>
                  <span>{sn.all ? 'All pages' : sn.pages.map((x) => SEO_PAGES.find((p) => p.path === x)?.label).join(', ')}</span>
                  <Icon name="down" size={15} />
                </button>
                {ddOpen && (
                  <div className="gs-dd-menu">
                    <label className="gs-dd-item gs-dd-all"><input type="checkbox" checked={sn.all} onChange={() => setSn({ ...sn, all: true, pages: [] })} /> All pages</label>
                    {SEO_PAGES.map((p) => (
                      <label key={p.path} className="gs-dd-item"><input type="checkbox" checked={!sn.all && sn.pages.includes(p.path)} onChange={() => {
                        const pages = sn.pages.includes(p.path) ? sn.pages.filter((x) => x !== p.path) : [...sn.pages, p.path]
                        setSn({ ...sn, all: pages.length === 0, pages })
                      }} /> {p.label}</label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {sn.type === 'code' && (
              <div className="gs-row">
                <span className="gs-lbl">Put it in</span>
                <div className="gs-seg">
                  {Object.entries(WHERE).map(([v, l]) => <button key={v} type="button" className={sn.where === v ? 'on' : ''} onClick={() => setSn({ ...sn, where: v })}>{l}</button>)}
                </div>
              </div>
            )}
            <div className="gs-row gs-row--top">
              <span className="gs-lbl">{sn.type === 'gtag' ? 'Google tag ID' : 'Code'}</span>
              {sn.type === 'gtag'
                ? <input className="gs-input" type="text" value={sn.gaId} placeholder="G-XXXXXXXXXX" onChange={(e) => setSn({ ...sn, gaId: e.target.value })} />
                : <textarea className="gs-input gs-code" rows="4" spellCheck="false" value={sn.code} placeholder={'<meta name="google-site-verification" content="..." />'} onChange={(e) => setSn({ ...sn, code: e.target.value })} />}
            </div>
            <div className="gs-foot"><small>Paste code only from sources you trust.</small><button type="button" className="gs-btn gs-btn--primary" disabled={busy} onClick={addSnippet}><Icon name="plus" size={15} /> Add</button></div>
          </div>

          {snippets.length > 0 && (
            <>
              <h3 className="gs-h3">Running on your website <span>{snippets.length}</span></h3>
              <ul className="gs-snips">
                {snippets.map((x) => (
                  <li key={x.id} className={x.off ? 'is-off' : ''}>
                    <span className="gs-snip-ico"><Icon name={x.type === 'gtag' ? 'spark' : 'text'} size={17} /></span>
                    <div>
                      <strong>{x.type === 'gtag' ? `Google tag ${x.gaId}` : (WHERE[x.where] || 'Body (<body>)')}</strong>
                      <small>{x.pages === 'all' ? 'All pages' : x.pages.map((p) => SEO_PAGES.find((q) => q.path === p)?.label || p).join(', ')}</small>
                      {x.type === 'code' && <code>{x.code.length > 100 ? `${x.code.slice(0, 100)}...` : x.code}</code>}
                    </div>
                    <label className="gs-sw" title={x.off ? 'Turned off' : 'Running'}><input type="checkbox" checked={!x.off} onChange={() => toggleSnippet(x.id)} /><i /></label>
                    <button type="button" className="gs-icon gs-icon--del" aria-label="Delete" disabled={busy} onClick={() => removeSnippet(x.id)}><Icon name="trash" size={17} /></button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === 'site' && (
        <section className="gs-panel gs-pad">
          <h2>Site settings</h2>
          <p className="gs-sub">Settings shared by every page.</p>
          <div className="gs-site">
            <div className="gs-site-pic">
              <span className="gs-share-img gs-share-img--sq">{siteForm.image ? <img src={siteForm.image} alt="" /> : <Icon name="image" size={28} />}</span>
              <div>
                <strong>Default share picture</strong>
                <small>Shown on WhatsApp and Facebook when a page has no picture of its own.</small>
                <div className="gs-actions">
                  <button type="button" className="gs-btn" onClick={() => setPicking('site')}><Icon name="image" size={15} /> {siteForm.image ? 'Change' : 'Choose'}</button>
                  {siteForm.image && <button type="button" className="gs-btn" onClick={() => setSiteForm({ ...siteForm, image: '' })}>Remove</button>}
                </div>
              </div>
            </div>
            <div className="gs-site-fields">
              <label>Website name<input className="gs-input" type="text" value={siteForm.siteName} onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })} /></label>
              <label>Twitter / X name<input className="gs-input" type="text" value={siteForm.twitter} placeholder="@yourname" onChange={(e) => setSiteForm({ ...siteForm, twitter: e.target.value })} /></label>
              <label className={`gs-hide ${siteForm.blockAll ? 'is-on' : ''}`}>
                <span><strong>Hide the whole website from Google</strong><small>Turn on only while the site is not ready to be found.</small></span>
                <span className="gs-sw"><input type="checkbox" checked={!!siteForm.blockAll} onChange={(e) => setSiteForm({ ...siteForm, blockAll: e.target.checked })} /><i /></span>
              </label>
            </div>
          </div>
          <div className="gs-foot gs-foot--end"><button type="button" className="gs-btn gs-btn--primary" disabled={busy} onClick={saveSite}>Save settings</button></div>
        </section>
      )}

      {form && cur && live && (
        <>
          <div className="gs-scrim" />
          <aside className="gs-drawer" role="dialog" aria-label={`Edit SEO of ${cur.label}`}>
            <header className="gs-drawer-head">
              <div>
                <h2>{cur.label}</h2>
                <small>{cur.path}</small>
              </div>
              <span className={`gs-badge gs-badge--${live.rate.tone}`}><Status tone={live.rate.tone} size={18} /> {live.rate.score} · {live.rate.label}</span>
              <button type="button" className="gs-icon" aria-label="Close" onClick={close}><Icon name="x" size={18} /></button>
            </header>

            <div className="gs-drawer-body">
              <div className="gs-block">
                <div className="gs-block-head">
                  <h3>Google results preview</h3>
                </div>
                <Serp it={live.it} />
              </div>

              <div className="gs-fields">
                <label>
                  <span className="gs-fl">Page title <Meter n={live.it.title.length} lo={30} hi={60} /></span>
                  <input className="gs-input" type="text" value={form.title} placeholder={base.title} onChange={(e) => set('title', e.target.value)} />
                </label>
                <label>
                  <span className="gs-fl">Description <Meter n={live.it.description.length} lo={70} hi={160} /></span>
                  <textarea className="gs-input" rows="3" value={form.description} placeholder={base.description} onChange={(e) => set('description', e.target.value)} />
                </label>
                <label>
                  <span className="gs-fl">Keywords <small>separate with commas</small></span>
                  <input className="gs-input" type="text" value={form.keywords} placeholder={base.keywords} onChange={(e) => set('keywords', e.target.value)} />
                </label>
                <div>
                  <span className="gs-fl">Share picture</span>
                  <div className="gs-pick">
                    <input className="gs-input" type="text" value={form.image} placeholder={site.image || 'Choose a picture or paste a link'} onChange={(e) => set('image', e.target.value)} />
                    <button type="button" className="gs-btn" onClick={() => setPicking('page')}><Icon name="image" size={15} /> Choose</button>
                  </div>
                </div>
                <label className="gs-hide gs-hide--sm">
                  <span><strong>Show this page on Google</strong><small>Turn off to ask search engines to skip it.</small></span>
                  <span className="gs-sw"><input type="checkbox" checked={!form.noindex} onChange={(e) => set('noindex', !e.target.checked)} /><i /></span>
                </label>
              </div>

              <div className="gs-block">
                <div className="gs-block-head"><h3>Share preview</h3><small>WhatsApp, Facebook</small></div>
                <ShareCard it={live.it} />
              </div>

              <div className="gs-block">
                <div className="gs-block-head"><h3>Recommendations</h3></div>
                <ul className="gs-reco">
                  {live.rate.checks.map((c) => <li key={c.id}><Status tone={c.ok ? 'good' : c.got ? 'mid' : 'bad'} size={18} /><span>{c.tip}</span></li>)}
                </ul>
              </div>
            </div>

            <footer className="gs-drawer-foot">
              <button type="button" className="gs-btn gs-btn--text gs-btn--danger" disabled={!cur.edited || busy} onClick={() => removePage(cur.path, cur.label)}>Reset to original</button>
              <span />
              <button type="button" className="gs-btn" onClick={close}>Cancel</button>
              <button type="button" className="gs-btn gs-btn--primary" disabled={busy} onClick={savePage}>{busy ? 'Saving…' : 'Save'}</button>
            </footer>
          </aside>
        </>
      )}

      {picking && <MediaPicker accept="image" onClose={() => setPicking(false)} onPick={(m) => { if (picking === 'site') setSiteForm((s) => ({ ...s, image: m.url })); else set('image', m.url); setPicking(false) }} />}
    </div>
  )
}
