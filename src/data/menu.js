// Built-in header menu. The dashboard's "Header" tab can replace it (add items and sub menus).
export const DEFAULT_MENU = [
  { id: 'home', to: '/', label: 'Home' },
  { id: 'about', to: '/about', label: 'About' },
  { id: 'products', to: '/products', label: 'Products' },
  { id: 'impact', to: '/impact', label: 'Impact' },
  { id: 'leadership', to: '/leadership', label: 'Governance' },
  { id: 'gallery', to: '/photo-gallery', label: 'Photo Gallery' },
  { id: 'media', to: '/media-room', label: 'Media Room' },
  { id: 'contact', to: '/contact', label: 'Contact' },
]

// Pages a menu item can point to (the dashboard offers these as suggestions).
export const SITE_PAGES = [
  ['/', 'Home'], ['/about', 'About'], ['/products', 'Products'], ['/impact', 'Impact'], ['/leadership', 'Governance'],
  ['/photo-gallery', 'Photo Gallery'], ['/media-room', 'Media Room'], ['/contact', 'Contact'],
]
