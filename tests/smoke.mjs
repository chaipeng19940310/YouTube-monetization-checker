import assert from 'node:assert/strict'
import { pages, path } from '../src/lib/pages.ts'
const root = new URL(process.env.SITE_URL)
assert.equal(root.protocol, 'https:')
for (const i of pages.keys()) {
  const url = new URL(path(i), root)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200)
  const text = await response.text()
  assert.ok(text.includes(`<title>${pages[i].title.replaceAll('&', '&amp;')}`))
  assert.ok(text.includes(`rel="canonical" href="${url.href}"`))
  assert.ok(!text.includes('content="noindex"'))
}
for (const [query, video] of [
  ['https://youtube.com/@smallishbeans', false],
  ['https://www.youtube.com/watch?v=jNQXAC9IVRw', true],
]) {
  const result = await fetch(new URL('/api/check', root), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    redirect: 'error',
    signal: AbortSignal.timeout(22000),
  })
  assert.equal(result.status, 200)
  const data = await result.json()
  assert.ok(data.channel?.id && data.uploads.length > 0)
  if (video) assert.equal(data.target.id, 'jNQXAC9IVRw')
}
console.log('Production pages, public channel and video verified.')
