import { mediaKey } from './dom'

// Items in managed lists (gallery, board, ...) reference images either as an uploaded
// URL (/api/media/..) or as `asset:<file>` pointing at a bundled default image, so the
// stored data survives rebuilds that re-hash asset file names.
function assetMap(defaults, imageFields) {
  const assets = {}
  for (const d of defaults) {
    for (const f of imageFields) {
      const k = mediaKey(d[f])
      if (k) assets[k] = d[f]
    }
  }
  return assets
}

export function resolveList(stored, defaults, imageFields) {
  const assets = assetMap(defaults, imageFields)
  return stored.map((item) => {
    const out = { ...item }
    for (const f of imageFields) {
      if (typeof out[f] === 'string' && out[f].startsWith('asset:')) out[f] = assets[out[f].slice(6)] || ''
    }
    return out
  })
}

export function toStored(list, defaults, imageFields) {
  const assets = assetMap(defaults, imageFields)
  return list.map((item) => {
    const out = { ...item }
    for (const f of imageFields) {
      const k = mediaKey(out[f])
      if (k && assets[k] === out[f]) out[f] = `asset:${k}`
    }
    return out
  })
}
