import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Reveal from '../../components/Reveal'
import CustomSelect from '../../components/CustomSelect'
import { api } from '../../cms/api'
import { useCmsSetting } from '../../cms/CmsContext'
import { DEFAULT_INTERESTS } from '../../data/formDefaults'
import './MembershipForm.css'

const INTERESTS = DEFAULT_INTERESTS
const NONE = {}

const INITIAL_FORM = {
  name: '',
  mobile: '',
  email: '',
  state: '',
  district: '',
  location: '',
  interest: INTERESTS[0],
  message: '',
}

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u
const PLACE_RE = /^[\p{L}\p{M}][\p{L}\p{M}\d ,.'()/-]*$/u
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Keeps just the digits of an Indian mobile number (accepts +91, 91 or 0 in front).
const mobileDigits = (v) => {
  let d = String(v).replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}

function validate(f) {
  const e = {}
  const name = f.name.trim()
  if (!name) e.name = 'Please enter your full name.'
  else if (name.length < 2) e.name = 'Name is too short.'
  else if (!NAME_RE.test(name)) e.name = 'Use letters only in the name.'
  else if (name.length > 120) e.name = 'Name is too long.'

  if (!f.mobile.trim()) e.mobile = 'Please enter your mobile number.'
  else if (!/^[6-9]\d{9}$/.test(mobileDigits(f.mobile))) e.mobile = 'Enter a valid 10-digit mobile number.'

  const email = f.email.trim()
  if (!email) e.email = 'Please enter your email address.'
  else if (!EMAIL_RE.test(email) || email.length > 160) e.email = 'Enter a valid email, like name@example.com.'

  for (const [k, label] of [['state', 'State'], ['district', 'District']]) {
    const v = f[k].trim()
    if (v && (v.length < 2 || !PLACE_RE.test(v))) e[k] = `Enter a valid ${label.toLowerCase()}.`
  }
  if (f.location.trim() && !PLACE_RE.test(f.location.trim())) e.location = 'Enter a valid location.'
  if (f.message.length > 2000) e.message = 'Message is too long (2000 letters at most).'
  return e
}

export default function MembershipForm() {
  const navigate = useNavigate()
  const settings = useCmsSetting('settings', NONE)
  const cfg = settings.form || {}
  const interests = cfg.interests?.length ? cfg.interests : INTERESTS
  const enabled = cfg.enabled !== false
  const [form, setForm] = useState(INITIAL_FORM)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState({})
  const errors = validate(form)
  const shown = (k) => (touched[k] ? errors[k] : undefined)
  const interest = interests.includes(form.interest) ? form.interest : interests[0]

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }
  const handleBlur = (event) => setTouched((t) => ({ ...t, [event.target.name]: true }))

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const bad = Object.keys(errors)
    if (bad.length) {
      setTouched({ name: true, mobile: true, email: true, state: true, district: true, location: true, message: true })
      event.currentTarget.querySelector(`[name="${bad[0]}"]`)?.focus()
      return
    }
    setSending(true)
    try {
      await api('/submissions', { method: 'POST', body: { ...form, name: form.name.trim(), email: form.email.trim(), mobile: mobileDigits(form.mobile), interest } })
      setForm(INITIAL_FORM)
      setTouched({})
      navigate('/thankyou', { state: { name: form.name } })
    } catch {
      setError('Sorry, we could not send your enquiry just now. Please try again, or call us.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section id="membership" className="section membership">
      <div className="container">
        <Reveal>
          <div className="section-header section-header--center">
            <span className="section-eyebrow">Let&rsquo;s Grow Together</span>
            <h2>Become a Member of Rose Malar</h2>
            <p>
              Join a cooperative community built around mutual assistance,
              financial inclusion and shared development.
            </p>
            <p className="membership-download">
              <strong>Membership forms download</strong> — form to be published here.
            </p>
          </div>
        </Reveal>

        <Reveal>
          {!enabled ? (
            <div className="membership-form-card">
              <h3>Online enquiries are paused</h3>
              <p>We are not taking online enquiries right now. Please call us or visit your nearest branch.</p>
            </div>
          ) : (
          <form className="membership-form-card" onSubmit={handleSubmit} noValidate>
            <h3>Membership Enquiry Form</h3>

            <div className="membership-form-grid">
              <label>
                Full Name
                <input type="text" name="name" value={form.name} onChange={handleChange} onBlur={handleBlur} autoComplete="name" maxLength={120} aria-invalid={!!shown('name')} />
                {shown('name') && <span className="field-error" role="alert">{shown('name')}</span>}
              </label>
              <label>
                Mobile Number
                <input type="tel" name="mobile" value={form.mobile} onChange={handleChange} onBlur={handleBlur} autoComplete="tel" inputMode="tel" maxLength={16} placeholder="10-digit mobile number" aria-invalid={!!shown('mobile')} />
                {shown('mobile') && <span className="field-error" role="alert">{shown('mobile')}</span>}
              </label>
              <label>
                Email Address
                <input type="email" name="email" value={form.email} onChange={handleChange} onBlur={handleBlur} autoComplete="email" maxLength={160} aria-invalid={!!shown('email')} />
                {shown('email') && <span className="field-error" role="alert">{shown('email')}</span>}
              </label>
              <label>
                State
                <input type="text" name="state" value={form.state} onChange={handleChange} onBlur={handleBlur} autoComplete="address-level1" maxLength={80} aria-invalid={!!shown('state')} />
                {shown('state') && <span className="field-error" role="alert">{shown('state')}</span>}
              </label>
              <label>
                District
                <input type="text" name="district" value={form.district} onChange={handleChange} onBlur={handleBlur} autoComplete="address-level2" maxLength={80} aria-invalid={!!shown('district')} />
                {shown('district') && <span className="field-error" role="alert">{shown('district')}</span>}
              </label>
              <label>
                Preferred Location
                <input type="text" name="location" value={form.location} onChange={handleChange} onBlur={handleBlur} maxLength={120} aria-invalid={!!shown('location')} />
                {shown('location') && <span className="field-error" role="alert">{shown('location')}</span>}
              </label>
              <div className="membership-form-full">
                <CustomSelect
                  label="Interested In"
                  name="interest"
                  value={interest}
                  onChange={handleChange}
                  options={interests}
                />
              </div>
            </div>

            <label>
              Message
              <textarea name="message" rows="3" maxLength={2000} value={form.message} onChange={handleChange} onBlur={handleBlur} aria-invalid={!!shown('message')} />
              {shown('message') && <span className="field-error" role="alert">{shown('message')}</span>}
            </label>

            <div className="membership-form-footer">
              <input type="text" name="website" tabIndex="-1" autoComplete="off" aria-hidden="true" value={form.website || ''} onChange={handleChange} style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
              <button type="submit" className="btn btn-primary" disabled={sending}>
                {sending ? 'Sending…' : 'Submit Enquiry'}
              </button>
              {error && <p className="membership-form-success" role="alert" style={{ color: '#b3261e' }}>{error}</p>}
            </div>
          </form>
          )}
        </Reveal>
      </div>
    </section>
  )
}
