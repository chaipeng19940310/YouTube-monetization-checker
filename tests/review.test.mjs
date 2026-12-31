import { test } from 'node:test'
import assert from 'node:assert/strict'
import { review } from '../src/lib/review.ts'

const timestamp = '2026-12-31T12:00:00Z'
const ago = (days) => new Date(Date.parse(timestamp) - 86400000 * days).toISOString()
const uploads = (counts) =>
  counts.map((views, i) => ({
    id: 'v' + i,
    title: 'Video ' + i,
    description: '',
    views,
    date: ago(14),
    paid: false,
  }))
const compare = (values) => review({ timestamp, uploads: uploads(values.map(String)) })

test('shows both lifetime and 7–90 day comparisons and removes exactly one top result', () => {
  const input = uploads(['500', '100', '100', '25', '50', '75', '1500', '19', undefined])
  ;[6.99, 7, 90, 20, 21, 35, 90.1].forEach((d, i) => (input[i].date = ago(d)))
  input[7].date = 'invalid'
  const r = review({ uploads: input, timestamp })
  assert.equal(r.all.total, 2369)
  assert.equal(r.comparison.total, 350)
  assert.equal(r.comparison.mean, 70)
  assert.equal(r.comparison.withoutTop, 62.5)
  assert.equal(r.comparison.ranked[0].video.id, 'v1')
  assert.equal(r.decision, 'pilot')
  assert.deepEqual([r.early, r.old, r.undated, r.missing], [1, 1, 1, 1])
  assert.equal(input[0].id, 'v0')
})
test('withholds trial advice on thin, empty, stale or zero-view evidence', () => {
  const blank = compare([])
  assert.equal(blank.all, undefined)
  assert.equal(blank.decision, 'limited')
  assert.equal(compare([1234]).all.withoutTop, undefined)
  assert.equal(compare([50, 50, 50, 80]).decision, 'limited')
  assert.equal(compare([0, 0, 0, 0, 0]).decision, 'quiet')
  assert.equal(compare([1, 1, 0, 0, 1]).decision, 'sparse')
  assert.equal(compare([3, 2, 2, 2, 2]).decision, 'pilot')
  assert.equal(compare([400, 100, 100, 100, 100]).decision, 'pilot')
  assert.equal(compare([401, 100, 100, 100, 100]).decision, 'concentrated')
  const old = uploads(['450000000'])
  old[0].date = ago(6000)
  assert.equal(review({ timestamp, uploads: old }).comparison, undefined)
})
test('preserves unavailable values, distinct video IDs and disclosed promotions independently', () => {
  const data = uploads(['0', undefined, '', '-1', 'NaN', '123'])
  data[1].paid = true
  delete data[0].paid
  const r = review({ timestamp, uploads: [...data, data[1]] })
  assert.equal(r.videos.length, 6)
  assert.equal(r.unknown, 1)
  assert.equal(r.paid.length, 1)
  assert.equal(r.all.mean, 61.5)
  assert.equal(r.all.withoutTop, 0)
  assert.equal(r.missing, 4)
  assert.equal(compare(Array(21).fill(10)).videos.length, 20)
})
test('length cautions use known durations without labeling a video as a Short', () => {
  const input = uploads(['1', '23', '7', '19', '32'])
  input[0].duration = 'PT1M30S'
  input[3].duration = 'PT10M'
  assert.equal(review({ timestamp, uploads: input }).comparison.varied, true)
  input[0].duration = 'PT1M31S'
  assert.equal(review({ timestamp, uploads: input }).comparison.varied, false)
  input[0].duration = 'PT0S'
  assert.equal(review({ timestamp, uploads: input }).comparison.varied, false)
})
