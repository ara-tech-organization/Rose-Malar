// Where a custom section sits on a page: 'top' (under the header), 'bottom' (above the footer),
// or the anchor of the website section it comes after. Older items only have `place`.
export const placeOf = (s) => s.after ?? (s.place === 'top' ? 'top' : 'bottom')

// Re-orders the website's own sections. `list` holds the anchors in the order the client chose;
// the listed sections swap among the spots they already occupy, everything else stays put.
export function reorderByList(keys, list) {
  if (!Array.isArray(list) || !list.length) return keys
  const have = new Set(keys)
  const wanted = [...new Set(list)].filter((k) => have.has(k))
  const listed = new Set(wanted)
  let n = 0
  return keys.map((k) => (listed.has(k) ? wanted[n++] : k))
}
