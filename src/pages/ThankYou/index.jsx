import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Reveal from '../../components/Reveal'
import { useCmsSetting } from '../../cms/CmsContext'
import { DEFAULT_SUCCESS } from '../../data/formDefaults'
import './ThankYou.css'

const NONE = {}

// Where the membership form sends people after they submit it (address: /thankyou).
export default function ThankYou() {
  const { state } = useLocation()
  const cfg = useCmsSetting('settings', NONE).form || {}
  const first = (state?.name || '').trim().split(/\s+/)[0]

  useEffect(() => {
    const before = document.title
    document.title = 'Thank you | Rose Malar'
    return () => { document.title = before }
  }, [])

  return (
    <section className="section thanks">
      <div className="container thanks-inner">
        <Reveal>
          <span className="thanks-badge" aria-hidden="true">
            <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M14 27l8 8 16-17" /></svg>
          </span>
          <span className="section-eyebrow">Enquiry received</span>
          <h1>{first ? `Thank you, ${first}!` : 'Thank you!'}</h1>
          <p className="thanks-msg">{cfg.successMessage || DEFAULT_SUCCESS}</p>
        </Reveal>

        <Reveal>
          <ol className="thanks-steps">
            <li><b>1</b><strong>We have your details</strong><span>Your enquiry reached our team.</span></li>
            <li><b>2</b><strong>We will contact you</strong><span>A member of the team will call or write to you shortly.</span></li>
            <li><b>3</b><strong>Join the society</strong><span>We will guide you through membership step by step.</span></li>
          </ol>
          <div className="thanks-actions">
            <Link to="/" className="btn btn-primary">Back to home</Link>
            <Link to="/products" className="btn btn-outline btn-outline--dark">Explore our products</Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
