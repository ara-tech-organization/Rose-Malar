import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from './api'

// eslint-disable-next-line react-refresh/only-export-components
export async function uploadFile(file) {
  const form = new FormData()
  form.append('file', file)
  return api('/admin/media', { method: 'POST', form })
}

/** Modal to choose from the media library, upload a new file, or paste a URL. */
export default function MediaPicker({ accept = 'image', title, onPick, onClose }) {
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')

  useEffect(() => {
    api('/admin/media').then(setItems).catch((e) => setError(e.message))
  }, [])

  const wanted = (m) => accept === 'any' || m.mime.startsWith(`${accept}/`)

  const [over, setOver] = useState(false)
  const list = items?.filter(wanted) || []
  const kind = accept === 'any' ? 'file' : accept
  const acceptAttr = accept === 'image' ? 'image/*' : accept === 'video' ? 'video/mp4,video/webm' : 'image/*,video/mp4,video/webm'

  async function upload(file) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onPick(await uploadFile(file))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return createPortal(
    <div className="cms-modal-bg" data-cms-ui onClick={onClose}>
      <div className="cms-modal mp" onClick={(e) => e.stopPropagation()}>
        <header className="mp-head">
          <div>
            <h3>{title || `Choose ${kind === 'file' ? 'a file' : `a${kind === 'image' ? 'n image' : ' video'}`}`}</h3>
            <p>Upload a new one, paste a link, or pick from your library.</p>
          </div>
          <button type="button" className="mp-x" aria-label="Close" onClick={onClose}>×</button>
        </header>

        <div className="mp-body">
          <label
            className={`mp-drop ${over ? 'is-over' : ''} ${busy ? 'is-busy' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]) }}
          >
            <span className="mp-drop-ico">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" /></svg>
            </span>
            <strong>{busy ? 'Uploading…' : 'Drop a file here, or click to upload'}</strong>
            <small>Max 50 MB · JPG, PNG, WebP, GIF, AVIF, MP4, WebM</small>
            <input type="file" hidden disabled={busy} accept={acceptAttr} onChange={(e) => upload(e.target.files[0])} />
          </label>

          <div className="mp-link">
            <input type="text" placeholder="Paste a link (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button type="button" className="cms-btn primary" disabled={!/^https?:\/\//.test(url)} onClick={() => onPick({ url })}>Use link</button>
          </div>

          {error && <p className="cms-err">{error}</p>}

          <div className="mp-lib-head"><h4>Your library</h4>{items && <small>{list.length} {list.length === 1 ? 'file' : 'files'}</small>}</div>
          <div className="cms-grid mp-grid">
            {items === null && !error && <span className="mp-note">Loading…</span>}
            {list.map((m) => (
              <button key={m.id} type="button" className="cms-thumb" onClick={() => onPick(m)} title={m.name}>
                {m.mime.startsWith('video/') ? <video src={m.url} muted preload="metadata" /> : <img src={m.url} alt="" />}
                <span>{m.name}</span>
              </button>
            ))}
          </div>
          {items && !list.length && <p className="mp-empty">No {kind === 'file' ? 'files' : `${kind}s`} uploaded yet. Upload one above and it will be saved here.</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
