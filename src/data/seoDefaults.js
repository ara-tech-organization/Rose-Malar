// Built-in search-engine settings for each page. The admin SEO screen can override any field;
// an empty field falls back to what is written here.
export const SITE_NAME = 'Rose Malar Developmental Cooperative Society Limited'

export const SEO_PAGES = [
  { path: '/', label: 'Home', title: 'Rose Malar Developmental Cooperative Society Limited', description: 'Rose Malar Developmental Cooperative Society Limited (RMDCS) is a registered Multi-State Co-operative Society offering savings, recurring and fixed deposits, and loans to its members.', keywords: 'Rose Malar, RMDCS, cooperative society, multi-state co-operative, savings, fixed deposit, loans' },
  { path: '/about', label: 'About', title: 'About Rose Malar Cooperative Society | RMDCS', description: 'Learn about Rose Malar Developmental Cooperative Society Limited: who we are, our purpose, and how we serve our members.', keywords: 'about Rose Malar, RMDCS, cooperative society, mission' },
  { path: '/products', label: 'Products', title: 'Savings, Deposits and Loans | Rose Malar RMDCS', description: 'Explore the savings, recurring deposit, fixed deposit and loan products that Rose Malar offers to its members.', keywords: 'savings account, recurring deposit, fixed deposit, member loans, Rose Malar' },
  { path: '/impact', label: 'Impact', title: 'Our Impact | Rose Malar Cooperative Society', description: 'See the difference Rose Malar Developmental Cooperative Society is making for its members and their communities.', keywords: 'impact, community, members, cooperative, Rose Malar' },
  { path: '/leadership', label: 'Governance', title: 'Governance and Leadership | Rose Malar RMDCS', description: 'Meet the board and advisors who guide Rose Malar Developmental Cooperative Society Limited.', keywords: 'governance, board of directors, leadership, advisors, Rose Malar' },
  { path: '/photo-gallery', label: 'Photo Gallery', title: 'Photo Gallery | Rose Malar Cooperative Society', description: 'Photos from the events, meetings and activities of Rose Malar Developmental Cooperative Society.', keywords: 'photo gallery, events, Rose Malar, cooperative' },
  { path: '/media-room', label: 'Media Room', title: 'Media Room and Press | Rose Malar RMDCS', description: 'News, press coverage and announcements about Rose Malar Developmental Cooperative Society Limited.', keywords: 'media room, press, news, Rose Malar' },
  { path: '/contact', label: 'Contact', title: 'Contact and Membership | Rose Malar RMDCS', description: 'Contact Rose Malar Developmental Cooperative Society, check how to become a member and send us your enquiry.', keywords: 'contact, membership, enquiry, join cooperative, Rose Malar' },
  { path: '/thankyou', label: 'Thank You', title: 'Thank You | Rose Malar RMDCS', description: 'Thank you for your enquiry. The Rose Malar team will get back to you soon.', keywords: '', noindex: true },
]

export const CODE_FIELDS = ['headCode', 'bodyStartCode', 'bodyEndCode']
export const SEO_DEFAULT_SITE = { siteName: SITE_NAME, image: '', twitter: '', blockAll: false, gaId: '', headCode: '', bodyStartCode: '', bodyEndCode: '' }

const clean = (v) => (typeof v === 'string' ? v.trim() : '')

/** What a page really uses: the admin's value when filled in, otherwise the built-in one. */
export function resolveSeo(path, seo = {}) {
  const base = SEO_PAGES.find((p) => p.path === path) || { path, label: path, title: SITE_NAME, description: '', keywords: '' }
  const mine = seo.pages?.[path] || {}
  const site = { ...SEO_DEFAULT_SITE, ...(seo.site || {}) }
  return {
    path,
    label: base.label,
    title: clean(mine.title) || base.title,
    description: clean(mine.description) || base.description,
    keywords: clean(mine.keywords) || base.keywords,
    image: clean(mine.image) || site.image,
    noindex: mine.noindex === undefined ? !!base.noindex : !!mine.noindex,
    headCode: clean(mine.headCode),
    bodyStartCode: clean(mine.bodyStartCode),
    bodyEndCode: clean(mine.bodyEndCode),
    edited: !!seo.pages?.[path] && Object.keys(seo.pages[path]).length > 0,
    site,
  }
}

/** 0-100 rating and a checklist of what to improve. */
export function scoreSeo(item, all = []) {
  const same = (k) => all.filter((o) => o.path !== item.path && o[k] && o[k].toLowerCase() === item[k].toLowerCase()).length > 0
  const tl = item.title.length
  const dl = item.description.length
  const kw = item.keywords.split(',').map((s) => s.trim()).filter(Boolean)
  const text = `${item.title} ${item.description}`.toLowerCase()
  const checks = [
    { id: 'title', pts: 20, got: !tl ? 0 : tl >= 30 && tl <= 60 ? 20 : 10, tip: !tl ? 'Add a page title.' : tl < 30 ? `Title is short (${tl}). Aim for 30–60 letters.` : tl > 60 ? `Title is long (${tl}). Google cuts it after about 60 letters.` : 'Title length is good.' },
    { id: 'desc', pts: 20, got: !dl ? 0 : dl >= 70 && dl <= 160 ? 20 : 10, tip: !dl ? 'Add a description.' : dl < 70 ? `Description is short (${dl}). Aim for 70–160 letters.` : dl > 160 ? `Description is long (${dl}). Google cuts it after about 160 letters.` : 'Description length is good.' },
    { id: 'kw', pts: 10, got: kw.length >= 3 ? 10 : kw.length ? 5 : 0, tip: kw.length >= 3 ? 'Keywords added.' : 'Add at least 3 keywords, separated by commas.' },
    { id: 'kwin', pts: 5, got: kw.some((k) => text.includes(k.toLowerCase())) ? 5 : 0, tip: kw.some((k) => text.includes(k.toLowerCase())) ? 'A keyword appears in the title or description.' : 'Use a keyword in the title or description.' },
    { id: 'img', pts: 15, got: item.image ? 15 : 0, tip: item.image ? 'Share picture is set.' : 'Add a share picture (shown on WhatsApp and Facebook).' },
    { id: 'idx', pts: 10, got: item.noindex ? 0 : 10, tip: item.noindex ? 'Search engines are told to skip this page.' : 'Search engines can show this page.' },
    { id: 'ut', pts: 10, got: tl && !same('title') ? 10 : 0, tip: tl && !same('title') ? 'Title is unique.' : 'Another page has the same title. Make it different.' },
    { id: 'ud', pts: 10, got: dl && !same('description') ? 10 : 0, tip: dl && !same('description') ? 'Description is unique.' : 'Another page has the same description. Make it different.' },
  ]
  const score = checks.reduce((n, c) => n + c.got, 0)
  const full = (c) => c.got === c.pts
  return { score, checks: checks.map((c) => ({ ...c, ok: full(c) })), label: score >= 80 ? 'Good' : score >= 50 ? 'Needs work' : 'Poor', tone: score >= 80 ? 'good' : score >= 50 ? 'mid' : 'bad' }
}
