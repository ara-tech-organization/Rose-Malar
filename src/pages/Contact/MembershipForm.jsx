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

export default function MembershipForm() {
  const navigate = useNavigate()
  const settings = useCmsSetting('settings', NONE)
  const cfg = settings.form || {}
  const interests = cfg.interests?.length ? cfg.interests : INTERESTS
  const enabled = cfg.enabled !== false
  const [form, setForm] = useState(INITIAL_FORM)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const interest = interests.includes(form.interest) ? form.interest : interests[0]

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      await api('/submissions', { method: 'POST', body: { ...form, interest } })
      setForm(INITIAL_FORM)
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
          <form className="membership-form-card" onSubmit={handleSubmit}>
            <h3>Membership Enquiry Form</h3>

            <div className="membership-form-grid">
              <label>
                Full Name
                <input type="text" name="name" value={form.name} onChange={handleChange} required />
              </label>
              <label>
                Mobile Number
                <input type="tel" name="mobile" value={form.mobile} onChange={handleChange} required />
              </label>
              <label>
                Email Address
                <input type="email" name="email" value={form.email} onChange={handleChange} required />
              </label>
              <label>
                State
                <input type="text" name="state" value={form.state} onChange={handleChange} />
              </label>
              <label>
                District
                <input type="text" name="district" value={form.district} onChange={handleChange} />
              </label>
              <label>
                Preferred Location
                <input type="text" name="location" value={form.location} onChange={handleChange} />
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
              <textarea name="message" rows="3" value={form.message} onChange={handleChange} />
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
