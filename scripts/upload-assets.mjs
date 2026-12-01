// Uploads the website's own pictures and videos (src/assets) to the cloud storage service and
// writes src/data/cloudAssets.json: { "assets/people/x.jpg": "https://…" }.
// Run once with:  npm run upload-assets   (needs STORAGE_API_KEY in .env). Safe to run again:
// files that did not change are skipped.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import 'dotenv/config'

const { STORAGE_URL = 'https://storage.discovertechnologies.co', STORAGE_API_KEY, STORAGE_FOLDER = 'rosemalar' } = process.env
if (!STORAGE_API_KEY) { console.error('Set STORAGE_API_KEY in .env first'); process.exit(1) }

const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm' }
const root = path.resolve('src/assets')
const out = path.resolve('src/data/cloudAssets.json')
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {}
const files = []
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else if (TYPES[path.extname(e.name).toLowerCase()]) files.push(p)
  }
})(root)

const next = {}
for (const f of files) {
  const key = 'assets/' + path.relative(root, f).split(path.sep).join('/')
  const buf = fs.readFileSync(f)
  const sum = crypto.createHash('sha1').update(buf).digest('hex')
  if (old[key]?.sum === sum && old[key]?.url) { next[key] = old[key]; console.log('skip   ', key); continue }
  const type = TYPES[path.extname(f).toLowerCase()]
  const r1 = await fetch(`${STORAGE_URL}/api/v1/upload-url`, { method: 'POST', headers: { 'X-API-Key': STORAGE_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: path.basename(f), content_type: type, folder: STORAGE_FOLDER }) })
  if (!r1.ok) throw new Error(`${key}: upload-url ${r1.status}`)
  const { upload_url, public_url } = await r1.json()
  const r2 = await fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': type }, body: buf })
  if (!r2.ok) throw new Error(`${key}: upload ${r2.status}`)
  next[key] = { url: public_url, sum }
  console.log('uploaded', key, `${(buf.length / 1048576).toFixed(1)} MB`)
}
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify(next, null, 2) + '\n')
console.log(`Done: ${Object.keys(next).length} files are on the cloud. Saved ${path.relative('.', out)}`)
