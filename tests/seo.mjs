import { readFileSync, existsSync } from 'node:fs'
import { load } from 'cheerio'
import assert from 'node:assert/strict'
import { pages, path } from '../src/lib/pages.ts'
const rows = [],
  issues = []
const check = (ok, msg) => {
  if (!ok) issues.push(msg)
}
const open = (p) => load(readFileSync('dist' + p + 'index.html', 'utf8'))
const base = new URL(open('/')('link[rel=canonical]').attr('href'))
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
  if (base.protocol === 'https:') check(!$('meta[name=robots]').length, route + ' indexing')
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
