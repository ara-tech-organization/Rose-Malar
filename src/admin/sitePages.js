// The website's pages as the dashboard knows them: [tab slug, label, path].
// Header and Footer are shared by every page, so they have their own entries.
export const PAGES = [
  ['__header', 'Header', '/'],
  ['', 'Home', '/'],
  ['about', 'About', '/about'],
  ['products', 'Products', '/products'],
  ['impact', 'Impact', '/impact'],
  ['leadership', 'Governance', '/leadership'],
  ['photo-gallery', 'Photo Gallery', '/photo-gallery'],
  ['media-room', 'Media Room', '/media-room'],
  ['contact', 'Contact', '/contact'],
  ['thankyou', 'Thank You', '/thankyou'],
  ['__footer', 'Footer', '/'],
]

// Only the real pages (no Header / Footer entries).
export const SITE_ONLY = PAGES.filter((p) => !p[0].startsWith('__'))

export const siteUrl = (slug) => `${import.meta.env.BASE_URL}${slug.startsWith('__') ? '' : slug}`
