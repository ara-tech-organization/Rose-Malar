const base = 'http://localhost:4000'
const l = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin@123' }) })
const { token } = await l.json()
const cur = await (await fetch(base + '/api/content')).json()
const lists = cur.lists || {}
const form = lists.settings?.form || {}
console.log('before:', form.notifyTo)
lists.settings = { ...(lists.settings || {}), form: { ...form, notifyTo: 'cooperativesociety@bwda.org.in' } }
const r = await fetch(base + '/api/admin/content', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ lists }) })
const out = await r.json()
console.log('status', r.status, '| after:', out.lists?.settings?.form?.notifyTo)
