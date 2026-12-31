import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { privacyVersion } from '../src/lib/site.ts'

// Run the real Worker fetch implementation. Only the remote Google service is simulated.
test('workerd can query YouTube and never forwards the API key through a redirect', async (t) => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  const bundle = await build({ entryPoints: [config.main], bundle: true, format: 'esm', write: false })
  const calls = []
  const channel = { id: 'UC' + 'a'.repeat(22), snippet: { title: 'Test channel' } }
  const video = { id: 'test_video1', snippet: { title: 'Test video', channelId: channel.id } }
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      bindings: { YOUTUBE_API_KEY: 'workerd-test-only' },
      ratelimits: Object.fromEntries(config.ratelimits.map(({ name, ...rule }) => [name, rule])),
      outboundService(req) {
        const url = new URL(req.url)
        calls.push([url.origin, url.pathname, req.headers.get('X-Goog-Api-Key')])
        if (url.searchParams.get('forHandle') === '@redirect')
          return Response.redirect('https://other.example/redirected')
        return Response.json({ items: [url.pathname.endsWith('/videos') ? video : channel] })
      },
    }),
  )
  t.after(() => runtime.dispose())
  const submit = (query, acceptedPolicy = privacyVersion) =>
    runtime.dispatchFetch('https://test.example/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, acceptedPolicy }),
    })
  const missing = await runtime.dispatchFetch('https://test.example/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '@test' }),
  })
  assert.equal(missing.status, 403)
  assert.match(await missing.text(), /Privacy Policy/)
  assert.equal(calls.length, 0)
  const byChannel = await submit('@test')
  assert.equal(byChannel.status, 200)
  assert.equal((await byChannel.json()).channel.id, channel.id)
  assert.equal((await submit('@test', 'outdated')).status, 403)
  assert.equal(calls.length, 1)
  const byVideo = await submit('https://youtube.com/shorts/' + video.id)
  assert.equal(byVideo.status, 200)
  assert.equal((await byVideo.json()).target.id, video.id)
  const redirected = await submit('@redirect')
  assert.equal(redirected.status, 502)
  assert.doesNotMatch(await redirected.text(), /workerd-test-only|timed? out|respond in time/i)
  assert.deepEqual(
    calls,
    ['channels', 'videos', 'channels', 'channels'].map((resource) => [
      'https://www.googleapis.com',
      '/youtube/v3/' + resource,
      'workerd-test-only',
    ]),
  )
})
