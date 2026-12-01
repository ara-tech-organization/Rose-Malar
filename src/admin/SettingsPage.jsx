import { useRef, useState } from 'react'
import { api, encodeContent, setToken } from '../cms/api'
import { useCms } from '../cms/CmsContext'
import { DEFAULT_INTERESTS, DEFAULT_SUCCESS } from '../data/formDefaults'
import { useAdmin } from './AdminApp'
import { Icon } from './Icon'
import { PageHead } from './pages'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'

function Block({ title, hint, children }) {
  return (
    <section className="ad-card ad-card--big ad-sblock">
      <header><h2>{title}</h2>{hint && <p>{hint}</p>}</header>
      {children}
    </section>
  )
}

const TABS = [
  { id: 'account', icon: 'users', label: 'Account', hint: 'Username, email, password' },
  { id: 'security', icon: 'lock', label: 'Security', hint: 'Devices and sessions' },
  { id: 'form', icon: 'inbox', label: 'Enquiry form', hint: 'Emails, message, choices' },
  { id: 'backup', icon: 'save', label: 'Backup & restore', hint: 'Save or reset content' },
]

function Switch({ checked, onChange, children }) {
  return (
    <label className="ad-switch ad-switch--row">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
      <span>{children}</span>
    </label>
  )
}

export default function SettingsPage({ user }) {
  const toast = useToast()
  const ask = useConfirm()
  const { saved, saveLists } = useCms()
  const { setUser } = useAdmin()
  const settings = saved.lists?.settings || {}
  const [tab, setTab] = useState(() => { const t = localStorage.getItem('rm-settings-tab'); return TABS.some((x) => x.id === t) ? t : 'account' })
  const go = (t) => { setTab(t); localStorage.setItem('rm-settings-tab', t) }

  // ---- account
  const [nameForm, setNameForm] = useState({ username: user, password: '' })
  const [pw, setPw] = useState({ current: '', next: '', again: '' })
  const failed = (e) => toast(e.message, 'err')

  async function changeUsername(e) {
    e.preventDefault()
    try {
      const r = await api('/auth/username', { method: 'POST', body: nameForm })
      setToken(r.token)
      setUser(r.username)
      setNameForm({ username: r.username, password: '' })
      toast('Username changed')
    } catch (x) { failed(x) }
  }
  async function changePassword(e) {
    e.preventDefault()
    if (pw.next !== pw.again) return toast('The new passwords do not match', 'err')
    try {
      await api('/auth/password', { method: 'POST', body: { current: pw.current, next: pw.next } })
      setPw({ current: '', next: '', again: '' })
      toast('Password changed')
    } catch (x) { failed(x) }
  }
  async function signOutEverywhere() {
    if (!(await ask({ title: 'Sign out of all other devices?', message: 'Phones and other browsers will need to sign in again. This device stays signed in.', confirmText: 'Sign them out' }))) return
    try {
      const r = await api('/auth/signout-all', { method: 'POST' })
      setToken(r.token)
      toast('Signed out everywhere else')
    } catch (x) { failed(x) }
  }

  // ---- enquiry form
  const form0 = settings.form || {}
  const [form, setForm] = useState({
    enabled: form0.enabled !== false,
    notifyTo: form0.notifyTo || 'cooperativesociety@bwda.org.in',
    successMessage: form0.successMessage || '',
    interests: (form0.interests?.length ? form0.interests : DEFAULT_INTERESTS).join('\n'),
  })
  const [savingForm, setSavingForm] = useState(false)
  async function saveForm() {
    const interests = form.interests.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!interests.length) return toast('Add at least one choice for “Interested in”', 'err')
    const notifyTo = form.notifyTo.trim()
    if (!/^\S+@\S+\.\S+$/.test(notifyTo)) return toast('Type a valid email for “Send new enquiries to”', 'err')
    setSavingForm(true)
    try {
      await saveLists({ ...saved.lists, settings: { ...settings, form: { enabled: form.enabled, notifyTo, successMessage: form.successMessage.trim(), interests } } })
      toast('Enquiry form settings saved')
    } catch (x) { failed(x) }
    setSavingForm(false)
  }

  // ---- backup, restore, reset
  const fileRef = useRef(null)
  const [confirmText, setConfirmText] = useState('')
  function download() {
    const backup = { app: 'rose-malar-cms', version: 1, exportedAt: new Date().toISOString(), content: { texts: saved.texts, links: saved.links, images: saved.images, lists: saved.lists } }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    a.download = `rose-malar-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    toast('Backup downloaded')
  }
  async function restore(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const c = data?.content
      const ok = data?.app === 'rose-malar-cms' && c && ['texts', 'links', 'images', 'lists'].every((k) => c[k] && typeof c[k] === 'object')
      if (!ok) return toast('That file is not a Rose Malar backup', 'err')
      if (!(await ask({ title: 'Restore this backup?', message: 'Your current text, link, picture and list changes will be replaced by the backup.', confirmText: 'Restore', tone: 'danger' }))) return
      await api('/admin/content', { method: 'PUT', body: encodeContent(c) })
      toast('Backup restored. The website is updated.')
    } catch (x) { toast(x.message.startsWith('Unexpected') ? 'That file could not be read' : x.message, 'err') }
  }
  async function resetAll() {
    try {
      await api('/admin/content', { method: 'PUT', body: encodeContent({ texts: {}, links: {}, images: {}, lists: {} }) })
      setConfirmText('')
      toast('The website is back to its original content')
    } catch (x) { failed(x) }
  }

  return (
    <>
      <PageHead icon="gear" title="Settings" sub="Account, security, enquiry form and backup." />

      <div className="ad-st">
        <nav className="ad-st-nav" aria-label="Settings sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
              <span><Icon name={t.icon} size={18} /></span>
              <div><strong>{t.label}</strong><small>{t.hint}</small></div>
            </button>
          ))}
        </nav>

        <div className="ad-st-body">
          {tab === 'account' && (
            <>
              <Block title="Username" hint="The name you type to sign in.">
                <form onSubmit={changeUsername} className="ad-form">
                  <div className="ad-fgrid">
                    <label>Username<input type="text" value={nameForm.username} onChange={(e) => setNameForm({ ...nameForm, username: e.target.value })} required autoComplete="username" /></label>
                    <label>Your password (to confirm)<input type="password" value={nameForm.password} onChange={(e) => setNameForm({ ...nameForm, password: e.target.value })} required autoComplete="current-password" /></label>
                  </div>
                  <div className="ad-st-foot"><button className="ad-btn ad-btn--primary" type="submit" disabled={nameForm.username === user && !nameForm.password}>Change username</button></div>
                </form>
              </Block>

              <Block title="Password" hint="Choose at least 8 characters.">
                <form onSubmit={changePassword} className="ad-form">
                  <label>Current password<input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required autoComplete="current-password" /></label>
                  <div className="ad-fgrid">
                    <label>New password<input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} autoComplete="new-password" /></label>
                    <label>Repeat new password<input type="password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required autoComplete="new-password" /></label>
                  </div>
                  <div className="ad-st-foot"><button className="ad-btn ad-btn--primary" type="submit">Update password</button></div>
                </form>
              </Block>
            </>
          )}

          {tab === 'security' && (
            <Block title="Sign out everywhere" hint="Sessions last 12 hours.">
              <p className="ad-set-text">Signed in on a shared or lost device? Sign out everywhere else. You stay signed in here.</p>
              <div className="ad-st-foot ad-st-foot--left"><button type="button" className="ad-btn" onClick={signOutEverywhere}><Icon name="out" size={16} /> Sign out of all other devices</button></div>
            </Block>
          )}

          {tab === 'form' && (
            <Block title="Membership enquiry form" hint="The form on the Contact page.">
              <div className="ad-form">
                <Switch checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })}>Accept online enquiries</Switch>
                <label>Send every new enquiry by email to<input type="email" value={form.notifyTo} onChange={(e) => setForm({ ...form, notifyTo: e.target.value })} placeholder="cooperativesociety@bwda.org.in" /></label>
                <small className="ad-set-hint">Each enquiry is also saved in Form entries. Emails need the server mail account (SMTP) to be set up.</small>
                <div className="ad-fgrid">
                  <label>Thank-you message<textarea rows="6" placeholder={DEFAULT_SUCCESS} value={form.successMessage} onChange={(e) => setForm({ ...form, successMessage: e.target.value })} /></label>
                  <label>“Interested in” choices (one per line)<textarea rows="6" value={form.interests} onChange={(e) => setForm({ ...form, interests: e.target.value })} /></label>
                </div>
                <div className="ad-st-foot"><button type="button" className="ad-btn ad-btn--primary" disabled={savingForm} onClick={saveForm}>{savingForm ? 'Saving…' : 'Save form settings'}</button></div>
              </div>
            </Block>
          )}

          {tab === 'backup' && (
            <>
              <div className="ad-fgrid">
                <Block title="Download a backup" hint="Keep a copy of all your text, link, picture and list changes.">
                  <div className="ad-st-foot ad-st-foot--left"><button type="button" className="ad-btn ad-btn--primary" onClick={download}><Icon name="upload" size={16} /> Download a backup</button></div>
                </Block>
                <Block title="Restore from a backup" hint="Replace the current changes with a saved backup file.">
                  <div className="ad-st-foot ad-st-foot--left"><button type="button" className="ad-btn" onClick={() => fileRef.current.click()}><Icon name="undo" size={16} /> Restore from a backup</button></div>
                  <input ref={fileRef} type="file" hidden accept="application/json,.json" onChange={restore} />
                </Block>
              </div>
              <p className="ad-set-hint">Files you uploaded to the Media library are not inside the backup file; they stay in the library.</p>
              <div className="ad-set-danger">
                <div>
                  <strong>Reset the whole website</strong>
                  <p>Removes every change you made and goes back to the original content. Download a backup first. This cannot be undone.</p>
                </div>
                <div className="ad-set-danger-do">
                  <input type="text" placeholder="Type RESET to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} aria-label="Type RESET to confirm" />
                  <button type="button" className="ad-btn ad-btn--danger" disabled={confirmText !== 'RESET'} onClick={resetAll}><Icon name="trash" size={16} /> Reset</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
