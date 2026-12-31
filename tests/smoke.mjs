import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pages, path } from '../src/lib/pages.ts'
import { siteOrigin } from '../src/lib/site.ts'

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

const { SITE_URL } = process.env
const root = new URL(SITE_URL || workerOrigin(process.argv[2]))
assert.equal(root.protocol, 'https:')
for (const i of pages.keys()) {
  const url = new URL(path(i), root)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200)
  const text = await response.text()
  assert.ok(text.includes(`<title>${pages[i].title.replaceAll('&', '&amp;')}`))
  const canonical = new URL(path(i), SITE_URL || siteOrigin)
  assert.ok(text.includes(`rel="canonical" href="${canonical.href}"`))
  assert.equal(text.includes('content="noindex"'), !SITE_URL, `Unexpected indexing policy for ${path(i)}`)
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
console.log('Live pages, indexing policy, public channel and video verified.')
