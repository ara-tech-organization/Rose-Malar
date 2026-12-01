import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useCms } from '../cms/CmsContext'
import { DEFAULT_MENU, SITE_PAGES } from '../data/menu'
import ComboBox from './ComboBox'
import { Icon } from './Icon'
import { useConfirm } from './Confirm'
import { useToast } from './Toast'

const uid = () => `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** Add / edit one menu item (top level or sub menu). */
function MenuModal({ initial, isNew, isChild, parentLabel, onSave, onClose }) {
  const [item, setItem] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const label = item.label.trim()
    const to = (item.to || '').trim()
    if (!label) return setError('Please type the menu name.')
    if (isChild && !to) return setError('Please choose where this sub menu item should open.')
    setBusy(true)
    try {
      await onSave({ ...item, label, to })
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
            <h2>{isNew ? 'Add' : 'Edit'} {isChild ? 'sub menu item' : 'menu item'}</h2>
            <p>{isChild ? `Under “${parentLabel}”` : 'Shown in the website header'}</p>
          </div>
          <button type="button" className="ad-iconbtn" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
        </header>
        <div className="ad-modal-body">
          <label className="ad-field ad-field--full">
            <span className="ad-label">Menu name <b className="ad-req">*</b></span>
            <input type="text" autoFocus value={item.label} placeholder="e.g. Careers" onChange={(e) => setItem({ ...item, label: e.target.value })} />
          </label>
          <div className="ad-field ad-field--full">
            <span className="ad-label">Opens {isChild ? '' : '(leave empty if it only opens a sub menu)'}</span>
            <ComboBox
              value={item.to || ''}
              onChange={(v) => setItem({ ...item, to: v })}
              options={SITE_PAGES.map(([value, label]) => ({ value, label }))}
              placeholder="Pick a page, or type /contact or https://…"
              aria-label="Opens"
            />
          </div>
        </div>
        {error && <p className="ad-modal-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="ad-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="ad-btn ad-btn--primary" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add' : 'Save changes'}</button>
        </footer>
      </form>
    </div>,
    document.querySelector('.ad-root') || document.body,
  )
}

export default function MenuManager() {
  const toast = useToast()
  const ask = useConfirm()
  const { saved, saveLists } = useCms()
  const stored = saved.lists?.menu
  const items = Array.isArray(stored) ? stored : DEFAULT_MENU
  const [modal, setModal] = useState(null) // { pi, ci, item, isNew, isChild }
  const [drag, setDrag] = useState(null) // { kind: 'top' | 'kid', p, i }
  const [over, setOver] = useState(null) // { kind, p, i }

  async function commit(next, message) {
    try {
      await saveLists({ ...saved.lists, menu: next })
      toast(message)
    } catch (e) {
      toast(e.message, 'err')
      throw e
    }
  }
  const moveTo = (arr, from, to) => {
    const next = [...arr]
    const [m] = next.splice(from, 1)
    next.splice(to, 0, m)
    return next
  }
  const same = (a, b) => a && b && a.kind === b.kind && a.p === b.p
  const dragProps = (kind, p, i) => ({
    draggable: true,
    onDragStart: (e) => {
      e.stopPropagation()
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', `${kind}-${p}-${i}`)
      setDrag({ kind, p, i })
    },
    onDragOver: (e) => {
      if (!same(drag, { kind, p })) return
      e.preventDefault()
      e.stopPropagation()
      if (over?.i !== i || over?.kind !== kind || over?.p !== p) setOver({ kind, p, i })
    },
    onDrop: (e) => {
      e.preventDefault()
      e.stopPropagation()
      const from = drag?.i
      setDrag(null)
      setOver(null)
      if (from === undefined || from === i || !same(drag, { kind, p })) return
      if (kind === 'top') commit(moveTo(items, from, i), 'Menu order updated').catch(() => {})
      else commit(items.map((x, xi) => (xi === p ? { ...x, children: moveTo(x.children, from, i) } : x)), 'Sub menu order updated').catch(() => {})
    },
    onDragEnd: () => { setDrag(null); setOver(null) },
  })

  async function onSave(item) {
    const { pi, ci, isChild, isNew } = modal
    let next
    if (!isChild) next = isNew ? [...items, item] : items.map((x, i) => (i === pi ? { ...x, ...item } : x))
    else {
      next = items.map((x, i) => {
        if (i !== pi) return x
        const kids = x.children || []
        return { ...x, children: isNew ? [...kids, item] : kids.map((k, j) => (j === ci ? item : k)) }
      })
    }
    await commit(next, isNew ? 'Menu item added. It is live now.' : 'Menu updated. It is live now.')
    setModal(null)
  }
  const removeTop = async (i) => {
    const it = items[i]
    const extra = it.children?.length ? ` and its ${it.children.length} sub menu item${it.children.length > 1 ? 's' : ''}` : ''
    if (await ask({ title: 'Delete this menu item?', message: `“${it.label}”${extra} will be removed from the menu.`, confirmText: 'Delete', tone: 'danger' })) {
      commit(items.filter((_, x) => x !== i), 'Menu item deleted').catch(() => {})
    }
  }
  const removeChild = async (pi, ci) => {
    if (await ask({ title: 'Delete this sub menu item?', message: `“${items[pi].children[ci].label}” will be removed from the sub menu.`, confirmText: 'Delete', tone: 'danger' })) {
      commit(items.map((x, i) => (i === pi ? { ...x, children: x.children.filter((_, j) => j !== ci) } : x)), 'Sub menu item deleted').catch(() => {})
    }
  }
  const reset = async () => {
    if (!(await ask({ title: 'Go back to the original menu?', message: 'Your menu changes will be lost.', confirmText: 'Restore original' }))) return
    const lists = { ...saved.lists }
    delete lists.menu
    saveLists(lists).then(() => toast('Restored the original menu')).catch((e) => toast(e.message, 'err'))
  }

  return (
    <section className="ad-card ad-card--big">
      <div className="ad-card-head ad-card-head--row">
        <h2 className="ad-h2up">Navigation menu <span className="ad-pill">{items.length}</span><span className="ad-pill ad-pill--shared" title="Changes here appear on every page">On every page</span></h2>
        <div className="ad-actions">
          {Array.isArray(stored) && <button type="button" className="ad-btn ad-btn--ghost" onClick={reset}><Icon name="undo" size={15} /> Original</button>}
          <button type="button" className="ad-pillbtn ad-pillbtn--primary" onClick={() => setModal({ isNew: true, isChild: false, item: { id: uid(), label: '', to: '' } })}><Icon name="plus" size={15} /> Add menu item</button>
        </div>
      </div>

      <ul className="ad-menu">
        {items.map((it, i) => (
          <li key={it.id} className={`ad-menu-item ${drag?.kind === 'top' && drag.i === i ? 'is-dragging' : ''} ${over?.kind === 'top' && over.i === i && drag?.i !== i ? (drag.i < i ? 'is-over-after' : 'is-over-before') : ''}`} {...dragProps('top', 0, i)}>
            <div className="ad-menu-row">
              <span className="ad-menu-grip" title="Drag to move"><Icon name="grip" size={18} /></span>
              <span className="ad-menu-no">{i + 1}</span>
              <span className="ad-menu-text"><strong>{it.label}</strong><em className="ad-menu-link">{it.to || 'Sub menu only'}</em>{!!it.children?.length && <span className="ad-menu-count">{it.children.length} sub</span>}</span>
              <span className="ad-rowactions">
                <button type="button" className="ad-btn ad-menu-sub" onClick={() => setModal({ pi: i, isNew: true, isChild: true, item: { id: uid(), label: '', to: '' } })}><Icon name="plus" size={14} /> Sub menu</button>
                <button type="button" className="ad-iconbtn ad-iconbtn--edit" onClick={() => setModal({ pi: i, isNew: false, isChild: false, item: it })} aria-label="Edit" title="Edit"><Icon name="edit" size={16} /></button>
                <button type="button" className="ad-iconbtn ad-iconbtn--danger" onClick={() => removeTop(i)} aria-label="Delete" title="Delete"><Icon name="trash" size={16} /></button>
              </span>
            </div>
            {!!it.children?.length && (
              <ul className="ad-menu-kids">
                {it.children.map((k, j) => (
                  <li key={k.id} className={`ad-menu-row ad-menu-row--kid ${drag?.kind === 'kid' && drag.p === i && drag.i === j ? 'is-dragging' : ''} ${over?.kind === 'kid' && over.p === i && over.i === j && drag?.i !== j ? (drag.i < j ? 'is-over-after' : 'is-over-before') : ''}`} {...dragProps('kid', i, j)}>
                    <span className="ad-menu-grip" title="Drag to move"><Icon name="grip" size={16} /></span>
                    <span className="ad-menu-no ad-menu-no--kid">↳</span>
                    <span className="ad-menu-text"><strong>{k.label}</strong><em className="ad-menu-link">{k.to}</em></span>
                    <span className="ad-rowactions">
                      <button type="button" className="ad-iconbtn ad-iconbtn--edit" onClick={() => setModal({ pi: i, ci: j, isNew: false, isChild: true, item: k })} aria-label="Edit" title="Edit"><Icon name="edit" size={16} /></button>
                      <button type="button" className="ad-iconbtn ad-iconbtn--danger" onClick={() => removeChild(i, j)} aria-label="Delete" title="Delete"><Icon name="trash" size={16} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      {modal && (
        <MenuModal
          key={`${modal.pi}-${modal.ci}-${modal.isNew}`}
          initial={modal.item}
          isNew={modal.isNew}
          isChild={modal.isChild}
          parentLabel={modal.isChild ? items[modal.pi]?.label : ''}
          onSave={onSave}
          onClose={() => setModal(null)}
        />
      )}
    </section>
  )
}
