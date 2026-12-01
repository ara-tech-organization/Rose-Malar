import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

const Ctx = createContext(async () => false)

/** Asks "are you sure?" in a pop-up inside the dashboard (instead of the browser's own dialog). */
export function ConfirmProvider({ children }) {
  const [req, setReq] = useState(null)
  const resolver = useRef(null)

  const ask = useCallback(
    (opts) => new Promise((resolve) => {
      resolver.current = resolve
      setReq(typeof opts === 'string' ? { message: opts } : opts)
    }),
    [],
  )
  const done = (answer) => {
    resolver.current?.(answer)
    resolver.current = null
    setReq(null)
  }

  useEffect(() => {
    if (!req) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') done(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [req])

  const danger = req?.tone === 'danger'
  return (
    <Ctx.Provider value={ask}>
      {children}
      {req && createPortal(
        <div className="ad-modal-bg ad-confirm-bg" data-cms-ui onMouseDown={() => done(false)}>
          <div className="ad-modal ad-confirm" role="alertdialog" aria-modal="true" aria-label={req.title || 'Please confirm'} onMouseDown={(e) => e.stopPropagation()}>
            <span className={`ad-confirm-icon ${danger ? 'is-danger' : ''}`}><Icon name={danger ? 'trash' : 'spark'} size={26} /></span>
            <h2>{req.title || 'Are you sure?'}</h2>
            {req.message && <p>{req.message}</p>}
            <footer>
              <button type="button" className="ad-btn" onClick={() => done(false)}>{req.cancelText || 'Cancel'}</button>
              <button type="button" autoFocus className={`ad-btn ${danger ? 'ad-btn--danger-solid' : 'ad-btn--primary'}`} onClick={() => done(true)}>{req.confirmText || 'Yes, continue'}</button>
            </footer>
          </div>
        </div>,
        document.querySelector('.ad-root') || document.body,
      )}
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => useContext(Ctx)
