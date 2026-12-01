import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api, getToken, setToken } from '../cms/api'
import logo from '../assets/Logo.png'
import { Icon } from './Icon'
import { useCms } from '../cms/CmsContext'
import { ConfirmProvider } from './Confirm'
import { ToastProvider } from './Toast'
import ContentEditor from './ContentEditor'
import SettingsPage from './SettingsPage'
import SeoPage from './SeoPage'
import { Dashboard, EntryDetail, Entries, MediaLibrary, Overrides } from './pages'
import './admin.css'
import './admin-theme.css'
import './admin-login.css'
import './admin-content.css'

const AdminCtx = createContext({ newCount: 0, refreshCount: () => {}, setUser: () => {}, logout: () => {} })
// eslint-disable-next-line react-refresh/only-export-components
export const useAdmin = () => useContext(AdminCtx)

const RAMP = [[92, 25, 82], [196, 63, 150], [31, 166, 221]]
const ramp = (t) => {
  const k = t * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(k))
  const f = k - i
  return `rgb(${RAMP[i].map((v, j) => Math.round(v + (RAMP[i + 1][j] - v) * f)).join(',')})`
}
const WELCOME = [...'Welcome']
const PETALS = [['8%', 0, 1], ['21%', 0.5, 0.7], ['34%', 0.2, 1.2], ['47%', 0.9, 0.8], ['61%', 0.3, 1.1], ['74%', 0.7, 0.75], ['88%', 0.1, 1]]

function Login({ onLogin }) {
  const navigate = useNavigate()
  const [remember, setRemember] = useState(() => !!localStorage.getItem('rm-remember-user'))
  const [f, setF] = useState(() => ({ username: localStorage.getItem('rm-remember-user') || '', password: '' }))
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const [name, setName] = useState('')
  const [shake, setShake] = useState(0)
  const [mode, setMode] = useState('login') // 'login' | 'forgot' | 'code' | 'key'
  const [rs, setRs] = useState({ email: '', key: '', code: '', next: '', again: '' })
  const [sentTo, setSentTo] = useState('')
  const [devNote, setDevNote] = useState('')
  const [notice, setNotice] = useState('')
  async function sendCode(e) {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api('/auth/forgot', { method: 'POST', body: { email: rs.email } })
      setSentTo(r.sentTo || '')
      setDevNote(r.devNote || '')
      setMode('code')
    } catch (x) {
      setError(x.message)
      setShake((n) => n + 1)
    }
    setBusy(false)
  }
  async function doOtp(e) {
    e.preventDefault()
    setError('')
    if (rs.next !== rs.again) return setError('The new passwords do not match')
    setBusy(true)
    try {
      await api('/auth/reset-otp', { method: 'POST', body: { otp: rs.code, next: rs.next } })
      setRs((r) => ({ email: r.email, key: '', code: '', next: '', again: '' }))
      setF((x) => ({ ...x, password: '' }))
      setNotice('Password changed. Sign in with your new password.')
      setMode('login')
    } catch (x) {
      setError(x.message)
      setShake((n) => n + 1)
    }
    setBusy(false)
  }
  async function doReset(e) {
    e.preventDefault()
    setError('')
    if (rs.next !== rs.again) return setError('The new passwords do not match')
    setBusy(true)
    try {
      await api('/auth/reset-password', { method: 'POST', body: { resetKey: rs.key, next: rs.next } })
      setRs((r) => ({ email: r.email, key: '', code: '', next: '', again: '' }))
      setF((x) => ({ ...x, password: '' }))
      setNotice('Password changed. Sign in with your new password.')
      setMode('login')
    } catch (x) {
      setError(x.message)
      setShake((n) => n + 1)
    }
    setBusy(false)
  }
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api('/auth/login', { method: 'POST', body: f })
      setToken(r.token)
      if (remember) localStorage.setItem('rm-remember-user', f.username)
      else localStorage.removeItem('rm-remember-user')
      window.dispatchEvent(new Event('rm-auth-changed'))
      setName(r.username)
      setOk(true)
      setTimeout(() => {
        navigate('/admin', { replace: true }) // a fresh sign-in always opens the Dashboard
        onLogin(r.username)
      }, 2400)
    } catch (x) {
      setError(x.message)
      setShake((n) => n + 1)
      setBusy(false)
    }
  }
  return (
    <div className="lg">
      <div className="lg-bg" aria-hidden="true">
        <i className="lg-blob lg-b1" /><i className="lg-blob lg-b2" /><i className="lg-blob lg-b3" />
        <span className="lg-grain" />
      </div>

      <main className="lg-wrap">
        <section className="lg-hero">
          <div className="lg-brand">
            <span className="lg-logo"><img src={logo} alt="" /></span>
            <span className="lg-brand-text"><strong>Rose Malar</strong><small>Developmental Cooperative Society Limited</small></span>
          </div>

          <div className="lg-pitch">
            <p className="lg-eyebrow">Admin console</p>
            <h1>Manage your website,<br /><em>effortlessly.</em></h1>
            <p className="lg-sub">Update pages, photos and news, and read member enquiries, all in one place.</p>
          </div>

          <ul className="lg-features">
            <li><span><Icon name="edit" size={20} /></span><div><strong>Edit every page</strong><small>Change wording, links and pictures from simple forms.</small></div></li>
            <li><span><Icon name="image" size={20} /></span><div><strong>Gallery &amp; media</strong><small>Add photos, videos, board members and news.</small></div></li>
            <li><span><Icon name="inbox" size={20} /></span><div><strong>Member enquiries</strong><small>Every form submission, in real time.</small></div></li>
          </ul>
        </section>

        <div className="lg-side">
        <form key={shake} className={`lg-card ${shake ? 'is-shake' : ''} ${ok ? 'is-ok' : ''}`} onSubmit={{ forgot: sendCode, code: doOtp, key: doReset }[mode] || submit}>
          {mode === 'forgot' ? (
            <>
              <h2>Forgot password?</h2>
              <p className="lg-hint">Type your recovery email and we will send you a 6-digit code. It works for 10 minutes.</p>
              <label className="lg-field">
                <span>Your email</span>
                <span className="lg-input">
                  <Icon name="mail" size={18} />
                  <input autoFocus type="email" autoComplete="email" placeholder="you@example.com" value={rs.email} onChange={(e) => setRs({ ...rs, email: e.target.value })} required />
                </span>
              </label>
              {error && <p className="lg-error" role="alert"><Icon name="x" size={16} /> {error}</p>}
              <button className="lg-btn" disabled={busy}>{busy ? <><i className="lg-spin" /> Sending…</> : <>Email me a code</>}</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={() => { setMode('key'); setError('') }}>Use the reset key instead</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={() => { setMode('login'); setError('') }}>&larr; Back to sign in</button>
            </>
          ) : mode === 'code' ? (
            <>
              <h2>Enter your code</h2>
              <p className="lg-hint">If {sentTo || 'that address'} is the recovery email for this account, a 6-digit code is on its way. Type it below.</p>
              {devNote && <p className="lg-notice"><Icon name="check" size={16} /> {devNote}</p>}
              <label className="lg-field">
                <span>6-digit code</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={rs.code} onChange={(e) => setRs({ ...rs, code: e.target.value.replace(/\D/g, '') })} required />
                </span>
              </label>
              <label className="lg-field">
                <span>New password</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={rs.next} onChange={(e) => setRs({ ...rs, next: e.target.value })} required minLength={8} />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name="eye" size={18} /></button>
                </span>
              </label>
              <label className="lg-field">
                <span>Repeat new password</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Type it again" value={rs.again} onChange={(e) => setRs({ ...rs, again: e.target.value })} required minLength={8} />
                </span>
              </label>
              {error && <p className="lg-error" role="alert"><Icon name="x" size={16} /> {error}</p>}
              <button className="lg-btn" disabled={busy}>{busy ? <><i className="lg-spin" /> Resetting…</> : <>Reset password</>}</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={sendCode}>Send a new code</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={() => { setMode('login'); setError('') }}>&larr; Back to sign in</button>
            </>
          ) : mode === 'key' ? (
            <>
              <h2>Reset with the key</h2>
              <p className="lg-hint">Enter the RESET_KEY from your server's .env file, then choose a new password.</p>
              <label className="lg-field">
                <span>Reset key</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input autoFocus type="password" autoComplete="off" placeholder="RESET_KEY from the .env file" value={rs.key} onChange={(e) => setRs({ ...rs, key: e.target.value })} required />
                </span>
              </label>
              <label className="lg-field">
                <span>New password</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={rs.next} onChange={(e) => setRs({ ...rs, next: e.target.value })} required minLength={8} />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name="eye" size={18} /></button>
                </span>
              </label>
              <label className="lg-field">
                <span>Repeat new password</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Type it again" value={rs.again} onChange={(e) => setRs({ ...rs, again: e.target.value })} required minLength={8} />
                </span>
              </label>
              {error && <p className="lg-error" role="alert"><Icon name="x" size={16} /> {error}</p>}
              <button className="lg-btn" disabled={busy}>{busy ? <><i className="lg-spin" /> Resetting…</> : <>Reset password</>}</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={() => { setMode('forgot'); setError('') }}>Email me a code instead</button>
              <button type="button" className="lg-forgot lg-forgot--center" onClick={() => { setMode('login'); setError('') }}>&larr; Back to sign in</button>
            </>
          ) : (
            <>
              <h2>Sign in</h2>
              <p className="lg-hint">Enter your admin details to continue.</p>
              {notice && <p className="lg-notice" role="status"><Icon name="check" size={16} /> {notice}</p>}
              <label className="lg-field">
                <span>Username</span>
                <span className="lg-input">
                  <Icon name="user" size={18} />
                  <input autoFocus id="rm-username" name="username" type="text" autoComplete="username" placeholder="admin" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
                </span>
              </label>
              <label className="lg-field">
                <span>Password</span>
                <span className="lg-input">
                  <Icon name="lock" size={18} />
                  <input id="rm-password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name="eye" size={18} /></button>
                </span>
              </label>
              <div className="lg-row">
                <label className="lg-remember"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>Remember me</span></label>
                <button type="button" className="lg-forgot" onClick={() => { setMode('forgot'); setError(''); setNotice('') }}>Forgot password?</button>
              </div>
              {error && <p className="lg-error" role="alert"><Icon name="x" size={16} /> {error}</p>}
              <button className="lg-btn" disabled={busy}>
                {busy ? <><i className="lg-spin" /> Signing in…</> : <>Sign in <Icon name="chevron" size={18} /></>}
              </button>
              <p className="lg-foot"><Icon name="lock" size={13} /> Secure, private access for site administrators</p>
            </>
          )}
        </form>
        </div>
      </main>
      <footer className="lg-copy">© {new Date().getFullYear()} Rose Malar Developmental Cooperative Society Limited</footer>

      {ok && (
        <div className="lg-welcome" role="status" aria-live="polite">
          <div className="lg-w-orbs" aria-hidden="true"><i className="lg-w-orb lg-w-o1" /><i className="lg-w-orb lg-w-o2" /><i className="lg-w-orb lg-w-o3" /></div>
          <div className="lg-w-petals" aria-hidden="true">
            {PETALS.map(([x, d, sc]) => <i key={x} className="lg-w-petal" style={{ '--x': x, '--d': `${d}s`, '--s': sc }} />)}
          </div>
          <div className="lg-w-inner">
            <span className="lg-w-badge">
              <img src={logo} alt="" />
              <b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></b>
            </span>
            <h1 className="lg-w-big" aria-label="Welcome">
              {WELCOME.map((c, i) => (
                <span key={i} style={{ color: ramp(i / (WELCOME.length - 1)), animationDelay: `${0.35 + i * 0.07}s` }}>{c}</span>
              ))}
            </h1>
            <p className="lg-w-user"><i>{name.charAt(0).toUpperCase()}</i>{name.charAt(0).toUpperCase() + name.slice(1)}</p>
            <p className="lg-w-open">Opening your dashboard<span className="lg-w-dots" aria-hidden="true"><i /><i /><i /></span></p>
          </div>
        </div>
      )}
    </div>
  )
}

// Pages: each one opens that page in the editor (its lists, like gallery photos, are on the page too).
const NAV = [
  {
    title: 'Main',
    icon: 'dash',
    items: [
      { to: '', label: 'Dashboard', icon: 'dash' },
      { to: 'media', label: 'Media library', icon: 'folder' },
      { to: 'seo', label: 'SEO', icon: 'search' },
    ],
  },
  {
    title: 'Pages',
    icon: 'globe',
    items: [
      { tab: 'header', label: 'Header', icon: 'edit' }, { tab: 'home', label: 'Home', icon: 'text' }, { tab: 'about', label: 'About', icon: 'text' },
      { tab: 'products', label: 'Products', icon: 'text' }, { tab: 'impact', label: 'Impact', icon: 'text' }, { tab: 'leadership', label: 'Governance', icon: 'text' },
      { tab: 'photo-gallery', label: 'Photo Gallery', icon: 'text' }, { tab: 'media-room', label: 'Media Room', icon: 'text' }, { tab: 'contact', label: 'Contact', icon: 'text' }, { tab: 'thankyou', label: 'Thank You', icon: 'text' },
      { tab: 'footer', label: 'Footer', icon: 'edit' },
    ],
  },
  { title: 'Enquiries', icon: 'inbox', items: [{ to: 'entries', label: 'Form entries', icon: 'inbox' }] },
]

function Shell({ user, onLogout, onUser }) {
  const [collapsed, setCollapsed] = useState(false)
  const [menu, setMenu] = useState(false)
  const [pop, setPop] = useState(null) // 'bell' | 'user'
  const [newCount, setNewCount] = useState(0)
  const { pathname, search } = useLocation()
  const { live } = useCms()
  const popRef = useRef(null)
  const section = pathname.replace(/^\/admin\/?/, '').split('/')[0]
  const [manual, setManual] = useState(null) // the group you opened or closed by hand, for the current page
  const [mainOpen, setMainOpen] = useState(true) // Main stays open; only its own header closes it
  // the page open in the Content editor (the address says ?tab=about, or the last one used)
  const tabNow = new URLSearchParams(search).get('tab') ?? localStorage.getItem('rm_ce_tab') ?? 'home'
  const isTab = (tab) => pathname === '/admin/content' && tabNow === tab
  // Pages and Enquiries take turns (accordion). They follow the page you are on, until you open or close one yourself.
  const here = pathname + search
  const activeGroup = NAV.filter((g) => g.title !== 'Main').find((g) => g.items.some((it) => (it.tab ? isTab(it.tab) : it.to === section)))?.title
  const openGroup = manual && manual.at === here ? manual.title : activeGroup
  const isOpen = (g) => (g.title === 'Main' ? mainOpen : openGroup === g.title)

  const refreshCount = useCallback(() => {
    api('/admin/stats').then((s) => setNewCount(s.newSubmissions)).catch(() => {})
  }, [])
  useEffect(() => {
    refreshCount()
    const t = setInterval(refreshCount, 30000)
    return () => clearInterval(t)
  }, [refreshCount])
  useEffect(() => {
    const on = (e) => e.detail?.type === 'submission' && refreshCount()
    window.addEventListener('rm-ws', on)
    return () => window.removeEventListener('rm-ws', on)
  }, [refreshCount])
  useEffect(() => {
    const close = (e) => popRef.current && !popRef.current.contains(e.target) && setPop(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <AdminCtx.Provider value={{ newCount, refreshCount, setUser: onUser, logout: onLogout }}>
      <div className={`ad-shell ${menu ? 'ad-shell--menu' : ''} ${collapsed ? 'ad-shell--collapsed' : ''}`}>
        <aside className="ad-side" onClick={(e) => e.target.closest('a') && setMenu(false)}>
          <div className="ad-brand">
            <img src={logo} alt="" />
            <span className="ad-nav-label">Rose Malar<small>Website admin</small></span>
          </div>
          <button type="button" className="ad-collapse" aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} onClick={() => setCollapsed(!collapsed)}>
            <span className={collapsed ? 'is-flip' : ''}><Icon name="chevron" size={14} /></span>
          </button>
          <nav>
            {NAV.map((g) => (
              <div key={g.title} className="ad-navgroup">
                <button type="button" className="ad-group" title={g.title} aria-expanded={isOpen(g)} onClick={() => (g.title === 'Main' ? setMainOpen(!mainOpen) : setManual({ at: here, title: isOpen(g) ? null : g.title }))}>
                  <Icon name={g.icon} size={19} /><span className="ad-nav-label">{g.title}</span>
                  <span className={isOpen(g) ? 'ad-chev ad-chev--open ad-nav-label' : 'ad-chev ad-nav-label'}><Icon name="chevron" size={14} /></span>
                </button>
                {isOpen(g) && g.items.map((it) => (it.tab ? (
                  <Link key={it.tab} to={`/admin/content?tab=${it.tab}`} className={`ad-nav ad-nav--sub ${isTab(it.tab) ? 'active' : ''}`} title={it.label}><Icon name={it.icon} size={17} /><span className="ad-nav-label">{it.label}</span></Link>
                ) : (
                  <NavLink key={it.to} to={`/admin${it.to ? `/${it.to}` : ''}`} end={it.to === ''} className="ad-nav ad-nav--sub" title={it.label}><Icon name={it.icon} size={17} /><span className="ad-nav-label">{it.label}</span>{it.to === 'entries' && newCount > 0 && <span className="ad-newdot" title={`${newCount} new`} aria-label={`${newCount} new`} />}</NavLink>
                )))}
              </div>
            ))}
            <NavLink to="/admin/settings" className="ad-nav" title="Settings"><Icon name="gear" size={19} /><span className="ad-nav-label">Settings</span></NavLink>
          </nav>
          <div className="ad-side-foot">
            <button type="button" className="ad-nav" onClick={onLogout} title="Logout"><Icon name="out" size={19} /><span className="ad-nav-label">Logout</span></button>
          </div>
        </aside>

        <div className="ad-main">
          <header className="ad-top">
            <button type="button" className="ad-burger" aria-label="Menu" onClick={() => setMenu(!menu)}><span /><span /><span /></button>
            <div className="ad-top-right" ref={popRef}>
              <a className="ad-viewsite" href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer"><Icon name="globe" size={16} /> View website</a>
              <span className={`ad-live ad-live--top ${live ? 'is-on' : ''}`} title={live ? 'Connected: changes reach every open page instantly' : 'Reconnecting to live updates…'}><i /> {live ? 'Live updates on' : 'Reconnecting…'}</span>
              <div className="ad-pop-wrap">
                <button type="button" className="ad-iconbtn" aria-label="Notifications" onClick={() => setPop(pop === 'bell' ? null : 'bell')}>
                  <Icon name="bell" size={20} />{newCount > 0 && <b className="ad-dot">{newCount > 9 ? '9+' : newCount}</b>}
                </button>
                {pop === 'bell' && (
                  <div className="ad-pop">
                    <h4>Notifications</h4>
                    {newCount ? (
                      <Link to="/admin/entries" onClick={() => setPop(null)} className="ad-pop-item">
                        <span className="ad-tone--magenta"><Icon name="inbox" size={16} /></span>
                        <span><strong>{newCount} new enquir{newCount === 1 ? 'y' : 'ies'}</strong><small>Tap to open Form entries</small></span>
                      </Link>
                    ) : <p className="ad-pop-empty">You are all caught up.</p>}
                  </div>
                )}
              </div>
              <div className="ad-pop-wrap">
                <button type="button" className="ad-user" onClick={() => setPop(pop === 'user' ? null : 'user')}>
                  <span className="ad-avatar">{user[0].toUpperCase()}</span>
                  <span className="ad-user-text"><strong>{user}</strong></span>
                </button>
                {pop === 'user' && (
                  <div className="ad-pop ad-pop--menu">
                    <Link to="/admin/settings" onClick={() => setPop(null)} className="ad-pop-link"><Icon name="gear" size={16} /> Settings</Link>
                    <button type="button" className="ad-pop-link" onClick={onLogout}><Icon name="out" size={16} /> Log out</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <div className="ad-content">
            <Routes>
              <Route index element={<Dashboard user={user} />} />
              <Route path="content" element={<ContentEditor />} />
              <Route path="overrides" element={<Overrides />} />
              <Route path="media" element={<MediaLibrary />} />
              <Route path="seo" element={<SeoPage />} />
              <Route path="gallery" element={<Navigate to="/admin/content?tab=photo-gallery" replace />} />
              <Route path="leadership" element={<Navigate to="/admin/content?tab=leadership" replace />} />
              <Route path="press" element={<Navigate to="/admin/content?tab=media-room" replace />} />
              <Route path="entries" element={<Entries />} />
              <Route path="entries/:id" element={<EntryDetail />} />
              <Route path="settings" element={<SettingsPage user={user} />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </div>
        </div>
      </div>
    </AdminCtx.Provider>
  )
}

export default function AdminApp() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(!!getToken())

  useEffect(() => {
    if (!getToken()) return
    api('/auth/me').then((r) => setUser(r.username)).catch(() => {}).finally(() => setChecking(false))
  }, [])
  useEffect(() => {
    const out = () => setUser(null)
    window.addEventListener('rm-auth-expired', out)
    return () => window.removeEventListener('rm-auth-expired', out)
  }, [])

  function logout() {
    setToken(null)
    window.dispatchEvent(new Event('rm-auth-changed'))
    setUser(null)
  }
  if (checking) return <div className="ad-root"><div className="ad-splash"><img src={logo} alt="" /></div></div>
  return (
    <div className="ad-root" data-cms-ui>
      <ToastProvider><ConfirmProvider>{user ? <Shell user={user} onLogout={logout} onUser={setUser} /> : <Login onLogin={setUser} />}</ConfirmProvider></ToastProvider>
    </div>
  )
}
