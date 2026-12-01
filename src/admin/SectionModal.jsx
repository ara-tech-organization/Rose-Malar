import { useState } from 'react'
import { createPortal } from 'react-dom'
import MediaPicker from '../cms/MediaPicker'
import { Icon } from './Icon'
import Select from './Select'

// eslint-disable-next-line react-refresh/only-export-components
export const newSection = (page) => ({
  id: `sec-${Date.now().toString(36)}`,
  page,
  after: 'bottom',
  layout: 'left',
  bg: 'white',
  eyebrow: '',
  heading: '',
  body: '',
  image: '',
  buttonText: '',
  buttonLink: '',
})

const LAYOUTS = [['left', 'Picture on the left'], ['right', 'Picture on the right'], ['text', 'Text only (centred)']]

/** Add / edit a custom section. */
export default function SectionModal({ initial, isNew, pageName, anchors = [], onSave, onClose }) {
  const [s, setS] = useState(initial)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch) => setS((x) => ({ ...x, ...patch }))

  async function submit(e) {
    e.preventDefault()
    if (!s.heading.trim() && !s.body.trim()) return setError('Add a heading or some text for the section.')
    if (s.buttonText.trim() && !s.buttonLink.trim()) return setError('Add a link for the button, or clear the button text.')
    setBusy(true)
    try {
      await onSave({ ...s, place: s.after === 'top' ? 'top' : 'bottom', heading: s.heading.trim(), eyebrow: s.eyebrow.trim(), buttonText: s.buttonText.trim(), buttonLink: s.buttonLink.trim() })
    } catch (x) {
      setError(x.message)
      setBusy(false)
    }
  }

  return createPortal(
    <div className="ad-modal-bg" data-cms-ui onMouseDown={onClose}>
      <form className="ad-modal ad-modal--wide" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <div><h2>{isNew ? 'Add a new section' : 'Edit section'}</h2><p>{pageName} page</p></div>
          <button type="button" className="ad-iconbtn" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
        </header>
        <div className="ad-modal-body">
          <label className="ad-field ad-field--full">
            <span className="ad-label">Place it</span>
            <Select
              value={s.after}
              onChange={(v) => set({ after: v })}
              aria-label="Place it"
              options={[
                { value: 'top', label: 'At the very start (under the header)' },
                ...anchors.map((a) => ({ value: a.value, label: a.label })),
                ...(s.after !== 'top' && s.after !== 'bottom' && !anchors.some((a) => a.value === s.after) ? [{ value: s.after, label: 'Where it is now' }] : []),
                { value: 'bottom', label: 'At the very end (above the footer)' },
              ]}
            />
            <small className="ad-hint">You can also drag the section to a new place in the list.</small>
          </label>
          <label className="ad-field">
            <span className="ad-label">Layout</span>
            <Select value={s.layout} onChange={(v) => set({ layout: v })} options={LAYOUTS.map(([value, label]) => ({ value, label }))} aria-label="Layout" />
          </label>
          <label className="ad-field">
            <span className="ad-label">Small label above the heading (optional)</span>
            <input type="text" value={s.eyebrow} placeholder="e.g. Our Mission" onChange={(e) => set({ eyebrow: e.target.value })} />
          </label>
          <label className="ad-field">
            <span className="ad-label">Background</span>
            <Select value={s.bg} onChange={(v) => set({ bg: v })} options={[{ value: 'white', label: 'White' }, { value: 'soft', label: 'Soft rose tint' }]} aria-label="Background" />
          </label>
          <label className="ad-field ad-field--full">
            <span className="ad-label">Heading</span>
            <input type="text" autoFocus value={s.heading} onChange={(e) => set({ heading: e.target.value })} />
          </label>
          <label className="ad-field ad-field--full">
            <span className="ad-label">Text</span>
            <textarea rows="5" value={s.body} onChange={(e) => set({ body: e.target.value })} />
          </label>
          {s.layout !== 'text' && (
            <div className="ad-field ad-field--full">
              <span className="ad-label">Picture</span>
              <button type="button" className="ad-thumb ad-thumb--wide" onClick={() => setPicking(true)}>
                {s.image ? <img src={s.image} alt="" /> : <span><Icon name="upload" size={22} />Choose or upload a picture</span>}
                {s.image && <em>Change picture</em>}
              </button>
              {s.image && <button type="button" className="ad-link" onClick={() => set({ image: '' })}>Remove picture</button>}
              {picking && <MediaPicker accept="image" onClose={() => setPicking(false)} onPick={(m) => { setPicking(false); set({ image: m.url }) }} />}
            </div>
          )}
          <label className="ad-field">
            <span className="ad-label">Button text (optional)</span>
            <input type="text" value={s.buttonText} placeholder="e.g. Join us" onChange={(e) => set({ buttonText: e.target.value })} />
          </label>
          <label className="ad-field">
            <span className="ad-label">Button link</span>
            <input type="text" value={s.buttonLink} placeholder="/contact or https://…" onChange={(e) => set({ buttonLink: e.target.value })} />
          </label>
        </div>
        {error && <p className="ad-modal-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="ad-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="ad-btn ad-btn--primary" disabled={busy}>{busy ? 'Publishing…' : isNew ? 'Add section' : 'Save section'}</button>
        </footer>
      </form>
    </div>,
    document.querySelector('.ad-root') || document.body,
  )
}
