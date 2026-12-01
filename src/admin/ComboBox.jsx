import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

/** A text field with a styled suggestion list: pick an option or type your own value. */
export default function ComboBox({ value, onChange, options, placeholder, 'aria-label': ariaLabel }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState(null)
  const wrap = useRef(null)
  const input = useRef(null)
  const list = useRef(null)

  const q = (value || '').trim().toLowerCase()
  const shown = options.filter((o) => !q || o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q))

  function openList() {
    const r = wrap.current.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 16
    const up = below < 200 && r.top > below
    const max = Math.max(140, Math.min(320, up ? r.top - 16 : below))
    setPos({ left: r.left, width: r.width, max, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    setOpen(true)
  }
  function pick(o) {
    onChange(o.value)
    setOpen(false)
    input.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => !wrap.current?.contains(e.target) && !list.current?.contains(e.target) && setOpen(false)
    const move = (e) => !list.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', away)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, true)
    return () => {
      document.removeEventListener('mousedown', away)
      window.removeEventListener('resize', move)
      window.removeEventListener('scroll', move, true)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) openList()
      setActive((a) => Math.min(shown.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter' && open && active >= 0 && shown[active]) {
      e.preventDefault()
      pick(shown[active])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <>
      <div ref={wrap} className={`ad-combo ${open ? 'is-open' : ''}`}>
        <input
          ref={input}
          type="text"
          value={value}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={open}
          autoComplete="off"
          onFocus={openList}
          onChange={(e) => {
            onChange(e.target.value)
            setActive(-1)
            if (!open) openList()
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" tabIndex={-1} className="ad-combo-btn" aria-label="Show suggestions" onMouseDown={(e) => e.preventDefault()} onClick={() => (open ? setOpen(false) : (input.current?.focus(), openList()))}>
          <Icon name="down" size={16} />
        </button>
      </div>
      {open && pos && shown.length > 0 && createPortal(
        <ul
          ref={list}
          className="ad-select-list"
          role="listbox"
          data-cms-ui
          style={{ left: pos.left, width: pos.width, maxHeight: pos.max, ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }) }}
        >
          {shown.map((o, i) => (
            <li key={o.value} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                data-active={i === active}
                className={`ad-select-option ad-combo-opt ${o.value === value ? 'is-selected' : ''} ${i === active ? 'is-active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o)}
              >
                <span>{o.label}</span>
                <code>{o.value}</code>
              </button>
            </li>
          ))}
        </ul>,
        document.querySelector('.ad-root') || document.body,
      )}
    </>
  )
}
