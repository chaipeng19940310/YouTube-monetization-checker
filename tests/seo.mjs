import { readFileSync, existsSync } from 'node:fs'
import { load } from 'cheerio'
import { loadEnv } from 'vite'
import { siteName, siteOrigin } from '../src/lib/site.ts'
import assert from 'node:assert/strict'
import { pages, path } from '../src/lib/pages.ts'
const rows = [],
  issues = []
const check = (ok, msg) => {
  if (!ok) issues.push(msg)
}
const open = (p) => load(readFileSync('dist' + p + 'index.html', 'utf8'))
const { SITE_URL } = loadEnv('production', process.cwd(), 'SITE_URL')
const base = new URL(SITE_URL || siteOrigin)
const home = open('/')
assert.equal(siteName, 'Monetization Checker')
assert.equal(siteOrigin, 'https://ytmonetizationchecker.org')
for (const route of ['/', '/privacy/', '/terms/']) {
  const $ = open(route)
  assert.doesNotMatch($.html(), /YT Monetization Checker/)
  assert.equal($('header .brand').text().trim(), siteName)
  assert.equal($('footer .brand').text().trim(), siteName)
  assert.equal($('meta[property="og:site_name"]').attr('content'), siteName)
}
// Compare with the approved copy independently of the live metadata.
assert.deepEqual(
  [home('title').text(), home('meta[name=description]').attr('content'), home('h1').text()],
  [
    'YouTube Monetization Checker for Channels & Videos',
    'Check a YouTube channel, video or Short for public monetization signals. See paid promotion disclosures, recent uploads and what only the creator can confirm.',
    'YouTube Monetization Checker',
  ],
  'Homepage TDH changed',
)
const website = JSON.parse(home('script[type="application/ld+json"]').text()).find(
  (entry) => entry['@type'] === 'WebSite',
)
check(website?.name === siteName && website.url === base.href, 'site identity')
check(
  readFileSync('dist/robots.txt', 'utf8').includes('Sitemap: ' + new URL('/sitemap.xml', base)),
  'robots sitemap URL',
)
const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
const words = (s) => s.toLowerCase().match(/[a-z0-9]+(?:[’'-][a-z]+|[,.][0-9]+)*/g) ?? []
for (const [i, meta] of pages.entries()) {
  const route = path(i),
    $ = open(route)
  const copy = $('article').clone()
  copy.find('.sources').remove()
  copy.find('h2,h3,p,li,th,td').each((_, node) => $(node).append(' '))
  const w = words(copy.text()),
    k = words(meta.keyword)
  const count = w.filter((_, pos) => k.every((term, n) => term === w[pos + n])).length
  const density = ((count * k.length) / w.length) * 100
  rows.push({
    page: meta.label,
    words: w.length,
    uses: count,
    density: density.toFixed(2) + '%',
    title: meta.title.length,
    description: meta.description.length,
  })
  check(w.length >= 1700 && w.length < 1900, route + ' word count')
  check(density >= 1 && density <= 3, route + ' density')
  check(
    $('h1').length === 1 &&
      $('h1').text() === meta.heading &&
      $('title').text() === meta.title &&
      $('meta[name=description]').attr('content') === meta.description,
    route + ' TDH',
  )
  check(
    $('link[rel=canonical]').attr('href') === new URL(route, base).href &&
      sitemap.includes(new URL(route, base).href),
    route + ' canonical',
  )
  check(
    $('meta[property="og:image"]').length === 1 && $('img:not([alt])').length === 0,
    route + ' images',
  )
  check(
    $('script[type="application/ld+json"]').length === 1 &&
      JSON.parse($('script[type="application/ld+json"]').text()),
    route + ' schema',
  )
  check(
    $('header .brand').text().trim() === siteName &&
      $('footer .brand').text().trim() === siteName &&
      $('meta[property="og:site_name"]').attr('content') === siteName &&
      $('meta[property="og:url"]').attr('content') === new URL(route, base).href,
    route + ' branding',
  )
  const robots = $('meta[name=robots]').attr('content')
  check(SITE_URL ? robots === undefined : robots === 'noindex', route + ' indexing')
  for (const el of $('a[href]')) {
    const url = new URL($(el).attr('href'), new URL(route, base))
    if (url.origin !== base.origin) continue
    if (!existsSync('dist' + url.pathname + 'index.html')) {
      issues.push(url.href)
      continue
    }
    if (url.hash) check(open(url.pathname)(url.hash).length === 1, url.href)
  }
}
for (const key of ['title', 'description', 'heading'])
  check(new Set(pages.map((p) => p[key])).size === pages.length, 'duplicate ' + key)
console.table(rows)
assert.deepEqual(issues, [])
