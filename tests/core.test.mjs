import test from 'node:test'
import assert from 'node:assert/strict'
import { eligibility, watch, rpm } from '../src/lib/rules.ts'
import { lookup, check } from '../worker/check.ts'
import { parse } from '../src/lib/youtube.ts'
import { privacyVersion } from '../src/lib/site.ts'

const before = '2027-01-31',
  after = '2027-02-01'
for (const [when, subs, up, hours, shorts, early, ads] of [
  [before, 499, 3, 4000, 1e7, false, false],
  [before, 500, 2, 3000, 0, false, false],
  [before, 500, 3, 3000, 0, true, false],
  [after, 500, 3, 2999, 3e6, true, false],
  [after, 500, 3, 2999, 2999999, false, false],
  [before, 1000, 3, 3999, 9999999, true, false],
  [before, 1000, 0, 4000, 0, false, true],
  [before, 1000, 3, 0, 1e7, true, true],
  [after, 1000, 3, 4000, 1e7, true, false],
  [after, 1000, 3, 7999, 19999999, true, false],
  [after, 999, 10, 8000, 2e7, true, false],
  [after, 1000, 2, 8000, 0, false, true],
  [after, 1000, 3, 0, 2e7, true, true],
])
  test(`YPP ${when} · ${subs} subs, ${up} uploads, ${hours} hours, ${shorts} Shorts views`, () => {
    const got = eligibility(subs, up, hours, shorts, when)
    assert.equal(got.early, early)
    assert.equal(got.ads, ads)
  })
test('hours, whole views and dollar units', () => {
  assert.deepEqual(watch(3000, 4, 2400, 3000), { added: 200, remaining: 400, needed: 6000 })
  assert.equal(watch(0, 4, 3650 - 290, 4000).needed, 9600)
  assert.equal(watch(0, 7, 7999, 8000).needed, 9)
  assert.equal(watch(5e5, 4, 2990, 3000).needed, 0)
  assert.equal(rpm(250, 50000), 5)
  assert.equal(rpm(1.2, 8000), 0.15)
  assert.equal(rpm(0, 20), 0)
})
const id = 'jNQXAC9IVRw',
  cid = 'UCDcTMqejXColQz4bRgxokrw'
test('parse YouTube links without fetching the supplied URL', () => {
  for (const link of [
    id,
    'youtu.be/' + id + '?t=11',
    'https://www.youtube.com/shorts/' + id,
    'https://music.youtube.com/watch?v=' + id + '&list=123',
    'http://m.youtube.com/watch?v=' + id,
    'youtube.com/live/' + id,
  ])
    assert.deepEqual(parse(link), { id, kind: 'video' })
  for (const link of ['@creator', 'youtube.com/@creator/videos', ' https://www.youtube.com/%40creator/ '])
    assert.deepEqual(parse(link), { kind: 'handle', id: '@creator' })
  for (const link of [cid, 'youtube.com/channel/' + cid + '/shorts'])
    assert.deepEqual(parse(link), { kind: 'channel', id: cid })
  assert.equal(parse('youtube.com/user/name').kind, 'user')
  for (const text of [
    '',
    '@',
    'https://www.example.com/watch?v=' + id,
    'youtube.com.bad.test/@foo',
    'youtube.com/watch?v=abc',
    'https://u:p@youtube.com/@foo',
    'https://youtube.com/%xx',
    'https://youtube.com/playlist?list=aaa',
  ])
    assert.equal(parse(text), null)
})
test('video endpoints stay distinct and missing public values stay unknown', async () => {
  const calls = []
  const result = await lookup(parse(id), 'test-only', async (url, opts) => {
    assert.equal(url.origin, 'https://www.googleapis.com')
    assert.equal(opts.headers['X-Goog-Api-Key'], 'test-only')
    assert.equal(url.href.includes('test-only'), false)
    const resource = url.pathname.split('/').pop()
    calls.push(resource)
    const snippet = {
      channelId: cid,
      title: 'Channel',
      description: 'A test',
      publishedAt: '2026-12-23T00:00:00Z',
    }
    let items
    if (resource === 'videos') {
      assert.match(url.searchParams.get('part'), /paidProductPlacementDetails/)
      items = url.searchParams
        .get('id')
        .split(',')
        .reverse()
        .map((v) => ({
          id: v,
          snippet,
          contentDetails: { duration: 'PT19S', regionRestriction: { blocked: ['DE'] } },
          paidProductPlacementDetails: { hasPaidProductPlacement: v === 'v1' },
          statistics: { viewCount: '0' },
        }))
    } else if (resource === 'channels') {
      assert.equal(url.searchParams.get('id'), cid)
      items = [
        {
          snippet,
          id: cid,
          statistics: { hiddenSubscriberCount: true, subscriberCount: '1234' },
          contentDetails: { relatedPlaylists: { uploads: 'up' } },
        },
      ]
    } else {
      assert.equal(url.searchParams.get('maxResults'), '20')
      items = Array.from({ length: 20 }, (_, n) => ({ contentDetails: { videoId: 'v' + n } }))
    }
    return Response.json({ items })
  })
  assert.deepEqual(calls, ['videos', 'channels', 'playlistItems', 'videos'])
  assert.equal(result.target.id, id)
  assert.deepEqual(result.target.regions.blocked, ['DE'])
  assert.equal(result.channel.subs, undefined)
  assert.equal(result.uploads.length, 20)
  assert.equal(result.uploads[1].paid, true)
  assert.equal(result.uploads[0].likes, undefined)
  assert.equal(result.uploads[0].views, '0')
})
test('a selected video and its recent upload entry use the same statistics', async () => {
  for (const ids of [[id], ['other', id, 'last']]) {
    const videoRequests = []
    const report = await lookup({ kind: 'video', id }, 'test-only', async (url) => {
      if (url.pathname.endsWith('/channels'))
        return Response.json({
          items: [{ id: cid, snippet: {}, contentDetails: { relatedPlaylists: { uploads: 'up' } } }],
        })
      if (url.pathname.endsWith('/playlistItems'))
        return Response.json({ items: ids.map((videoId) => ({ contentDetails: { videoId } })) })
      const requested = url.searchParams.get('id').split(',')
      videoRequests.push(requested)
      return Response.json({
        items: requested.map((id) => ({
          id,
          snippet: { channelId: cid, title: id },
          statistics: { likeCount: String(videoRequests.length) },
        })),
      })
    })
    assert.deepEqual(videoRequests, ids.length === 1 ? [[id]] : [[id], ['other', 'last']])
    assert.deepEqual(
      report.uploads.map((video) => video.id),
      ids,
    )
    assert.deepEqual(
      report.uploads.find((video) => video.id === id),
      report.target,
    )
  }
})
test('no silent sample data or accidental key disclosure', async () => {
  const request = (query) =>
    new Request('https://test.example/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, acceptedPolicy: privacyVersion }),
    })
  assert.equal((await check(request('@channel'), {})).status, 503)
  assert.equal((await check(request('wrong'), {})).status, 400)
  const original = globalThis.fetch
  try {
    for (const [apiStatus, expected] of [
      [200, 404],
      [403, 503],
      [429, 503],
      [500, 502],
    ]) {
      globalThis.fetch = async () => Response.json({ items: [], err: 'test-only' }, { status: apiStatus })
      const result = await check(request(id), { YOUTUBE_API_KEY: 'test-only' })
      assert.equal(result.status, expected)
      assert.ok(!(await result.text()).includes('test-only'))
      assert.match(result.headers.get('X-Robots-Tag'), /noindex/)
    }
    globalThis.fetch = async () => Response.json({ pageInfo: { totalResults: 0 } })
    assert.equal((await check(request('@test'), { YOUTUBE_API_KEY: 'test-only' })).status, 404)
    for (const [name, status] of [
      ['TimeoutError', 504],
      ['TypeError', 502],
    ]) {
      globalThis.fetch = async () => {
        throw Object.assign(new Error('test-only'), { name })
      }
      const result = await check(request(id), { YOUTUBE_API_KEY: 'test-only' })
      assert.equal(result.status, status)
      const message = (await result.json()).error
      assert.equal(message.includes('respond in time'), status === 504)
      assert.ok(!message.includes('test-only'))
    }
  } finally {
    globalThis.fetch = original
  }
})
