import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

const norm = (options) => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))

/** Custom dropdown (replaces the browser's native select). Keyboard accessible. */
export default function Select({ value, onChange, options, placeholder = 'Select…', 'aria-label': ariaLabel }) {
  const items = norm(options)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState(null)
  const trigger = useRef(null)
  const list = useRef(null)
  const selected = items.find((o) => o.value === value)

  function openList() {
    const r = trigger.current.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 16
    const up = below < 180 && r.top > below
    const max = Math.max(140, Math.min(300, up ? r.top - 16 : below))
    setPos({ left: r.left, width: r.width, max, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    setActive(Math.max(0, items.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  function close(refocus) {
    setOpen(false)
    if (refocus) trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => !trigger.current?.contains(e.target) && !list.current?.contains(e.target) && close(false)
    const move = (e) => !list.current?.contains(e.target) && close(false)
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

  function pick(o) {
    onChange(o.value)
    close(true)
  }
  function onKeyDown(e) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        openList()
      }
      return
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(items.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(items[active]) }
    else if (e.key === 'Tab') close(false)
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`ad-select-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onKeyDown}
      >
        <span className={selected ? '' : 'is-placeholder'}>{selected ? selected.label : placeholder}</span>
        <Icon name="down" size={16} />
      </button>
      {open && pos && createPortal(
        <ul
          ref={list}
          className="ad-select-list"
          role="listbox"
          data-cms-ui
          style={{ left: pos.left, width: pos.width, maxHeight: pos.max, ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }) }}
        >
          {items.map((o, i) => (
            <li key={String(o.value)} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                data-active={i === active}
                className={`ad-select-option ${o.value === value ? 'is-selected' : ''} ${i === active ? 'is-active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o)}
              >
                <span>{o.label}</span>
                {o.value === value && <Icon name="check" size={16} />}
              </button>
            </li>
          ))}
        </ul>,
        document.querySelector('.ad-root') || document.body,
      )}
    </>
  )
}
