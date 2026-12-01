// API client. In dev, Vite proxies /api to the local server. For production set
// VITE_API_URL to the deployed API origin (e.g. https://rosemalar-api.onrender.com).
const ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const API = `${ORIGIN}/api`
export const WS_URL = ORIGIN
  ? `${ORIGIN.replace(/^http/, 'ws')}/api/ws`
  : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/ws`
export const TOKEN_KEY = 'rm_admin_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body) headers['Content-Type'] = 'application/json'
  const DOWN = 'Cannot reach the server. Start it with "npm run server" (or check that your API host is running), then try again.'
  let res
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) })
  } catch {
    throw new Error(DOWN)
  }
  if ([502, 503, 504].includes(res.status)) throw new Error(DOWN)
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && token && path !== '/auth/login') {
    setToken(null)
    window.dispatchEvent(new Event('rm-auth-expired'))
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

// Mongo-safe map keys: text contains dots, which we escape.
const enc = (k) => k.replace(/%/g, '%25').replace(/\./g, '%2E').replace(/^\$/, '%24')
const dec = (k) => k.replace(/%24/g, '$').replace(/%2E/g, '.').replace(/%25/g, '%')
const mapKeys = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [f(k), v]))

export const decodeContent = (c) => ({
  texts: mapKeys(c.texts, dec),
  links: mapKeys(c.links, dec),
  images: mapKeys(c.images, dec),
  lists: c.lists || {},
  updatedAt: c.updatedAt,
})
export const encodeContent = (c) => ({
  texts: mapKeys(c.texts, enc),
  links: mapKeys(c.links, enc),
  images: mapKeys(c.images, enc),
  lists: c.lists,
})
