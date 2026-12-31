import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pages, path } from '../src/lib/pages.ts'
import { privacyVersion, siteName, siteOrigin } from '../src/lib/site.ts'

function workerOrigin(file) {
  const deployment = readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .findLast((entry) => entry.type === 'deploy' && entry.worker_name === 'yt-monetization-checker')
  const target = deployment?.targets.find((url) =>
    /^https:\/\/yt-monetization-checker\.[a-z0-9-]+\.workers\.dev\/?$/.test(url),
  )
  assert.ok(target, 'Wrangler did not report a workers.dev URL for the expected Worker')
  return target
}

const { SITE_URL, PREVIEW_URL, EXPECTED_REVISION, SHORTS_VIDEO_ID } = process.env
assert.ok(!(SITE_URL && PREVIEW_URL), 'Choose one deployment to test')
const root = new URL(SITE_URL || PREVIEW_URL || workerOrigin(process.argv[2]))
assert.equal(root.protocol, 'https:')
assert.equal(root.href, root.origin + '/')
if (SHORTS_VIDEO_ID) assert.match(SHORTS_VIDEO_ID, /^[\w-]{11}$/)
for (const i of pages.keys()) {
  const url = new URL(path(i), root)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200)
  if (EXPECTED_REVISION && url.pathname === '/') {
    assert.equal(response.headers.get('x-build-revision'), EXPECTED_REVISION.slice(0, 12))
  }
  const text = await response.text()
  assert.ok(text.includes(`property="og:site_name" content="${siteName}"`))
  if (!i) assert.ok(text.includes('id="consent"'))
  assert.ok(text.includes(`<title>${pages[i].title.replaceAll('&', '&amp;')}`))
  const canonical = new URL(path(i), SITE_URL || siteOrigin)
  assert.ok(text.includes(`rel="canonical" href="${canonical.href}"`))
  assert.equal(text.includes('content="noindex"'), !SITE_URL, `Unexpected indexing policy for ${path(i)}`)
}
const lookups = [
  ['channel', 'https://youtube.com/@smallishbeans'],
  ['video', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 'jNQXAC9IVRw'],
]
const missing = await fetch(new URL('/api/check', root), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: '@test' }),
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
})
assert.equal(missing.status, 403)
assert.match(await missing.text(), /Privacy Policy/)
console.log('Unacknowledged lookup refused')
if (SHORTS_VIDEO_ID)
  lookups.push(['Shorts', 'https://www.youtube.com/shorts/' + SHORTS_VIDEO_ID, SHORTS_VIDEO_ID])
for (const [kind, query, id] of lookups) {
  const result = await fetch(new URL('/api/check', root), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, acceptedPolicy: privacyVersion }),
    redirect: 'error',
    signal: AbortSignal.timeout(22000),
  })
  assert.equal(result.status, 200, `${kind} lookup returned HTTP ${result.status}`)
  const data = await result.json()
  assert.ok(data.channel?.id && data.uploads.length > 0)
  assert.equal(data.target?.id, id)
  if (id) {
    const repeat = data.uploads.find((video) => video.id === id)
    if (repeat) assert.deepEqual(repeat, data.target)
  }
  console.log(`${kind} verified for ${data.channel.name}`)
}
console.log('Live pages, indexing policy and all requested lookups verified.')
