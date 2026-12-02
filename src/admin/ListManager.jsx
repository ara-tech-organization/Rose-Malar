import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useCms } from '../cms/CmsContext'
import { resolveList, toStored } from '../cms/lists'
import MediaPicker from '../cms/MediaPicker'
import { Icon } from './Icon'
import Select from './Select'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'
import { LISTS } from './listConfig'

function measure(url) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({})
    img.src = url
  })
}

/** Add / edit pop-up. */
function FormModal({ config, groups, initial, isNew, onSave, onClose }) {
  const [item, setItem] = useState(initial)
  const [picking, setPicking] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch) => setItem((x) => ({ ...x, ...patch }))
  const requiredField = config.fields.find((f) => f.name === config.required)

  async function submit(e) {
    e.preventDefault()
    if (!String(item[config.required] || '').trim()) return setError(`Please fill in “${requiredField.label.replace(/\s*\(.*\)/, '')}”.`)
    setBusy(true)
    try {
      await onSave(item)
    } catch (x) {
      setError(x.message)
      setBusy(false)
    }
  }

  return createPortal(
    <div className="ad-modal-bg" data-cms-ui onMouseDown={onClose}>
      <form className="ad-modal" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h2>{isNew ? 'Add' : 'Edit'} {config.singular}</h2>
            <p>{config.title}</p>
          </div>
          <button type="button" className="ad-iconbtn" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
        </header>
        <div className="ad-modal-body">
          {config.fields.map((f) => {
            if (f.type === 'image') {
              return (
                <div key={f.name} className="ad-field ad-field--full">
                  <span className="ad-label">{f.label}</span>
                  <button type="button" className="ad-thumb ad-thumb--wide" onClick={() => setPicking(f)}>
                    {item[f.name] ? <img src={item[f.name]} alt="" /> : <span><Icon name="upload" size={22} />Choose or upload a photo</span>}
                    {item[f.name] && <em>Change photo</em>}
                  </button>
                  {picking === f && (
                    <MediaPicker
                      accept="image"
                      onClose={() => setPicking(null)}
                      onPick={async (m) => {
                        setPicking(null)
                        set({ [f.name]: m.url, ...(f.dims ? await measure(m.url) : {}) })
                      }}
                    />
                  )}
                </div>
              )
            }
            if (f.type === 'checkbox') {
              return (
                <label key={f.name} className="ad-switch ad-field--full">
                  <input type="checkbox" checked={!!item[f.name]} onChange={(e) => set({ [f.name]: e.target.checked })} />
                  <i /> {f.label}
                </label>
              )
            }
            return (
              <label key={f.name} className={`ad-field ${f.type === 'textarea' || f.name === config.required ? 'ad-field--full' : ''}`}>
                <span className="ad-label">{f.label}{f.name === config.required && <b className="ad-req"> *</b>}</span>
                {f.type === 'textarea' ? (
                  <textarea rows="4" value={item[f.name] || ''} onChange={(e) => set({ [f.name]: e.target.value })} />
                ) : f.type === 'select' ? (
                  <Select value={item[f.name] || f.options[0]} onChange={(v) => set({ [f.name]: v })} options={f.options} aria-label={f.label} />
                ) : f.type === 'group' ? (
                  <Select value={item[f.name] || ''} onChange={(v) => set({ [f.name]: v })} options={[{ value: '', label: '— none —' }, ...groups.map((g) => ({ value: g.id, label: g.label }))]} aria-label={f.label} />
                ) : (
                  <input type="text" autoFocus={f.name === config.required && f.type !== 'image'} value={item[f.name] || ''} onChange={(e) => set({ [f.name]: e.target.value })} />
                )}
              </label>
            )
          })}
        </div>
        {error && <p className="ad-modal-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="ad-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="ad-btn ad-btn--primary" disabled={busy}>{busy ? 'Saving…' : isNew ? `Add ${config.singular}` : 'Save changes'}</button>
        </footer>
      </form>
    </div>,
    document.querySelector('.ad-root') || document.body,
  )
}

export default function ListManager({ name }) {
  const config = LISTS[name]
  const toast = useToast()
  const ask = useConfirm()
  const { saved, saveLists } = useCms()
  const storedNow = saved.lists?.[name]
  const items = Array.isArray(storedNow) ? resolveList(storedNow, config.defaults, config.imageFields) : config.defaults
  const groupsStored = saved.lists?.groups
  const groups = Array.isArray(groupsStored) ? groupsStored : LISTS.groups.defaults
  const [modal, setModal] = useState(null) // { index, item }

  async function commit(next, message) {
    try {
      await saveLists({ ...saved.lists, [name]: toStored(next, config.defaults, config.imageFields) })
      toast(message)
    } catch (e) {
      toast(e.message, 'err')
      throw e
    }
  }
  const onSave = async (item) => {
    const next = modal.index < 0 ? [...items, item] : items.map((x, i) => (i === modal.index ? item : x))
    await commit(next, modal.index < 0 ? `${cap(config.singular)} added` : `${cap(config.singular)} updated`)
    setModal(null)
  }
  const remove = async (i) => {
    if (!(await ask({ title: `Delete this ${config.singular}?`, message: `“${config.summary(items[i]) || `This ${config.singular}`}” will be removed from the website.`, confirmText: 'Delete', tone: 'danger' }))) return
    commit(items.filter((_, j) => j !== i), `${cap(config.singular)} deleted`).catch(() => {})
  }
  const move = (i, d) => {
    const next = [...items]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    commit(next, 'Order updated').catch(() => {})
  }
  const reset = async () => {
    if (!(await ask({ title: 'Go back to the original list?', message: 'Your changes to this list will be lost.', confirmText: 'Restore original' }))) return
    const lists = { ...saved.lists }
    delete lists[name]
    saveLists(lists).then(() => toast('Restored the original list')).catch((e) => toast(e.message, 'err'))
  }

  const rows = items.map((item, index) => ({ item, index }))
  const groupLabel = (id) => groups.find((g) => g.id === id)?.label || '—'

  return (
    <section className="ad-card ad-card--big">
      <div className="ad-card-head ad-card-head--row">
        <h2 className="ad-h2up">{config.title} <span className="ad-pill">{items.length}</span>{config.everyPage && <span className="ad-pill ad-pill--shared" title="Changes here appear on every page">On every page</span>}</h2>
        <div className="ad-actions">
          {Array.isArray(storedNow) && <button type="button" className="ad-btn ad-btn--ghost" onClick={reset} title="Go back to the built-in list"><Icon name="undo" size={15} /> Original</button>}
          <button type="button" className="ad-pillbtn ad-pillbtn--primary" onClick={() => setModal({ index: -1, item: config.newItem() })}><Icon name="plus" size={15} /> Add {config.singular}</button>
        </div>
      </div>

      {!!rows.length && (
        <div className="ad-tablewrap">
          <table className="ad-table ad-table--click ad-table--list">
            <thead>
              <tr>
                <th className="ad-col-no">#</th>
                <th>{cap(config.singular)}</th>
                {config.columns.map(([, label]) => <th key={label}>{label}</th>)}
                <th className="ad-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, index }) => (
                <tr key={item.id || index} onClick={() => setModal({ index, item })}>
                  <td className="ad-col-no"><span className="ad-ce-no">{index + 1}</span></td>
                  <td>
                    <span className="ad-person">
                      {config.image && (item[config.image] ? <img className="ad-rowimg" src={item[config.image]} alt="" /> : <i className="ad-person-ico"><Icon name="image" size={16} /></i>)}
                      <span>
                        <strong>{config.summary(item) || <em className="ad-blank">Untitled</em>}</strong>
                        {config.badge && item[config.badge[0]] && <small className="ad-badge-inline">{config.badge[1]}</small>}
                      </span>
                    </span>
                  </td>
                  {config.columns.map(([key]) => (
                    <td key={key}>{key === 'group' ? groupLabel(item[key]) : item[key] || '—'}</td>
                  ))}
                  <td className="ad-right" onClick={(e) => e.stopPropagation()}>
                    <span className="ad-rowactions">
                      <button type="button" className="ad-iconbtn" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move up" title="Move up"><Icon name="up" size={16} /></button>
                      <button type="button" className="ad-iconbtn" disabled={index === items.length - 1} onClick={() => move(index, 1)} aria-label="Move down" title="Move down"><Icon name="down" size={16} /></button>
                      <button type="button" className="ad-iconbtn ad-iconbtn--edit" onClick={() => setModal({ index, item })} aria-label="Edit" title="Edit"><Icon name="edit" size={16} /></button>
                      <button type="button" className="ad-iconbtn ad-iconbtn--danger" onClick={() => remove(index)} aria-label="Delete" title="Delete"><Icon name="trash" size={16} /></button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <FormModal
          key={modal.index}
          config={config}
          groups={groups}
          initial={modal.item}
          isNew={modal.index < 0}
          onSave={onSave}
          onClose={() => setModal(null)}
        />
      )}
    </section>
  )
}

const cap = (s) => s[0].toUpperCase() + s.slice(1)
