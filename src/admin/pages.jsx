import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../cms/api'
import { useCms } from '../cms/CmsContext'
import { pageKey } from '../cms/dom'
import { resolveSeo, scoreSeo, SEO_PAGES } from '../data/seoDefaults'
import MediaPicker, { uploadFile } from '../cms/MediaPicker'
import { SITE_ONLY } from './sitePages'
import PageScanner from './PageScanner'
import { Icon } from './Icon'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import { useAdmin } from './AdminApp'
import './seo-google.css'

const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const initials = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const HUES = ['#9c2f74', '#33327f', '#2a8fa0', '#d9775f', '#5c1952', '#1fa6dd']
const hue = (s) => HUES[[...(s || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]
function ago(d) {
  const m = Math.round((Date.now() - new Date(d)) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return `${Math.round(m / 1440)} d ago`
}

const SCAN_CACHE = {} // pages already read this session

function useLoad(path, { poll } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => api(path).then((d) => { setData(d); setError('') }).catch((e) => setError(e.message)), [path])
  useEffect(() => {
    load()
    if (!poll) return undefined
    const t = setInterval(load, poll)
    const onFocus = () => load()
    const onWs = (e) => e.detail?.type === 'submission' && load()
    window.addEventListener('focus', onFocus)
    window.addEventListener('rm-ws', onWs)
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); window.removeEventListener('rm-ws', onWs) }
  }, [load, poll])
  return { data, setData, error, reload: load }
}

export function TitleIcon({ name, tone, lead }) {
  return <span className={`pg-title-ico ${tone ? `pg-title-ico--${tone}` : ''} ${lead ? 'pg-title-ico--lead' : ''}`} data-ico={name} aria-hidden="true"><Icon name={name} size={22} /></span>
}

export function PageHead({ title, sub, icon, children }) {
  return (
    <div className="ad-pagehead">
      <div className="ad-pagehead-main">
        <div>
          <h1>{icon && <TitleIcon name={icon} lead />}{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}

function Empty({ icon = 'inbox', title, text, children }) {
  return (
    <div className="ad-emptystate">
      <span><Icon name={icon} size={26} /></span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {children}
    </div>
  )
}

function Skeleton({ rows = 3 }) {
  return <div className="ad-skel">{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>
}

/* ---------------- Dashboard ---------------- */
function LineChart({ data }) {
  const max = Math.max(4, ...data.map((d) => d.count))
  const W = 600
  const H = 230
  const pad = { l: 34, r: 12, t: 12, b: 28 }
  const step = (W - pad.l - pad.r) / (data.length - 1 || 1)
  const pt = (d, i) => [pad.l + i * step, pad.t + (H - pad.t - pad.b) * (1 - d.count / max)]
  const pts = data.map(pt)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = `${line} L${pts[pts.length - 1][0]},${H - pad.b} L${pad.l},${H - pad.b} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t))
  return (
    <svg className="ad-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Enquiries received over the last 14 days">
      <defs>
        <linearGradient id="areag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a2a74" stopOpacity=".28" /><stop offset="1" stopColor="#8a2a74" stopOpacity="0" /></linearGradient>
      </defs>
      {[...new Set(ticks)].map((t) => {
        const y = pad.t + (H - pad.t - pad.b) * (1 - t / max)
        return <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#eeeaf0" strokeDasharray="3 5" /><text x={pad.l - 8} y={y + 3} textAnchor="end" fontSize="10" fontWeight="600" fill="#a7a1ab">{t}</text></g>
      })}
      <path d={area} fill="url(#areag)" />
      <path d={line} fill="none" stroke="#5c1952" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => {
        const day = new Date(`${data[i].date}T00:00`)
        return (
          <g key={data[i].date}>
            {data[i].count > 0 && <circle cx={p[0]} cy={p[1]} r="4" fill="#fff" stroke="#5c1952" strokeWidth="2"><title>{`${day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${data[i].count}`}</title></circle>}
            {i % 2 === 0 && <text x={p[0]} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#a7a1ab">{String(day.getDate()).padStart(2, '0')}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function Dashboard({ user }) {
  const navigate = useNavigate()
  const { data: s, error } = useLoad('/admin/stats', { poll: 30000 })
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const st = s?.byStatus || { new: 0, contacted: 0, closed: 0 }
  const total = s?.submissions || 0
  const answered = st.contacted + st.closed
  const rate = total ? Math.round((answered / total) * 100) : 0
  const cards = [
    { value: st.new, label: 'New enquiries', note: st.new ? 'Waiting for a reply' : 'All answered', tone: st.new ? 'warn' : 'ok' },
    { value: total, label: 'Total enquiries', note: 'All time' },
    { value: st.contacted, label: 'Contacted', note: 'Follow-up in progress' },
    { value: st.closed, label: 'Closed', note: 'Completed' },
  ]
  const week = (s?.daily || []).slice(-7).reduce((n, d) => n + d.count, 0)
  const half = Math.PI * 52

  // read every page, then show what matters
  const { content, saved } = useCms()
  const [scans, setScans] = useState(() => ({ ...SCAN_CACHE }))
  const pending = SITE_ONLY.find(([slug]) => !(slug in scans))
  const seo = saved.lists?.seo
  const seoItems = useMemo(() => {
    const items = SEO_PAGES.map((pg) => resolveSeo(pg.path, seo))
    return items.map((it) => ({ ...it, rate: scoreSeo(it, items) }))
  }, [seo])
  // important content, read from the pages themselves
  const own = (it) => it.id !== 'header' && it.id !== 'footer'
  const val = (t, path) => content.texts[pageKey(path, t.key)] ?? content.texts[t.key] ?? t.key
  const isNum = (k) => {
    const x = k.trim()
    if (/^(19|20)\d\d$/.test(x)) return false
    return /^\d{1,3}(,\d{2,3})+\+?$/.test(x) || /^\d+(\.\d+)?\s?[+%]$/.test(x) || /^\d{4,}$/.test(x)
  }
  const numbers = []
  const contacts = []
  const seen = new Set()
  for (const [slug, name, path] of SITE_ONLY) {
    const scan = scans[slug]
    if (!scan) continue
    const texts = scan.texts.filter(own)
    for (const t of texts) {
      if (!isNum(t.key)) continue
      const label = texts.find((o) => o !== t && o.id === t.id && o.group === t.group && !isNum(o.key))
      const id = `${t.key}|${label?.key}`
      if (seen.has(id)) continue
      seen.add(id)
      if (numbers.filter((x) => x.slug === slug).length >= 4) continue // a few from each page, so every page shows up
      numbers.push({ slug, name, value: val(t, path), label: label ? val(label, path) : t.title })
    }
    for (const l of scan.links) {
      if (!/^(tel|mailto):/i.test(l.key) || seen.has(l.key)) continue
      seen.add(l.key)
      contacts.push({ tab: l.id === 'footer' ? 'footer' : 'header', where: l.id === 'footer' ? 'Footer' : 'Header', kind: /^tel/i.test(l.key) ? 'Phone' : 'Email', value: (content.links[l.key] ?? l.key).replace(/^(tel|mailto):/i, '') })
    }
  }
  const reading = pending ? `Reading your pages… ${Object.keys(scans).length} of ${SITE_ONLY.length}` : ''
  const notifyEmail = String(saved.lists?.settings?.form?.notifyTo || 'cooperativesociety@bwda.org.in').trim()
  const poorSeo = seoItems.filter((x) => !x.noindex && x.rate.score < 80)
  const attention = []
  if (st.new) attention.push({ tone: 'warn', title: `${st.new} new ${st.new === 1 ? 'enquiry is' : 'enquiries are'} waiting for a reply`, note: 'Call or email them, then mark them as Contacted.', to: 'entries', cta: 'Open Form entries' })
  if (saved.lists?.settings?.form?.enabled === false) attention.push({ tone: 'bad', title: 'Online enquiries are paused', note: 'Visitors cannot send the membership form right now.', to: 'settings', cta: 'Open Settings' })
  if (seo?.site?.blockAll) attention.push({ tone: 'bad', title: 'Your whole website is hidden from Google', note: 'Turn this off in SEO, Site settings, when the site is ready.', to: 'seo', cta: 'Open SEO' })
  if (poorSeo.length) attention.push({ tone: 'warn', title: `${poorSeo.length} page${poorSeo.length === 1 ? '' : 's'} can improve on Google`, note: poorSeo.map((x) => x.label).join(', '), to: 'seo', cta: 'Open SEO' })
  if (!seo?.site?.image) attention.push({ tone: 'info', title: 'No default share picture yet', note: 'Links shared on WhatsApp and Facebook show no picture.', to: 'seo', cta: 'Add a picture' })
  const tabOf = (slug) => (slug === '' ? 'home' : slug)
  // the whole dashboard waits until the numbers and every page have been read
  const loading = (!s && !error) || !!pending
  if (loading) {
    return (
      <>
        <div className="ad-hello pg-head">
          <div>
            <h1>{greet}, {user}<TitleIcon name={hour < 18 ? 'sun' : 'moon'} tone={hour < 18 ? 'sun' : 'moon'} /></h1>
            <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        </div>
        <div className="pg-cards" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="pg-card pg-card--skel ad-skel"><i /></div>)}
        </div>
        <p className="ad-muted pg-reading" role="status">{pending ? `Reading the pages… ${Object.keys(scans).length} of ${SITE_ONLY.length}` : 'Getting your enquiries…'}</p>
        <section className="pg-panel" aria-hidden="true"><div className="pg-panel-body"><Skeleton rows={4} /></div></section>
        <section className="pg-panel" aria-hidden="true"><div className="pg-panel-body"><Skeleton rows={4} /></div></section>
        {pending && <PageScanner key={pending[0]} slug={pending[0]} onDone={(res) => { SCAN_CACHE[pending[0]] = res; setScans((m) => ({ ...m, [pending[0]]: res })) }} />}
      </>
    )
  }
  return (
    <>
      <div className="ad-hello pg-head">
        <div>
          <h1>{greet}, {user}<TitleIcon name={hour < 18 ? 'sun' : 'moon'} tone={hour < 18 ? 'sun' : 'moon'} /></h1>
          <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <Link to="content" className="ad-btn ad-btn--primary"><Icon name="edit" size={15} /> Edit website</Link>
      </div>
      {error && <p className="ad-err">{error}</p>}

      <div className="pg-cards">
        {cards.map((c) => (
          <Link key={c.label} to="entries" className="pg-card">
            <span className="pg-card-label">{c.label}</span>
            <b className={c.tone ? `is-${c.tone}` : ''}>{s ? c.value : '–'}</b>
            <small>{c.note}</small>
          </Link>
        ))}
      </div>

      <section className="pg-panel">
        <header className="pg-panel-head"><div><h2>Needs your attention</h2><p>{attention.length ? `${attention.length} thing${attention.length === 1 ? '' : 's'} to look at` : 'Nothing needs attention right now'}</p></div></header>
        {attention.length ? (
          <ul className="pg-attn">
            {attention.map((a) => (
              <li key={a.title}>
                <span className={`pg-attn-ico pg-attn-ico--${a.tone}`}><Icon name={a.tone === 'info' ? 'image' : a.tone === 'bad' ? 'lock' : 'bell'} size={16} /></span>
                <div><strong>{a.title}</strong><small>{a.note}</small></div>
                <Link to={a.to} className="ad-btn">{a.cta} <Icon name="chevron" size={13} /></Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="pg-panel-body pg-ok"><span className="pg-attn-ico pg-attn-ico--ok"><Icon name="check" size={16} /></span> Everything looks good. Enquiries are answered and your pages are ready for Google.</div>
        )}
      </section>

      <div className="pg-split pg-split--content">
        <section className="pg-panel">
          <header className="pg-panel-head">
            <div><h2>Key numbers</h2><p>{reading || 'Figures shown on your website. Click one to change it.'}</p></div>
          </header>
          <div className="pg-panel-body">
            {pending && !numbers.length && <Skeleton rows={3} />}
            {!pending && !numbers.length && <p className="ad-muted">No figures were found on your pages.</p>}
            <div className="pg-nums">
              {numbers.slice(0, 12).map((n) => (
                <button key={`${n.value}-${n.label}`} type="button" className="pg-num" onClick={() => navigate(`/admin/content?tab=${tabOf(n.slug)}`)}>
                  <b>{n.value}</b>
                  <span>{n.label}</span>
                  <small>{n.name}</small>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section className="pg-panel">
          <header className="pg-panel-head"><div><h2>Contact details</h2><p>What visitors use to reach you</p></div></header>
          <ul className="pg-contacts">
            {contacts.map((c) => (
              <li key={c.value}>
                <span className="pg-attn-ico pg-attn-ico--info"><Icon name={c.kind === 'Phone' ? 'call' : 'mail'} size={16} /></span>
                <div><small>{c.kind}</small><strong>{c.value}</strong></div>
                <Link to={`/admin/content?tab=${c.tab}`} className="ad-btn">{c.where}</Link>
              </li>
            ))}
            {notifyEmail && (
              <li>
                <span className="pg-attn-ico pg-attn-ico--info"><Icon name="mail" size={16} /></span>
                <div><small>Email (enquiries are sent here)</small><strong>{notifyEmail}</strong></div>
                <Link to="/admin/settings" className="ad-btn">Settings</Link>
              </li>
            )}
          </ul>
        </section>
      </div>

      <div className="pg-split">
        <section className="pg-panel">
          <header className="pg-panel-head">
            <div><h2>Enquiries</h2><p>Daily enquiries, last 14 days</p></div>
            <span className="pg-chip">{week} in the last 7 days</span>
          </header>
          <div className="pg-panel-body">{s ? <LineChart data={s.daily} /> : <Skeleton rows={4} />}</div>
        </section>
        <section className="pg-panel">
          <header className="pg-panel-head"><div><h2>Response rate</h2><p>Enquiries that were followed up</p></div></header>
          <div className="pg-panel-body pg-rate">
            <div className="pg-gauge">
              <svg viewBox="0 0 130 78" width="190" height="114" aria-hidden="true">
                <path d="M13 70 A52 52 0 0 1 117 70" className="pg-gauge-bg" />
                {rate > 0 && <path d="M13 70 A52 52 0 0 1 117 70" className="pg-gauge-fg" strokeDasharray={`${(half * rate) / 100} ${half}`} />}
              </svg>
              <b>{rate}%</b>
            </div>
            <p>{answered} of {total} enquiries have been answered.</p>
          </div>
        </section>
      </div>

      <section className="pg-panel">
        <header className="pg-panel-head">
          <div><h2>Recent enquiries</h2><p>{st.new ? `${st.new} new ${st.new === 1 ? 'enquiry is' : 'enquiries are'} waiting for a reply` : 'Latest enquiries from the membership form'}</p></div>
          <Link to="entries" className="ad-btn">View all <Icon name="chevron" size={14} /></Link>
        </header>
        {!s && <div className="pg-panel-body"><Skeleton /></div>}
        {s && !s.recent.length && <div className="pg-panel-body"><Empty title="No enquiries yet" text="They appear here the moment someone submits the membership form." /></div>}
        {!!s?.recent.length && (
          <div className="ent-tablewrap pg-flush">
            <table className="ent-table">
              <thead><tr><th>Name</th><th>Contact</th><th>Interested in</th><th>Status</th><th>Received</th><th aria-label="Open" /></tr></thead>
              <tbody>
                {s.recent.map((r) => (
                  <tr key={r.id} className={r.status === 'new' ? 'is-new' : ''} onClick={() => navigate(`/admin/entries/${r.id}`)}>
                    <td><span className="ent-name"><i className="enq-av" style={{ background: hue(r.name), color: '#fff' }}>{initials(r.name)}</i><strong>{r.name}</strong></span></td>
                    <td><span className="ent-two"><b>{r.mobile}</b><em>{r.email}</em></span></td>
                    <td><span className="enq-tag">{r.interest || '—'}</span></td>
                    <td><span className={`ad-pill ad-pill--${r.status}`}>{r.status}</span></td>
                    <td className="ent-time">{ago(r.createdAt)}</td>
                    <td className="ent-go"><Icon name="chevron" size={16} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="pg-quick">
        {[
          ['content', 'edit', 'Edit pages', 'Change text, links and pictures'],
          ['media', 'folder', 'Media library', 'Upload pictures and videos'],
          ['seo', 'search', 'SEO', 'Google title, description, tracking'],
          ['settings', 'gear', 'Settings', 'Password and enquiry form'],
        ].map(([to, icon, title, sub]) => (
          <Link key={to} to={to} className="pg-quick-item">
            <span><Icon name={icon} size={18} /></span>
            <div><strong>{title}</strong><small>{sub}</small></div>
            <Icon name="chevron" size={14} />
          </Link>
        ))}
      </div>
      <p className="pg-foot">Last content update: {fmtDate(s?.updatedAt)}</p>
      {pending && <PageScanner key={pending[0]} slug={pending[0]} onDone={(res) => { SCAN_CACHE[pending[0]] = res; setScans((m) => ({ ...m, [pending[0]]: res })) }} />}
    </>
  )
}

/* ---------------- Text, link & image overrides ---------------- */
export function Overrides() {
  const { content, edit, dirty, save, discard } = useCms()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('all')
  const all = [
    ...Object.entries(content.texts).map(([k, v]) => ({ kind: 'texts', k, v })),
    ...Object.entries(content.links).map(([k, v]) => ({ kind: 'links', k, v })),
    ...Object.entries(content.images).map(([k, v]) => ({ kind: 'images', k, v })),
  ]
  const rows = all.filter((r) => (tab === 'all' || r.kind === tab) && `${r.k} ${r.v}`.toLowerCase().includes(q.toLowerCase()))
  const count = (k) => all.filter((r) => r.kind === k).length
  const scope = (r) => (r.kind === 'texts' && r.k.startsWith('@') ? r.k.slice(1, r.k.indexOf('::')) || 'Home' : 'Whole site')
  const label = (r) => (r.kind === 'texts' ? r.k.replace(/^@[^:]*::/, '') : r.k)
  async function doSave() {
    try { await save(); toast('Saved. Your changes are live.') } catch (e) { toast(e.message, 'err') }
  }
  return (
    <>
      <PageHead icon="text" title="Text, links & images" sub="Everything you have changed on the website. Edit a value here, or restore the original.">
        <div className="ad-actions">
          <button type="button" className="ad-btn" disabled={!dirty} onClick={discard}>Discard</button>
          <button type="button" className="ad-btn ad-btn--primary" disabled={!dirty} onClick={doSave}><Icon name="save" size={16} /> Save changes</button>
        </div>
      </PageHead>
      <section className="ad-card">
        <div className="ad-toolbar">
          <div className="ad-tabs">
            {[['all', 'All', all.length], ['texts', 'Text', count('texts')], ['links', 'Links', count('links')], ['images', 'Media', count('images')]].map(([k, l, n]) => (
              <button key={k} type="button" className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}<b>{n}</b></button>
            ))}
          </div>
          <label className="ad-searchbox"><Icon name="search" size={16} /><input placeholder="Search changes…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
        {!rows.length && <Empty icon="text" title="No changes yet" text="Use the visual editor to change text, links, photos and videos. They will be listed here."><Link to="/admin/content" className="ad-btn ad-btn--primary">Open visual editor</Link></Empty>}
        {!!rows.length && (
          <div className="ad-tablewrap">
            <table className="ad-table">
              <thead><tr><th>Type</th><th>Original</th><th>Now shows</th><th>Where</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.kind}-${r.k}`}>
                    <td><span className="ad-pill">{r.kind === 'texts' ? 'Text' : r.kind === 'links' ? 'Link' : 'Media'}</span></td>
                    <td className="ad-cell-orig">{label(r)}</td>
                    <td className="ad-cell-edit">
                      {r.kind === 'images' ? <a href={r.v} target="_blank" rel="noreferrer">{r.v.length > 50 ? `${r.v.slice(0, 50)}…` : r.v}</a> : (
                        <textarea rows="2" value={r.v} onChange={(e) => edit(r.kind, r.k, e.target.value)} />
                      )}
                    </td>
                    <td>{scope(r)}</td>
                    <td><button type="button" className="ad-btn ad-btn--danger" onClick={() => edit(r.kind, r.k, null)}><Icon name="undo" size={14} /> Restore</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {dirty > 0 && (
        <div className="ad-savebar"><span><i /> {dirty} unsaved change{dirty > 1 ? 's' : ''}</span><button type="button" className="ad-btn" onClick={discard}>Discard</button><button type="button" className="ad-btn ad-btn--primary" onClick={doSave}>Save changes</button></div>
      )}
    </>
  )
}

/* ---------------- Media library ---------------- */
function UploadedFiles() {
  const { data, setData, error, reload } = useLoad('/admin/media')
  const toast = useToast()
  const ask = useConfirm()
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [type, setType] = useState('all')
  const fileRef = useRef(null)
  async function upload(files) {
    setBusy(true)
    let ok = 0
    for (const f of files) {
      try { await uploadFile(f); ok++ } catch (x) { toast(`${f.name}: ${x.message}`, 'err') }
    }
    setBusy(false)
    if (ok) toast(`${ok} file${ok > 1 ? 's' : ''} uploaded`)
    reload()
  }
  async function remove(m) {
    if (!(await ask({ title: 'Delete this file?', message: `“${m.name}” will be deleted. Pages still using it will show a broken image.`, confirmText: 'Delete', tone: 'danger' }))) return
    await api(`/admin/media/${m.id}`, { method: 'DELETE' })
    setData(data.filter((x) => x.id !== m.id))
    toast('File deleted')
  }
  const list = (data || []).filter((m) => type === 'all' || m.mime.startsWith(`${type}/`))
  return (
    <>
      <div
        className={`ad-drop ${drag ? 'is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload([...e.dataTransfer.files]) }}
      >
        <span><Icon name="upload" size={24} /></span>
        <div><strong>{busy ? 'Uploading…' : 'Drag & drop files here'}</strong><small>JPG, PNG, WebP, GIF, AVIF, MP4 or WebM</small></div>
        <button type="button" className="ad-btn ad-btn--primary" disabled={busy} onClick={() => fileRef.current.click()}>Browse files</button>
        <input ref={fileRef} type="file" hidden multiple accept="image/*,video/mp4,video/webm" onChange={(e) => { upload([...e.target.files]); e.target.value = '' }} />
      </div>
      {error && <p className="ad-err">{error}</p>}
      <section className="ad-card">
        <div className="ad-toolbar">
          <div className="ad-tabs">
            {[['all', 'All'], ['image', 'Images'], ['video', 'Videos']].map(([k, l]) => <button key={k} type="button" className={type === k ? 'is-on' : ''} onClick={() => setType(k)}>{l}</button>)}
          </div>
          <span className="ad-muted">{list.length} file{list.length === 1 ? '' : 's'}</span>
        </div>
        {!data && <Skeleton />}
        {data && !list.length && <Empty icon="image" title="Nothing here yet" text="Upload your first photo or video above." />}
        <div className="ad-media">
          {list.map((m) => (
            <figure key={m.id} className="ad-media-item">
              <div className="ad-media-thumb">
                {m.mime.startsWith('video/') ? <video src={m.url} muted preload="metadata" /> : <img src={m.url} alt="" loading="lazy" />}
                <span className="ad-media-over">
                  <button type="button" title="Copy link" onClick={() => { navigator.clipboard.writeText(m.url); toast('Link copied') }}><Icon name="copy" size={16} /></button>
                  <a href={m.url} target="_blank" rel="noreferrer" title="Open"><Icon name="ext" size={16} /></a>
                  <button type="button" title="Delete" className="is-danger" onClick={() => remove(m)}><Icon name="trash" size={16} /></button>
                </span>
              </div>
              <figcaption><strong title={m.name}>{m.name}</strong><small>{fmtSize(m.size)} · {ago(m.createdAt)}</small></figcaption>
            </figure>
          ))}
        </div>
      </section>
    </>
  )
}

// Every picture and video already used on the pages, with where it is used.
function UsedMedia() {
  const { content, edit, dirty, save, discard } = useCms()
  const toast = useToast()
  const [scans, setScans] = useState({})
  const [filter, setFilter] = useState('all')
  const [picker, setPicker] = useState(null)
  // the page you picked is read first, so its pictures show as soon as that page is done
  const selected = SITE_ONLY.find(([, name]) => name === filter)
  const selectedPending = !!selected && !(selected[0] in scans)
  const pending = selectedPending ? selected : SITE_ONLY.find(([slug]) => !(slug in scans))
  const items = useMemo(() => {
    const map = new Map()
    for (const [slug, name] of SITE_ONLY) {
      for (const im of scans[slug]?.images || []) {
        if (!map.has(im.key)) map.set(im.key, { ...im, pages: [] })
        const it = map.get(im.key)
        if (!it.pages.includes(name)) it.pages.push(name)
      }
    }
    return [...map.values()]
  }, [scans])
  const visible = items.filter((i) => filter === 'all' || i.pages.includes(filter))
  async function doSave() {
    try {
      await save()
      toast('Saved. The pages are updated.')
    } catch (e) {
      toast(e.message, 'err')
    }
  }
  return (
    <>
      <section className="ad-card ad-card--big">
        <div className="ad-toolbar">
          <div className="ad-tabs ad-tabs--scroll">
            {['all', ...SITE_ONLY.map(([, name]) => name)].map((n) => (
              <button key={n} type="button" className={filter === n ? 'is-on' : ''} onClick={() => setFilter(n)}>{n === 'all' ? 'All pages' : n}</button>
            ))}
          </div>
          <span className="ad-muted">{selectedPending ? `Reading the ${filter} page…` : pending && !selected ? `Reading the pages… ${Object.keys(scans).length} of ${SITE_ONLY.length}` : `${visible.length} picture${visible.length === 1 ? '' : 's'} and video${visible.length === 1 ? '' : 's'} on ${selected ? `the ${filter} page` : 'your pages'}`}</span>
        </div>
        {(selected ? selectedPending : pending && !items.length) && <Skeleton rows={4} />}
        {!(selected ? selectedPending : pending && !items.length) && !visible.length && <Empty icon="image" title="Nothing found" text="No pictures or videos are used on this page." />}
        <div className="ad-media">
          {visible.map((m) => {
            const current = content.images[m.key] || m.original
            const changed = !!content.images[m.key]
            return (
              <figure key={m.key} className="ad-media-item">
                <div className="ad-media-thumb">
                  {m.kind === 'Video' ? <video src={current} muted preload="metadata" /> : <img src={current} alt="" loading="lazy" />}
                  <span className="ad-media-over">
                    <button type="button" title="Replace" onClick={() => setPicker(m)}><Icon name="upload" size={16} /></button>
                    {changed && <button type="button" title="Back to the original" onClick={() => edit('images', m.key, null)}><Icon name="undo" size={16} /></button>}
                  </span>
                </div>
                <figcaption>
                  <strong title={m.key}>{m.alt || m.key}</strong>
                  <small>{m.pages.join(', ')}{changed ? ' · replaced' : ''}</small>
                </figcaption>
              </figure>
            )
          })}
        </div>
      </section>
      {pending && <PageScanner key={pending[0]} slug={pending[0]} onDone={(res) => setScans((m) => ({ ...m, [pending[0]]: res }))} />}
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

export function MediaLibrary() {
  const [view, setView] = useState('used')
  return (
    <>
      <PageHead icon="folder" title="Media library" sub="Every picture and video on your pages, and your uploads." />
      <nav className="pg-tabs" role="tablist">
        {[['used', 'Used on pages'], ['uploaded', 'Uploaded files']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>
        ))}
      </nav>
      {view === 'used' ? <UsedMedia /> : <UploadedFiles />}
    </>
  )
}

/* ---------------- Form entries (Search Console style: tabs, table, side drawer) ---------------- */
const STATUSES = ['new', 'contacted', 'closed']
const ST_TONE = { new: 'mid', contacted: 'info', closed: 'good' }
const ST_LABEL = { new: 'New', contacted: 'Contacted', closed: 'Closed' }
function EnqStatus({ status, size = 20 }) {
  const d = status === 'closed' ? 'M7 12.5l3.2 3.2L17 8.8' : status === 'contacted' ? 'M8 12h8M13 8l4 4-4 4' : 'M12 7.5v5.5M12 16.5h.01'
  return (
    <span className={`gs-status gs-status--${ST_TONE[status] || 'mid'}`} style={{ width: size, height: size }} title={ST_LABEL[status] || status}>
      <svg viewBox="0 0 24 24" width={size - 6} height={size - 6} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
    </span>
  )
}

export function Entries() {
  const { id: openId } = useParams()
  const { data, setData, error, reload } = useLoad('/admin/submissions', { poll: 20000 })
  const { refreshCount } = useAdmin()
  const toast = useToast()
  const ask = useConfirm()
  const navigate = useNavigate()
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [spin, setSpin] = useState(false)
  const rows = useMemo(() => (data || []).filter((r) => (tab === 'all' || r.status === tab) && `${r.name} ${r.email} ${r.mobile} ${r.state} ${r.district} ${r.message}`.toLowerCase().includes(q.toLowerCase())), [data, tab, q])
  const count = (st) => (data || []).filter((r) => st === 'all' || r.status === st).length
  const cur = openId ? (data || []).find((x) => x.id === openId) : null
  const seq = cur && !rows.some((x) => x.id === cur.id) ? data : rows
  const at = cur ? seq.findIndex((x) => x.id === cur.id) : -1
  const newer = at > 0 ? seq[at - 1] : null
  const older = at >= 0 && at < seq.length - 1 ? seq[at + 1] : null
  const open = (id) => navigate(`/admin/entries/${id}`)
  const close = () => navigate('/admin/entries')

  async function refresh() {
    setSpin(true)
    await reload()
    refreshCount()
    setTimeout(() => setSpin(false), 400)
  }
  async function exportExcel() {
    const { default: writeXlsxFile } = await import('write-excel-file/browser')
    const head = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#f6e9f3', textColor: '#5c1952' })
    const text = (v, extra) => (v ? { value: String(v), ...extra } : null)
    const sheet = [
      ['Received', 'Status', 'Name', 'Mobile', 'Email', 'State', 'District', 'Preferred location', 'Interested in', 'Message'].map(head),
      ...rows.map((r) => [
        { value: new Date(r.createdAt), type: Date, format: 'dd-mmm-yyyy hh:mm' },
        text(r.status), text(r.name), text(r.mobile), text(r.email), text(r.state), text(r.district), text(r.location), text(r.interest), text(r.message, { wrap: true }),
      ]),
    ]
    const columns = [{ width: 20 }, { width: 12 }, { width: 26 }, { width: 16 }, { width: 32 }, { width: 18 }, { width: 18 }, { width: 22 }, { width: 18 }, { width: 55 }]
    await writeXlsxFile(sheet, { columns, sheet: 'Enquiries' }).toFile(`rose-malar-enquiries-${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast(`Excel file downloaded (${rows.length} enquir${rows.length === 1 ? 'y' : 'ies'})`)
  }
  async function setStatus(status) {
    await api(`/admin/submissions/${cur.id}`, { method: 'PATCH', body: { status } })
    setData(data.map((x) => (x.id === cur.id ? { ...x, status } : x)))
    refreshCount()
    toast(`Marked as ${status}`)
  }
  async function remove() {
    if (!(await ask({ title: 'Delete this enquiry?', message: `The enquiry from ${cur.name} will be deleted. This cannot be undone.`, confirmText: 'Delete', tone: 'danger' }))) return
    await api(`/admin/submissions/${cur.id}`, { method: 'DELETE' })
    setData(data.filter((x) => x.id !== cur.id))
    refreshCount()
    toast('Enquiry deleted')
    close()
  }

  const notes = { new: 'Waiting for a reply', all: 'Every enquiry received', contacted: 'Follow-up in progress', closed: 'Completed' }
  return (
    <div className="gs">
      <header className="gs-head">
        <div>
          <h1><TitleIcon name="inbox" lead />Form entries</h1>
          <p>Every membership enquiry submitted on the website</p>
        </div>
        <div className="gs-row-actions">
          <button type="button" className={`gs-btn gs-btn--icon ${spin ? 'is-spin' : ''}`} aria-label="Refresh" data-tip="Refresh" onClick={refresh}><Icon name="refresh" size={17} /></button>
          <button type="button" className="gs-btn gs-btn--primary" disabled={!rows.length} onClick={exportExcel}><Icon name="upload" size={15} /> Export Excel</button>
        </div>
      </header>
      {error && <p className="ad-err">{error}</p>}

      <section className="gs-summary gs-summary--eq">
        {['all', ...STATUSES].map((st) => (
          <div key={st} className="gs-card">
            <span className="gs-card-label">{st === 'all' ? 'All enquiries' : ST_LABEL[st]}</span>
            <b className={st === 'new' && count('new') ? 'is-warn' : ''}>{data ? count(st) : '–'}</b>
            <small>{notes[st]}</small>
          </div>
        ))}
      </section>

      <nav className="gs-tabs" role="tablist">
        {['all', ...STATUSES].map((st) => (
          <button key={st} type="button" role="tab" aria-selected={tab === st} className={tab === st ? 'on' : ''} onClick={() => setTab(st)}>
            {st === 'all' ? 'All' : ST_LABEL[st]}<b>{data ? count(st) : 0}</b>
          </button>
        ))}
      </nav>

      <section className="gs-panel">
        <div className="gs-toolbar">
          <label className="gs-search gs-search--wide"><Icon name="search" size={16} /><input placeholder="Search name, phone, email" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {data && <span className="gs-showing">Showing {rows.length} of {data.length}</span>}
        </div>
        {!data && <div className="gs-pad"><Skeleton rows={4} /></div>}
        {data && !rows.length && <div className="gs-pad"><Empty title={data.length ? 'No matching enquiries' : 'No enquiries yet'} text={data.length ? 'Try a different filter or search.' : 'When someone fills in the membership form on the website, it will show up here. This page checks for new entries every 20 seconds.'} /></div>}
        {!!rows.length && (
          <table className="gs-table">
            <thead><tr><th /><th>Name</th><th>Contact</th><th>Place</th><th>Interested in</th><th>Message</th><th>Received</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`${r.id === openId ? 'is-open' : ''} ${r.status === 'new' ? 'is-fresh' : ''}`} onClick={() => open(r.id)}>
                  <td className="gs-td-status"><EnqStatus status={r.status} /></td>
                  <td><span className="gs-person"><i style={{ background: hue(r.name) }}>{initials(r.name)}</i><span><strong>{r.name}</strong><small>{r.email}</small></span></span></td>
                  <td>{r.mobile}</td>
                  <td>{r.district || '—'}{r.state ? <small className="gs-block">{r.state}</small> : null}</td>
                  <td><span className="gs-tag gs-tag--blue">{r.interest || '—'}</span></td>
                  <td className="gs-td-title">{r.message || '—'}</td>
                  <td className="gs-nowrap" title={fmtDate(r.createdAt)}>{ago(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {cur && (
        <>
          <div className="gs-scrim" />
          <aside className="gs-drawer" role="dialog" aria-label={`Enquiry from ${cur.name}`}>
            <header className="gs-drawer-head">
              <span className="gs-person gs-person--lg"><i style={{ background: hue(cur.name) }}>{initials(cur.name)}</i><span><strong>{cur.name}</strong><small>Received {fmtDate(cur.createdAt)}</small></span></span>
              <span className={`gs-badge gs-badge--${ST_TONE[cur.status] === 'info' ? 'plum' : ST_TONE[cur.status]}`}><EnqStatus status={cur.status} size={18} /> {ST_LABEL[cur.status]}</span>
              <button type="button" className="gs-icon" aria-label="Close" onClick={close}><Icon name="x" size={18} /></button>
            </header>

            <div className="gs-drawer-body">
              <div className="gs-block">
                <div className="gs-block-head"><h3>Contact</h3></div>
                <div className="gs-contact">
                  <div><small>Mobile</small><b>{cur.mobile}</b></div>
                  <div><small>Email</small><b>{cur.email}</b></div>
                </div>
                <div className="gs-actions gs-actions--tight">
                  <a className="gs-btn gs-btn--primary" href={`tel:${cur.mobile}`}><Icon name="call" size={15} /> Call</a>
                  <a className="gs-btn" href={`mailto:${cur.email}`}><Icon name="mail" size={15} /> Email</a>
                </div>
              </div>

              <div className="gs-block">
                <div className="gs-block-head"><h3>Follow-up status</h3></div>
                <div className="gs-seg gs-seg--full" role="group" aria-label="Status">
                  {STATUSES.map((st) => <button key={st} type="button" className={cur.status === st ? 'on' : ''} onClick={() => setStatus(st)}>{ST_LABEL[st]}</button>)}
                </div>
                <p className="gs-hint">Mark an enquiry “Contacted” after you reach out, and “Closed” once the member has been helped.</p>
              </div>

              <div className="gs-block">
                <div className="gs-block-head"><h3>Details</h3></div>
                <dl className="gs-dl">
                  {[['Interested in', cur.interest], ['State', cur.state], ['District', cur.district], ['Preferred location', cur.location], ['Email to the society', cur.emailed ? `Sent to ${cur.emailedTo}` : cur.emailError ? `Not sent (${cur.emailError})` : 'Sending…']].map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>
                  ))}
                </dl>
              </div>

              <div className="gs-block">
                <div className="gs-block-head"><h3>Message</h3></div>
                <p className="gs-msg">{cur.message || 'The person did not leave a message.'}</p>
              </div>
            </div>

            <footer className="gs-drawer-foot">
              <button type="button" className="gs-btn gs-btn--text gs-btn--danger" onClick={remove}><Icon name="trash" size={15} /> Delete</button>
              <span />
              <button type="button" className="gs-btn" disabled={!newer} onClick={() => open(newer.id)}>← Newer</button>
              <button type="button" className="gs-btn" disabled={!older} onClick={() => open(older.id)}>Older →</button>
            </footer>
          </aside>
        </>
      )}
    </div>
  )
}

// A link to /admin/entries/:id opens the same page with that enquiry's panel already open.
export function EntryDetail() {
  return <Entries />
}
