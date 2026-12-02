import 'dotenv/config'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import express from 'express'
import { WebSocketServer } from 'ws'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import nodemailer from 'nodemailer'
import multer from 'multer'
import { MongoClient, ObjectId, Binary } from 'mongodb'

const {
  MONGODB_URI,
  MONGODB_DB = 'rosemalar',
  MONGODB_COLLECTION = 'rosemalar_cms',
  JWT_SECRET,
  ADMIN_USERNAME = 'admin',
  ADMIN_PASSWORD,
  RESET_KEY,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  MAIL_FROM,
  MAIL_API_URL,
  MAIL_API_KEY,
  PORT = 4000,
  CORS_ORIGINS = 'http://localhost:5173',
  STORAGE_URL = 'https://storage.discovertechnologies.co',
  STORAGE_API_KEY,
  STORAGE_FOLDER = 'rosemalar',
} = process.env

if (!MONGODB_URI || !JWT_SECRET) {
  console.error('MONGODB_URI and JWT_SECRET must be set (see .env.example)')
  process.exit(1)
}

// Four collections in the "rosemalar" database, named after MONGODB_COLLECTION:
//   rosemalar_cms_admin      sign-in name, password (hashed), recovery email
//   rosemalar_cms_content    the editable website content (texts, links, pictures, lists, sections)
//   rosemalar_cms_enquiries  membership form enquiries
//   rosemalar_cms_media      uploaded picture and video records
const client = new MongoClient(MONGODB_URI)
await client.connect()
const db = client.db(MONGODB_DB)
const adminCol = db.collection(`${MONGODB_COLLECTION}_admin`)
const siteCol = db.collection(`${MONGODB_COLLECTION}_content`)
const subCol = db.collection(`${MONGODB_COLLECTION}_enquiries`)
const mediaCol = db.collection(`${MONGODB_COLLECTION}_media`)

// Older versions kept everything in the single MONGODB_COLLECTION. Move it across (same ids, nothing lost).
{
  const legacy = db.collection(MONGODB_COLLECTION)
  let moved = 0
  for (const [kind, target] of [['admin', adminCol], ['site', siteCol], ['submission', subCol], ['media', mediaCol]]) {
    for await (const d of legacy.find({ kind })) {
      await target.replaceOne({ _id: d._id }, d, { upsert: true })
      await legacy.deleteOne({ _id: d._id })
      moved++
    }
  }
  if (moved) console.log(`Moved ${moved} record(s) from "${MONGODB_COLLECTION}" into the separate collections`)
}
await subCol.createIndex({ createdAt: -1 })
await mediaCol.createIndex({ createdAt: -1 })

// ---------- password hashing (scrypt) ----------
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`
const verify = (pw, stored) => {
  const [salt, h] = stored.split(':')
  const a = Buffer.from(h, 'hex')
  const b = crypto.scryptSync(pw, salt, 64)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

if (!(await adminCol.findOne({ kind: 'admin' }))) {
  if (!ADMIN_PASSWORD) {
    console.error('No admin exists yet: set ADMIN_PASSWORD in .env for the first start')
    process.exit(1)
  }
  await adminCol.insertOne({ kind: 'admin', username: ADMIN_USERNAME, passHash: hash(ADMIN_PASSWORD), createdAt: new Date() })
  console.log(`Created admin user "${ADMIN_USERNAME}"`)
}
if (!(await siteCol.findOne({ kind: 'site' }))) {
  await siteCol.insertOne({ kind: 'site', texts: {}, links: {}, images: {}, lists: {}, updatedAt: new Date() })
}

// ---------- helpers ----------
const app = express()
const server = http.createServer(app)

// Live updates: every connected page (website tabs and dashboards) gets pushed changes.
const wss = new WebSocketServer({ server, path: '/api/ws' })
const broadcast = (payload) => {
  const msg = JSON.stringify(payload)
  for (const c of wss.clients) if (c.readyState === 1) c.send(msg)
}
wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.on('pong', () => { ws.isAlive = true })
  ws.on('error', () => {})
})
setInterval(() => {
  for (const c of wss.clients) {
    if (!c.isAlive) { c.terminate(); continue }
    c.isAlive = false
    c.ping()
  }
}, 30000).unref()
app.disable('x-powered-by')
app.set('trust proxy', 1)
const origins = CORS_ORIGINS.split(',').map((s) => s.trim())
app.use(cors({ origin: (o, cb) => cb(null, !o || origins.includes(o)) }))
app.use(express.json({ limit: '1mb' }))
app.use((_, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  next()
})

const hits = new Map()
const limit = (name, max, windowMs) => (req, res, next) => {
  const k = `${name}:${req.ip}`
  const now = Date.now()
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs)
  if (arr.length >= max) return res.status(429).json({ error: 'Too many requests, try again later' })
  arr.push(now)
  hits.set(k, arr)
  next()
}

const auth = async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  try {
    const user = jwt.verify(token, JWT_SECRET)
    const admin = await adminCol.findOne({ _id: oid(user.id), kind: 'admin' }, { projection: { tokenVersion: 1 } })
    if (!admin || (admin.tokenVersion || 0) !== (user.v || 0)) throw new Error('signed out')
    req.user = user
    next()
  } catch {
    res.status(401).json({ error: 'Not signed in' })
  }
}
const signToken = (admin) => jwt.sign({ id: String(admin._id), username: admin.username, v: admin.tokenVersion || 0 }, JWT_SECRET, { expiresIn: '12h' })
// Email: set SMTP_* in .env to send real mail. Without it the message is printed in the server window.
const mailer = SMTP_HOST
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: String(SMTP_SECURE) === 'true' || Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    })
  : null
const maskEmail = (e) => (e ? e.replace(/^(.).*(@.*)$/, (_, a, d) => `${a}***${d}`) : null)
// Mail through the PHP mail API (php/send-mail.php on a PHP host). Used first when MAIL_API_URL is set.
async function viaMailApi(payload) {
  const r = await fetch(MAIL_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': MAIL_API_KEY || '' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  })
  let j = {}
  try { j = await r.json() } catch { /* not JSON */ }
  if (!r.ok || !j.success) throw new Error(j.message || `Mail API answered ${r.status}`)
  return { sent: true }
}
async function sendMail(to, subject, text, extra = {}) {
  if (MAIL_API_URL) return viaMailApi({ type: 'plain', to, subject, text })
  if (mailer) {
    await mailer.sendMail({ from: MAIL_FROM || SMTP_USER, to, subject, text, ...extra })
    return { sent: true }
  }
  console.log(`\n--- EMAIL (mail is not set up, so it is printed here) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---------------------------------------------\n`)
  return { sent: false }
}
const NOTIFY_DEFAULT = process.env.ENQUIRY_NOTIFY_TO || 'cooperativesociety@bwda.org.in'
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
// Every new enquiry is emailed to the society as well as saved for the dashboard.
async function notifyEnquiry(doc, to) {
  const rows = [['Name', doc.name], ['Mobile', doc.mobile], ['Email', doc.email], ['State', doc.state], ['District', doc.district], ['Preferred location', doc.location], ['Interested in', doc.interest], ['Message', doc.message]]
  const when = new Date(doc.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  const text = `New membership enquiry\n\n${rows.map(([k, v]) => `${k}: ${v || '-'}`).join('\n')}\n\nReceived: ${when}\nYou can also see it in the Rose Malar admin dashboard (Form entries).`
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#5c1952;margin:0 0 12px">New membership enquiry</h2><table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:8px 12px;border:1px solid #eadbe6;background:#fbf3f8;font-weight:bold;width:160px">${esc(k)}</td><td style="padding:8px 12px;border:1px solid #eadbe6;white-space:pre-wrap">${esc(v) || '-'}</td></tr>`).join('')}</table><p style="color:#79647a;font-size:13px">Received ${esc(when)}. Reply to this email to answer the person directly. It is also saved in the admin dashboard (Form entries).</p></div>`
  if (MAIL_API_URL) {
    return viaMailApi({ type: 'enquiry', to, name: doc.name, mobile: doc.mobile, email: doc.email, state: doc.state, district: doc.district, location: doc.location, interest: doc.interest, message: doc.message, source: 'Website Form' })
  }
  return sendMail(to, `New enquiry from ${doc.name} (${doc.interest || 'General'})`, text, { html, replyTo: doc.email })
}
const oid = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null)
const str = (v, max) => String(v ?? '').trim().slice(0, max)

// ---------- auth ----------
// Only wrong passwords count toward the limit (10 per 15 minutes per address); a correct sign-in clears it.
const loginFails = new Map()
app.post('/api/auth/login', async (req, res) => {
  const now = Date.now()
  const recent = (loginFails.get(req.ip) || []).filter((t) => now - t < 15 * 60 * 1000)
  if (recent.length >= 10) return res.status(429).json({ error: 'Too many wrong attempts. Try again in a few minutes.' })
  const admin = await adminCol.findOne({ kind: 'admin', username: str(req.body.username, 100) })
  if (!admin || !verify(String(req.body.password ?? ''), admin.passHash)) {
    loginFails.set(req.ip, [...recent, now])
    return res.status(401).json({ error: 'Invalid username or password' })
  }
  loginFails.delete(req.ip)
  res.json({ token: signToken(admin), username: admin.username })
})
// Forgot the password? The site owner proves who they are with RESET_KEY from the server's .env file.
const resetFails = new Map()
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest()
app.post('/api/auth/reset-password', async (req, res) => {
  if (!RESET_KEY || RESET_KEY.length < 12) return res.status(503).json({ error: 'Password reset is not set up. Add a RESET_KEY line (12+ characters) to the server .env file and restart the server.' })
  const now = Date.now()
  const recent = (resetFails.get(req.ip) || []).filter((t) => now - t < 15 * 60 * 1000)
  if (recent.length >= 5) return res.status(429).json({ error: 'Too many wrong attempts. Try again in a few minutes.' })
  if (!crypto.timingSafeEqual(sha(req.body.resetKey ?? ''), sha(RESET_KEY))) {
    resetFails.set(req.ip, [...recent, now])
    return res.status(400).json({ error: 'That reset key is not right' })
  }
  const next = String(req.body.next ?? '')
  if (next.length < 8) return res.status(400).json({ error: 'The new password must be at least 8 characters' })
  const admin = await adminCol.findOne({ kind: 'admin' })
  if (!admin) return res.status(404).json({ error: 'No admin account found' })
  resetFails.delete(req.ip)
  // new password, and every signed-in device is signed out
  await adminCol.updateOne({ _id: admin._id }, { $set: { passHash: hash(next) }, $inc: { tokenVersion: 1 } })
  res.json({ ok: true, username: admin.username })
})
// Forgot the password? Email a 6-digit code (valid 10 minutes, 5 tries) to the recovery email.
async function issueResetCode(admin, to) {
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const salt = crypto.randomBytes(8).toString('hex')
  await adminCol.updateOne({ _id: admin._id }, { $set: { reset: { salt, hash: sha(salt + otp).toString('hex'), expires: Date.now() + 10 * 60 * 1000, tries: 0 } } })
  return sendMail(to, 'Your Rose Malar admin reset code', `Your code is ${otp}\n\nIt works for 10 minutes. If you did not ask to reset the password, you can ignore this email.`)
}
const recoveryEmail = (admin) => String(admin?.email || process.env.ADMIN_EMAIL || '').trim().toLowerCase()
const MAIL_FAIL = 'The email could not be sent. Check the SMTP settings in the server .env file.'
const MAIL_OFF = 'Email is not set up on this server. Use the reset key from the server .env file.'

// signed out: the person types their email; a code is only ever sent to the saved recovery email
app.post('/api/auth/forgot', limit('forgot', 3, 15 * 60 * 1000), async (req, res) => {
  const admin = await adminCol.findOne({ kind: 'admin' })
  const email = str(req.body.email, 120).toLowerCase()
  if (!admin) return res.status(404).json({ error: 'No admin account found' })
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please type your email address' })
  const target = recoveryEmail(admin)
  if (!target) return res.status(400).json({ error: 'No recovery email is saved yet. Sign in and add one in Settings, or use the reset key from the server .env file.' })
  if (!mailer && process.env.NODE_ENV === 'production') return res.status(503).json({ error: MAIL_OFF })
  const reply = { ok: true, sentTo: maskEmail(email) }
  if (email !== target) return res.json(reply) // same answer either way, so nobody can probe which address is saved
  try {
    const r = await issueResetCode(admin, target)
    res.json({ ...reply, devNote: r.sent ? undefined : 'Email is not set up on this server, so the code was printed in the server window.' })
  } catch (e) {
    console.error(e)
    res.status(502).json({ error: MAIL_FAIL })
  }
})
// signed in (Settings): send the code to the saved recovery email
app.post('/api/auth/send-code', auth, async (req, res) => {
  const admin = await adminCol.findOne({ _id: oid(req.user.id), kind: 'admin' })
  const target = recoveryEmail(admin)
  if (!target) return res.status(400).json({ error: 'Save a recovery email first (in the box above), or use the reset key.' })
  if (!mailer && process.env.NODE_ENV === 'production') return res.status(503).json({ error: MAIL_OFF })
  try {
    const r = await issueResetCode(admin, target)
    res.json({ ok: true, sentTo: maskEmail(target), devNote: r.sent ? undefined : 'Email is not set up on this server, so the code was printed in the server window.' })
  } catch (e) {
    console.error(e)
    res.status(502).json({ error: MAIL_FAIL })
  }
})
app.post('/api/auth/reset-otp', async (req, res) => {
  const admin = await adminCol.findOne({ kind: 'admin' })
  const r = admin?.reset
  if (!r || Date.now() > r.expires) return res.status(400).json({ error: 'That code has expired. Ask for a new one.' })
  if (r.tries >= 5) return res.status(400).json({ error: 'Too many wrong codes. Ask for a new one.' })
  const code = String(req.body.otp ?? '').trim()
  if (!crypto.timingSafeEqual(sha(r.salt + code), Buffer.from(r.hash, 'hex'))) {
    await adminCol.updateOne({ _id: admin._id }, { $inc: { 'reset.tries': 1 } })
    return res.status(400).json({ error: 'That code is not right' })
  }
  const next = String(req.body.next ?? '')
  if (next.length < 8) return res.status(400).json({ error: 'The new password must be at least 8 characters' })
  await adminCol.updateOne({ _id: admin._id }, { $set: { passHash: hash(next) }, $unset: { reset: '' }, $inc: { tokenVersion: 1 } })
  res.json({ ok: true, username: admin.username })
})
app.post('/api/auth/username', auth, async (req, res) => {
  const username = str(req.body.username, 40)
  const admin = await adminCol.findOne({ _id: oid(req.user.id), kind: 'admin' })
  if (!admin || !verify(String(req.body.password ?? ''), admin.passHash)) return res.status(400).json({ error: 'Password is wrong' })
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) return res.status(400).json({ error: 'Use 3 to 40 letters, numbers, dots, dashes or underscores' })
  if (await adminCol.findOne({ kind: 'admin', username, _id: { $ne: admin._id } })) return res.status(400).json({ error: 'That username is taken' })
  await adminCol.updateOne({ _id: admin._id }, { $set: { username } })
  res.json({ token: signToken({ ...admin, username }), username })
})
app.post('/api/auth/signout-all', auth, async (req, res) => {
  await adminCol.updateOne({ _id: oid(req.user.id), kind: 'admin' }, { $inc: { tokenVersion: 1 } })
  const admin = await adminCol.findOne({ _id: oid(req.user.id) })
  res.json({ token: signToken(admin) }) // this device stays signed in; every other one is signed out
})
app.get('/api/auth/me', auth, async (req, res) => {
  const admin = await adminCol.findOne({ _id: oid(req.user.id) }, { projection: { email: 1 } })
  res.json({ username: req.user.username, email: maskEmail(admin?.email) })
})
app.post('/api/auth/email', auth, async (req, res) => {
  const email = str(req.body.email, 120).toLowerCase()
  const admin = await adminCol.findOne({ _id: oid(req.user.id), kind: 'admin' })
  if (!admin || !verify(String(req.body.password ?? ''), admin.passHash)) return res.status(400).json({ error: 'Password is wrong' })
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'That email address does not look right' })
  await adminCol.updateOne({ _id: admin._id }, email ? { $set: { email } } : { $unset: { email: '' } })
  res.json({ email: maskEmail(email) })
})
app.post('/api/auth/password', auth, async (req, res) => {
  const { current, next } = req.body
  const admin = await adminCol.findOne({ _id: oid(req.user.id) })
  if (!admin || !verify(String(current ?? ''), admin.passHash)) return res.status(400).json({ error: 'Current password is wrong' })
  if (String(next ?? '').length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' })
  await adminCol.updateOne({ _id: admin._id }, { $set: { passHash: hash(next) } })
  res.json({ ok: true })
})

// ---------- site content ----------
const siteShape = (d) => ({
  texts: d.texts || {},
  links: d.links || {},
  images: d.images || {},
  lists: d.lists || {},
  updatedAt: d.updatedAt,
})
app.get('/api/content', async (_, res) => {
  res.set('Cache-Control', 'no-cache')
  res.json(siteShape(await siteCol.findOne({ kind: 'site' })))
})
const isPlainMap = (o) => o && typeof o === 'object' && !Array.isArray(o)
app.put('/api/admin/content', auth, async (req, res) => {
  const set = { updatedAt: new Date() }
  for (const f of ['texts', 'links', 'images']) {
    if (req.body[f] === undefined) continue
    if (!isPlainMap(req.body[f])) return res.status(400).json({ error: `${f} must be an object` })
    const clean = {}
    for (const [k, v] of Object.entries(req.body[f])) {
      if (k.includes('.') || k.startsWith('$')) continue // Mongo-unsafe key; encoded client side
      clean[k] = str(v, 5000)
    }
    set[f] = clean
  }
  if (req.body.lists !== undefined) {
    if (!isPlainMap(req.body.lists)) return res.status(400).json({ error: 'lists must be an object' })
    set.lists = JSON.parse(JSON.stringify(req.body.lists))
  }
  await siteCol.updateOne({ kind: 'site' }, { $set: set })
  const fresh = siteShape(await siteCol.findOne({ kind: 'site' }))
  broadcast({ type: 'content', content: fresh })
  res.json(fresh)
})

// ---------- media ----------
// Pictures and videos go to the cloud storage service (STORAGE_API_KEY stays on the server only).
// Only the file's name, type, size and public link are kept in MongoDB. Older files that were
// saved inside MongoDB keep working. Without a STORAGE_API_KEY, new files are kept in MongoDB.
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'video/mp4', 'video/webm']
const MAX_MB = 50
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (_, f, cb) => cb(null, ALLOWED.includes(f.mimetype)),
})
const apiBase = (req) => `${req.protocol}://${req.get('host')}`
const storageHeaders = { 'X-API-Key': STORAGE_API_KEY, 'Content-Type': 'application/json' }
async function storeFile(file) {
  const r1 = await fetch(`${STORAGE_URL}/api/v1/upload-url`, {
    method: 'POST',
    headers: storageHeaders,
    body: JSON.stringify({ filename: file.originalname, content_type: file.mimetype, folder: STORAGE_FOLDER }),
  })
  if (!r1.ok) throw new Error(`Storage refused the upload (${r1.status})`)
  const { upload_url, public_url } = await r1.json()
  const r2 = await fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': file.mimetype }, body: file.buffer })
  if (!r2.ok) throw new Error(`Storage could not save the file (${r2.status})`)
  return public_url
}
const mediaUrl = (req, m) => m.url || `${apiBase(req)}/api/media/${m._id}`
app.post('/api/admin/media', auth, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `File is over ${MAX_MB} MB` : err.message })
    if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, WebP, GIF, AVIF, MP4 or WebM file' })
    const doc = { kind: 'media', name: str(req.file.originalname, 200), mime: req.file.mimetype, size: req.file.size, createdAt: new Date() }
    try {
      if (STORAGE_API_KEY) doc.url = await storeFile(req.file)
      else doc.data = new Binary(req.file.buffer)
    } catch (e) {
      console.error('media upload failed:', e.message)
      return res.status(502).json({ error: 'Could not save the file to the cloud storage. Please try again.' })
    }
    const { insertedId } = await mediaCol.insertOne(doc)
    res.json({ id: String(insertedId), name: doc.name, mime: doc.mime, size: doc.size, url: mediaUrl(req, { ...doc, _id: insertedId }) })
  })
})
app.get('/api/admin/media', auth, async (req, res) => {
  const items = await mediaCol.find({ kind: 'media' }, { projection: { data: 0 } }).sort({ createdAt: -1 }).limit(500).toArray()
  res.json(items.map((m) => ({ id: String(m._id), name: m.name, mime: m.mime, size: m.size, createdAt: m.createdAt, url: mediaUrl(req, m) })))
})
app.delete('/api/admin/media/:id', auth, async (req, res) => {
  const id = oid(req.params.id)
  if (!id) return res.status(400).json({ error: 'Bad id' })
  const m = await mediaCol.findOne({ _id: id, kind: 'media' }, { projection: { url: 1 } })
  await mediaCol.deleteOne({ _id: id, kind: 'media' })
  if (m?.url && STORAGE_API_KEY) {
    fetch(`${STORAGE_URL}/api/v1/delete`, { method: 'DELETE', headers: storageHeaders, body: JSON.stringify({ public_url: m.url }) }).catch(() => {})
  }
  res.json({ ok: true })
})
app.get('/api/media/:id', async (req, res) => {
  const id = oid(req.params.id)
  const m = id && (await mediaCol.findOne({ _id: id, kind: 'media' }))
  if (!m) return res.status(404).end()
  if (m.url) return res.redirect(302, m.url)
  res.set({ 'Content-Type': m.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' })
  res.send(m.data.buffer)
})

// ---------- form submissions ----------
app.post('/api/submissions', limit('submit', 5, 10 * 60 * 1000), async (req, res) => {
  const b = req.body || {}
  if (b.website) return res.json({ ok: true }) // honeypot
  const site = await siteCol.findOne({ kind: 'site' }, { projection: { lists: 1 } })
  if (site?.lists?.settings?.form?.enabled === false) return res.status(403).json({ error: 'Online enquiries are paused right now.' })
  const doc = {
    kind: 'submission',
    form: 'membership',
    name: str(b.name, 120),
    mobile: str(b.mobile, 30),
    email: str(b.email, 160),
    state: str(b.state, 80),
    district: str(b.district, 80),
    location: str(b.location, 120),
    interest: str(b.interest, 60),
    message: str(b.message, 2000),
    status: 'new',
    createdAt: new Date(),
  }
  if (!doc.name || !doc.mobile || !/^\S+@\S+\.\S+$/.test(doc.email)) {
    return res.status(400).json({ error: 'Please fill in name, mobile and a valid email' })
  }
  if (doc.name.length < 2 || !/^\+?[\d\s-]{10,15}$/.test(doc.mobile)) {
    return res.status(400).json({ error: 'Please check the name and the mobile number' })
  }
  const { insertedId } = await subCol.insertOne(doc)
  broadcast({ type: 'submission' })
  res.json({ ok: true }) // the visitor never waits for the email
  const to = String(site?.lists?.settings?.form?.notifyTo || NOTIFY_DEFAULT).trim()
  notifyEnquiry(doc, to)
    .then((r) => subCol.updateOne({ _id: insertedId }, { $set: { emailedTo: to, emailed: r.sent, emailError: r.sent ? '' : 'Email is not set up on the server' } }))
    .catch((e) => {
      console.error('Could not email the enquiry:', e.message)
      return subCol.updateOne({ _id: insertedId }, { $set: { emailedTo: to, emailed: false, emailError: String(e.message).slice(0, 200) } })
    })
    .finally(() => broadcast({ type: 'submission' }))
})
const subOut = (s) => ({ ...s, id: String(s._id), _id: undefined, kind: undefined })
app.get('/api/admin/submissions', auth, async (_, res) => {
  const items = await subCol.find({ kind: 'submission' }).sort({ createdAt: -1 }).limit(1000).toArray()
  res.json(items.map(subOut))
})
app.patch('/api/admin/submissions/:id', auth, async (req, res) => {
  const id = oid(req.params.id)
  const status = str(req.body.status, 20)
  if (!id || !['new', 'contacted', 'closed'].includes(status)) return res.status(400).json({ error: 'Bad request' })
  await subCol.updateOne({ _id: id, kind: 'submission' }, { $set: { status } })
  broadcast({ type: 'submission' })
  res.json({ ok: true })
})
app.delete('/api/admin/submissions/:id', auth, async (req, res) => {
  const id = oid(req.params.id)
  if (!id) return res.status(400).json({ error: 'Bad id' })
  await subCol.deleteOne({ _id: id, kind: 'submission' })
  broadcast({ type: 'submission' })
  res.json({ ok: true })
})
app.get('/api/admin/stats', auth, async (_, res) => {
  const since = new Date(Date.now() - 13 * 864e5)
  since.setHours(0, 0, 0, 0)
  const [site, media, total, fresh, recent, recentAll] = await Promise.all([
    siteCol.findOne({ kind: 'site' }),
    mediaCol.countDocuments({ kind: 'media' }),
    subCol.countDocuments({ kind: 'submission' }),
    subCol.countDocuments({ kind: 'submission', status: 'new' }),
    subCol.find({ kind: 'submission' }).sort({ createdAt: -1 }).limit(6).toArray(),
    subCol.find({ kind: 'submission' }, { projection: { createdAt: 1, interest: 1, status: 1 } }).toArray(),
  ])
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since.getTime() + i * 864e5)
    return { date: d.toLocaleDateString('en-CA'), count: 0 }
  })
  const byInterest = {}
  const byStatus = { new: 0, contacted: 0, closed: 0 }
  for (const r of recentAll) {
    const slot = daily.find((x) => x.date === new Date(r.createdAt).toLocaleDateString('en-CA'))
    if (slot) slot.count++
    byInterest[r.interest || 'Other'] = (byInterest[r.interest || 'Other'] || 0) + 1
    byStatus[r.status] = (byStatus[r.status] || 0) + 1
  }
  res.json({
    texts: Object.keys(site.texts || {}).length,
    images: Object.keys(site.images || {}).length,
    links: Object.keys(site.links || {}).length,
    media,
    submissions: total,
    newSubmissions: fresh,
    updatedAt: site.updatedAt,
    recent: recent.map(subOut),
    daily,
    byInterest,
    byStatus,
  })
})

// ---------- optionally serve the built site ----------
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
if (fs.existsSync(dist)) {
  app.get('/Rose-Malar', (_, res) => res.sendFile(path.join(dist, 'index.html'))) // no last slash
  app.use('/Rose-Malar', express.static(dist, { redirect: false }))
  app.get('/Rose-Malar/{*splat}', (_, res) => res.sendFile(path.join(dist, 'index.html')))
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: 'Server error' })
})
server.listen(PORT, () => console.log(`Rose Malar CMS API on http://localhost:${PORT} (live updates on /api/ws)`))
