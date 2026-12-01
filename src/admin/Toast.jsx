import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { Icon } from './Icon'

const Ctx = createContext(() => {})

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const toast = useCallback((text, type = 'ok') => {
    const id = Math.random()
    setItems((l) => [...l, { id, text, type }])
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), type === 'err' ? 6000 : 3200)
  }, [])
  const value = useMemo(() => toast, [toast])
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="ad-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`ad-toast ad-toast--${t.type}`}>
            <span className="ad-toast-icon"><Icon name={t.type === 'err' ? 'x' : 'check'} size={16} /></span>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(Ctx)
