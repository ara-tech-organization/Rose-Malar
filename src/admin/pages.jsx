import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../cms/api'
import { useCms } from '../cms/CmsContext'
import MediaPicker, { uploadFile } from '../cms/MediaPicker'
import { SITE_ONLY } from './sitePages'
import PageScanner from './PageScanner'
import { Icon } from './Icon'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import { useAdmin } from './AdminApp'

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

export function PageHead({ title, sub, icon, children }) {
  return (
    <div className="ad-pagehead">
      <div className="ad-pagehead-main">
        {icon && <span className="ad-pagehead-icon"><Icon name={icon} size={24} /></span>}
        <div>
          <h1>{title}</h1>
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
  const month = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const cards = [
    { icon: 'bell', value: st.new, label: 'New enquiries', tag: st.new ? 'Needs reply' : 'All answered', tone: 'rose', to: 'entries' },
    { icon: 'users', value: total, label: 'Total enquiries', tag: 'All time', tone: 'green', to: 'entries' },
    { icon: 'call', value: st.contacted, label: 'Contacted', tag: 'In progress', tone: 'orange', to: 'entries' },
    { icon: 'check', value: st.closed, label: 'Closed', tag: 'Completed', tone: 'violet', to: 'entries' },
  ]
  const Card = (c) => (
    <Link key={c.label} to={c.to} className="ad-stat">
      <div className="ad-stat-top"><span className={`ad-stat-icon ad-tone--${c.tone}`}><Icon name={c.icon} size={22} /></span><em>{c.tag}</em></div>
      <strong>{c.value ?? '–'}</strong>
      <span className="ad-stat-label">{c.label}</span>
    </Link>
  )
  return (
    <>
      <div className="ad-hello">
        <h1>{greet}, {user} <Icon name="spark" size={26} /></h1>
        <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>
      {error && <p className="ad-err">{error}</p>}

      <div className="ad-stats">{cards.map(Card)}</div>

      <div className="ad-grid2">
        <section className="ad-card ad-card--big">
          <div className="ad-card-head">
            <div><h2 className="ad-h2up">Enquiry performance</h2><p>Daily enquiries, last 14 days</p></div>
            <span className="ad-legendtag"><i /> Enquiry flow</span>
          </div>
          {s ? <LineChart data={s.daily} /> : <Skeleton rows={4} />}
        </section>
        <div className="ad-stack">
          <section className="ad-dark">
            <span className="ad-dark-label">Total enquiries received</span>
            <strong className="ad-dark-num">{total}</strong>
            <div className="ad-progress"><i style={{ width: `${rate}%` }} /></div>
            <small>Enquiry activity for {month}</small>
            <span className="ad-dark-star" aria-hidden="true"><Icon name="spark" size={150} /></span>
          </section>
          <section className="ad-card ad-rate">
            <div className="ad-rate-head"><span className="ad-stat-icon ad-tone--greenSoft"><Icon name="up" size={20} /></span><div><strong>Response rate</strong><small>Follow-up analysis</small></div></div>
            <b className="ad-rate-num">{rate}%</b>
            <p>{answered} of {total} enquiries have been answered.</p>
          </section>
        </div>
      </div>

      <section className="ad-card ad-card--big">
        <div className="ad-card-head">
          <div><h2 className="ad-h2up">Form enquiries</h2><p>{st.new ? `${st.new} new ${st.new === 1 ? 'enquiry is' : 'enquiries are'} waiting for a reply` : 'Latest enquiries from the membership form'}</p></div>
          <Link to="entries" className="ad-pillbtn">All entries <Icon name="chevron" size={14} /></Link>
        </div>
        {!s && <Skeleton />}
        {s && !s.recent.length && <Empty title="No enquiries yet" text="They appear here the moment someone submits the membership form." />}
        {!!s?.recent.length && (
          <ul className="enq-list">
            {s.recent.map((r) => (
              <li key={r.id}>
                <button type="button" className={`enq-row ${r.status === 'new' ? 'is-new' : ''}`} onClick={() => navigate(`/admin/entries/${r.id}`)}>
                  <span className="enq-who">
                    <i className="enq-av" style={{ background: hue(r.name), color: '#fff' }}>{initials(r.name)}</i>
                    <span><strong>{r.name}</strong><small>{ago(r.createdAt)}</small></span>
                  </span>
                  <span className="enq-col"><small>Contact</small><b>{r.mobile}</b><em>{r.email}</em></span>
                  <span className="enq-col"><small>Place</small><b>{r.district || '—'}</b><em>{r.state}</em></span>
                  <span className="enq-col"><small>Interested in</small><b className="enq-tag">{r.interest || '—'}</b></span>
                  <span className="enq-col enq-msg"><small>Message</small><em>{r.message || '—'}</em></span>
                  <span className={`ad-pill ad-pill--${r.status}`}>{r.status}</span>
                  <span className="enq-go"><Icon name="chevron" size={16} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="ad-grid2 ad-grid2--rev">
        <section className="ad-card ad-hero-card">
          <h2>Edit your website like a document</h2>
          <p>Change any wording, link or picture from simple forms, with a live preview beside you. Press Save and every open page updates instantly.</p>
          <div className="ad-actions">
            <Link to="content" className="ad-btn ad-btn--light">Open content editor <Icon name="chevron" size={14} /></Link>
            <Link to="gallery" className="ad-btn ad-btn--glass">Add gallery photos</Link>
          </div>
          <p className="ad-hero-meta">Last content update: {fmtDate(s?.updatedAt)}</p>
        </section>
        <section className="ad-card">
          <h2 className="ad-h2up">Shortcuts</h2>
          <ul className="ad-quick">
            {[['leadership', 'users', 'Update board & advisors'], ['press', 'news', 'Post a news announcement'], ['media', 'upload', 'Upload images & videos'], ['settings', 'lock', 'Change your password']].map(([to, icon, label]) => (
              <li key={to}><Link to={to}><span><Icon name={icon} size={16} /></span>{label}<Icon name="chevron" size={14} /></Link></li>
            ))}
          </ul>
        </section>
      </div>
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
      <PageHead icon="folder" title="Media library" sub="Every picture and video on your pages, and your uploads.">
        <div className="ad-tabs">
          <button type="button" className={view === 'used' ? 'is-on' : ''} onClick={() => setView('used')}>Used on pages</button>
          <button type="button" className={view === 'uploaded' ? 'is-on' : ''} onClick={() => setView('uploaded')}>Uploaded files</button>
        </div>
      </PageHead>
      {view === 'used' ? <UsedMedia /> : <UploadedFiles />}
    </>
  )
}

/* ---------------- Form entries ---------------- */
const STATUSES = ['new', 'contacted', 'closed']
export function Entries() {
  const { data, error, reload } = useLoad('/admin/submissions', { poll: 20000 })
  const { refreshCount } = useAdmin()
  const toast = useToast()
  const navigate = useNavigate()
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [spin, setSpin] = useState(false)
  const rows = useMemo(() => (data || []).filter((r) => (tab === 'all' || r.status === tab) && `${r.name} ${r.email} ${r.mobile} ${r.state} ${r.district} ${r.message}`.toLowerCase().includes(q.toLowerCase())), [data, tab, q])
  const count = (s) => (data || []).filter((r) => s === 'all' || r.status === s).length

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
  return (
    <>
      <PageHead icon="inbox" title="Form entries" sub="Every membership enquiry submitted on the website appears here automatically.">
        <div className="ad-actions">
          <button type="button" className={`ad-btn ${spin ? 'is-spin' : ''}`} onClick={refresh}><Icon name="undo" size={16} /> Refresh</button>
          <button type="button" className="ad-btn" disabled={!rows.length} onClick={exportExcel}><Icon name="upload" size={16} /> Export Excel</button>
        </div>
      </PageHead>
      {error && <p className="ad-err">{error}</p>}
      <div className="ent-stats">
        {[['all', 'All enquiries', 'inbox'], ['new', 'New', 'spark'], ['contacted', 'Contacted', 'call'], ['closed', 'Closed', 'check']].map(([s, label, icon]) => (
          <button key={s} type="button" className={`ent-stat ent-stat--${s} ${tab === s ? 'is-on' : ''}`} onClick={() => setTab(s)}>
            <span className="ent-stat-ico"><Icon name={icon} size={18} /></span>
            <span className="ent-stat-text"><b>{count(s)}</b><small>{label}</small></span>
          </button>
        ))}
      </div>
      <section className="ad-card ent-card">
        <div className="ent-bar">
          <label className="ad-searchbox"><Icon name="search" size={16} /><input placeholder="Search name, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {data && <small className="ent-showing">Showing {rows.length} of {data.length}</small>}
        </div>
        {!data && <Skeleton rows={4} />}
        {data && !rows.length && <Empty title={data.length ? 'No matching enquiries' : 'No enquiries yet'} text={data.length ? 'Try a different filter or search.' : 'When someone fills in the membership form on the website, it will show up here. This page checks for new entries every 20 seconds.'} />}
        {!!rows.length && (
          <div className="ent-tablewrap">
            <table className="ent-table">
              <thead>
                <tr><th>Name</th><th>Contact</th><th>Place</th><th>Interested in</th><th>Message</th><th>Status</th><th>Received</th><th aria-label="Open" /></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === 'new' ? 'is-new' : ''} onClick={() => navigate(`/admin/entries/${r.id}`)}>
                    <td>
                      <span className="ent-name">
                        <i className="enq-av" style={{ background: hue(r.name), color: '#fff' }}>{initials(r.name)}</i>
                        <strong>{r.name}</strong>
                      </span>
                    </td>
                    <td><span className="ent-two"><b>{r.mobile}</b><em>{r.email}</em></span></td>
                    <td><span className="ent-two"><b>{r.district || '—'}</b><em>{r.state}</em></span></td>
                    <td><span className="enq-tag">{r.interest || '—'}</span></td>
                    <td className="ent-msg">{r.message || '—'}</td>
                    <td><span className={`ad-pill ad-pill--${r.status}`}>{r.status}</span></td>
                    <td className="ent-time" title={fmtDate(r.createdAt)}>{ago(r.createdAt)}</td>
                    <td className="ent-go"><Icon name="chevron" size={16} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

    </>
  )
}

/* ---------------- Single enquiry (detail page) ---------------- */
export function EntryDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, setData, error } = useLoad('/admin/submissions')
  const { refreshCount } = useAdmin()
  const toast = useToast()
  const ask = useConfirm()
  const r = data?.find((x) => x.id === id)
  async function setStatus(status) {
    await api(`/admin/submissions/${r.id}`, { method: 'PATCH', body: { status } })
    setData(data.map((x) => (x.id === r.id ? { ...x, status } : x)))
    refreshCount()
    toast(`Marked as ${status}`)
  }
  async function remove() {
    if (!(await ask({ title: 'Delete this enquiry?', message: `The enquiry from ${r.name} will be deleted. This cannot be undone.`, confirmText: 'Delete', tone: 'danger' }))) return
    await api(`/admin/submissions/${r.id}`, { method: 'DELETE' })
    refreshCount()
    toast('Enquiry deleted')
    navigate('/admin/entries')
  }
  if (error) return <p className="ad-err">{error}</p>
  if (!data) return <Skeleton rows={4} />
  if (!r) return <Empty title="Enquiry not found" text="It may have been deleted."><Link to="/admin/entries" className="ad-btn ad-btn--primary">Back to Form entries</Link></Empty>
  const idx = data.findIndex((x) => x.id === id)
  const prev = data[idx - 1]
  const next = data[idx + 1]
  return (
    <>
      <Link to="/admin/entries" className="ad-back"><Icon name="chevron" size={14} /> Back to Form entries</Link>
      <section className="ad-card ad-detail-head">
        <span className="ad-person ad-person--lg"><i style={{ background: hue(r.name) }}>{initials(r.name)}</i><span><strong>{r.name}</strong><small>Received {fmtDate(r.createdAt)}</small></span></span>
        <div className="ad-actions">
          <a className="ad-btn ad-btn--primary" href={`tel:${r.mobile}`}><Icon name="call" size={16} /> Call</a>
          <a className="ad-btn" href={`mailto:${r.email}`}><Icon name="mail" size={16} /> Email</a>
          <button type="button" className="ad-btn ad-btn--danger" onClick={remove}><Icon name="trash" size={16} /> Delete</button>
        </div>
      </section>
      <div className="ad-grid2 ad-grid2--rev">
        <section className="ad-card">
          <h2>Enquiry details</h2>
          <dl className="ad-dl ad-dl--grid">
            {[['Full name', r.name], ['Mobile', r.mobile], ['Email', r.email], ['Interested in', r.interest], ['State', r.state], ['District', r.district], ['Preferred location', r.location], ['Submitted', fmtDate(r.createdAt)], ['Email to the society', r.emailed ? `Sent to ${r.emailedTo}` : r.emailError ? `Not sent (${r.emailError})` : 'Sending…']].map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>
            ))}
          </dl>
          <h2>Message</h2>
          <p className="ad-message">{r.message || 'The person did not leave a message.'}</p>
        </section>
        <section className="ad-card">
          <h2>Follow-up status</h2>
          <div className="ad-seg-btns ad-seg-btns--full" role="group" aria-label="Status">
            {STATUSES.map((s) => <button key={s} type="button" className={r.status === s ? 'is-on' : ''} onClick={() => setStatus(s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}
          </div>
          <p className="ad-muted">Mark an enquiry “contacted” after you reach out, and “closed” once the member has been helped.</p>
          <div className="ad-pager">
            <button type="button" className="ad-btn" disabled={!prev} onClick={() => navigate(`/admin/entries/${prev.id}`)}>← Newer</button>
            <button type="button" className="ad-btn" disabled={!next} onClick={() => navigate(`/admin/entries/${next.id}`)}>Older →</button>
          </div>
        </section>
      </div>
    </>
  )
}
