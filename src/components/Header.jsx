import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useCmsList } from '../cms/CmsContext'
import { DEFAULT_MENU } from '../data/menu'
import logo from '../assets/Logo.png'
import './Header.css'

const isExternal = (to) => /^(https?:|mailto:|tel:)/.test(to || '')

function MenuLink({ item, className, activeClass, onClick }) {
  if (isExternal(item.to)) {
    const web = /^https?:/.test(item.to)
    return <a className={className} href={item.to} onClick={onClick} {...(web ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{item.label}</a>
  }
  return (
    <NavLink
      to={item.to || '/'}
      end={item.to === '/'}
      className={({ isActive }) => `${className} ${isActive ? activeClass : ''}`}
      onClick={onClick}
    >
      {item.label}
    </NavLink>
  )
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" role="presentation" aria-hidden="true">
      <path
        d="M5 4h3.5l1.7 4.2-2.1 1.3a11 11 0 0 0 5.4 5.4l1.3-2.1L19 14.5V18a2 2 0 0 1-2 2A13 13 0 0 1 3 6a2 2 0 0 1 2-2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [openSub, setOpenSub] = useState(null)
  const menu = useCmsList('menu', DEFAULT_MENU)
  const closeAll = () => {
    setMenuOpen(false)
    setOpenSub(null)
  }

  return (
    <header className="site-header">
      <div className="site-header-top">
        <div className="container site-header-top-inner">
          <p>A Multi-State Co-operative Society · Regd. under the Ministry of Cooperation, Govt. of India</p>
        </div>
      </div>

      <div className="site-header-main">
        <Link to="/" className="brand">
          <img src={logo} alt="Rose Malar Developmental Cooperative Society Limited" className="brand-mark" />
          <span className="brand-name">Rose Malar Developmental Cooperative Society Limited</span>
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={`site-nav ${menuOpen ? 'site-nav-open' : ''}`}>
          {menu.map((item) => {
            const kids = item.children || []
            if (!kids.length) {
              return (
                <span key={item.id} className="site-nav-item" data-cms-skip>
                  <MenuLink item={item} className="site-nav-link" activeClass="site-nav-link--active" onClick={closeAll} />
                </span>
              )
            }
            const open = openSub === item.id
            return (
              <div key={item.id} className={`site-nav-item has-sub ${open ? 'is-open' : ''}`} data-cms-skip>
                <div className="site-nav-parent">
                  {item.to ? (
                    <MenuLink item={item} className="site-nav-link" activeClass="site-nav-link--active" onClick={closeAll} />
                  ) : (
                    <button type="button" className="site-nav-link site-nav-link--button" onClick={() => setOpenSub(open ? null : item.id)}>{item.label}</button>
                  )}
                  <button type="button" className="site-nav-caret" aria-label={`Show ${item.label} sub menu`} aria-expanded={open} onClick={() => setOpenSub(open ? null : item.id)}>
                    <svg viewBox="0 0 12 8" width="11" height="8" aria-hidden="true"><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </div>
                <ul className="site-subnav">
                  {kids.map((kid) => (
                    <li key={kid.id}><MenuLink item={kid} className="site-subnav-link" activeClass="site-subnav-link--active" onClick={closeAll} /></li>
                  ))}
                </ul>
              </div>
            )
          })}

          <div className="site-nav-actions">
            <a href="tel:+914146240683" className="btn btn-outline--dark btn-sm btn-call" aria-label="Call us">
              <PhoneIcon />
            </a>
            <Link to="/contact" className="btn btn-primary btn-sm" onClick={() => setMenuOpen(false)}>
              Become a Member
            </Link>
          </div>
        </nav>

        <div className="site-header-actions">
          <a href="tel:+914146240683" className="btn btn-outline--dark btn-sm btn-call" aria-label="Call us">
            <PhoneIcon />
          </a>
          <Link to="/contact" className="btn btn-primary btn-sm">
            Become a Member
          </Link>
        </div>
      </div>
    </header>
  )
}
