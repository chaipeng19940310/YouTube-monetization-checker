import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { path, pages } from '../src/lib/pages.ts'
import { privacyVersion } from '../src/lib/site.ts'

const base = 'http://127.0.0.1:4322'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_BIN || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const goto = async (i) => {
    const res = await page.goto(base + path(i))
    assert.equal(res.status(), 200)
    await page.evaluate(() => document.fonts.ready)
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    for (const [i, p] of pages.entries()) {
      await goto(i)
      assert.equal(await page.locator('h1').innerText(), p.heading)
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        p.heading + ' overflows at ' + width,
      )
      if (!i) {
        const box = await page.locator('#checker').boundingBox()
        assert.ok(box.y + box.height <= 640)
      }
    }
  }
  console.log('All seven pages fit five viewport sizes')
  await goto(0)
  await page.locator('nav').getByText('Tools', { exact: true }).click()
  await page.locator('nav .drop a').first().click()
  await page.waitForURL(base + path(1))
  const inputs = page.locator('.calc input')
  for (const [i, n] of ['1000', '3', '4000', '0', '2027-01-31'].entries()) await inputs.nth(i).fill(n)
  const submit = () => page.locator('.calc .primary').click()
  const output = () => page.locator('output').textContent()
  await submit()
  assert.match(await output(), /Ads & Premium · Numerical threshold met/)
  await inputs.nth(4).fill('2027-02-01')
  await submit()
  assert.match(await output(), /Ads & Premium · Below/)
  await inputs.nth(3).fill('20000000')
  await submit()
  assert.match(await output(), /Ads & Premium · Numerical threshold met/)
  await page.getByText('Reset', { exact: true }).click()
  assert.ok(await page.locator('output').isHidden())
  await goto(2)
  for (const [i, n] of ['3000', '4', '2400', '0'].entries()) await inputs.nth(i).fill(n)
  await page.locator('select').selectOption('3000')
  await submit()
  assert.match(await output(), /6,000/)
  await goto(3)
  await inputs.first().fill('250')
  await inputs.last().fill('50000')
  await submit()
  assert.match(await output(), /\$5\.00/)
  await page.setViewportSize({ width: 390, height: 844 })
  await goto(0)
  await page.locator('.menu').click()
  await page.getByText('Guides', { exact: true }).first().click()
  await page.locator('#nav a[href="' + path(5) + '"]').click()
  await page.waitForURL(base + path(5))
  await goto(0)
  await page.locator('.mode').click()
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.locator('#sample').click()
  assert.ok((await page.locator('#report').innerText()).includes('Design with Canva'))
  assert.ok(await page.locator('#consent').isHidden())
  assert.equal(await page.locator('.data-source').count(), 0)
  await page.locator('.close').click()
  await page.fill('#query', 'https://example.com/bad')
  await page.locator('#checker button.primary').click()
  assert.ok(await page.isVisible('#issue'))
  assert.ok(await page.locator('#consent').isHidden())
  const id = 'jNQXAC9IVRw'
  const checks = []
  await page.route('**/api/check', async (r) => {
    const req = r.request()
    assert.equal(req.method(), 'POST')
    checks.push(req.postDataJSON())
    const item = {
      id,
      title: 'A <script> tag',
      views: '10',
      likes: '0',
      date: '2026-10-06',
      duration: 'PT1M2S',
      paid: true,
      tags: ['tutorial'],
      regions: { blocked: ['GB'] },
    }
    const result = {
      timestamp: '2026-12-31',
      channel: { name: 'Test channel', id: 'test', date: '2026-10-01' },
      target: req.postDataJSON().query.includes(id) ? item : undefined,
      uploads: Array.from({ length: 20 }, (_, i) => ({
        ...item,
        id: 'video' + String(i).padStart(6, '0'),
        views: String(i + 1),
        paid: i === 3,
      })),
    }
    if (req.postDataJSON().query === '@mixed') {
      result.uploads[0].paid = undefined
    } else if (req.postDataJSON().query === '@missing') {
      result.uploads.forEach((v) => {
        v.paid = undefined
      })
    } else if (req.postDataJSON().query === '@empty') {
      result.uploads = []
    }
    await r.fulfill({ json: result })
  })
  const check = () => page.click('#checker button.primary')
  const dialog = page.locator('#consent')
  await page.fill('#query', '@test')
  await page.press('#query', 'Enter')
  await dialog.waitFor()
  for (const href of [
    '/privacy/',
    '/terms/',
    'https://www.youtube.com/t/terms',
    'https://policies.google.com/privacy',
  ]) {
    assert.ok(await dialog.locator('a[href="' + href + '"]').isVisible())
  }
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await check()
  await page.click('#cancel-check')
  assert.equal(await page.inputValue('#query'), '@test')
  assert.equal(checks.length, 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('checker.privacyVersion')), null)
  const report = page.locator('#report')
  for (const q of [
    '@test',
    'https://youtube.com/shorts/' + id + '?si=private&list=123',
    'https://www.youtube.com/watch?v=' + id,
  ]) {
    const channel = q === '@test'
    const short = q.includes('/shorts/')
    await page.reload()
    await page.fill('#query', q)
    await check()
    if (channel) {
      await dialog.waitFor()
      assert.equal(checks.length, 0)
      await page.click('#agree-check')
    }
    await report.waitFor({ state: 'visible' })
    assert.ok(await dialog.isHidden())
    assert.deepEqual(checks.at(-1), { query: channel ? q : id, acceptedPolicy: privacyVersion })
    assert.equal(
      await page.evaluate(() => localStorage.getItem('checker.privacyVersion')),
      privacyVersion,
    )
    const badge = page.locator('.data-source > a')
    assert.equal(
      await badge.getAttribute('href'),
      'https://www.youtube.com/' + (channel ? 'channel/test' : 'watch?v=' + id),
    )
    assert.ok(await badge.locator('.logo-light').isVisible())
    assert.ok(await badge.locator('.logo-dark').isHidden())
    assert.equal(await report.locator('details[open]').count(), 0)
    const text = await report.innerText()
    assert.match(text, /Not publicly verifiable/)
    assert.match(text, /YouTube Data API/)
    assert.match(text, /Comparisons and advice are ours/)
    assert.match(text, /A <script> tag/)
    assert.equal(await report.locator('script').count(), 0)
    assert.equal(page.url(), base + '/')
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const layout = await report.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const answer = el.querySelector('.evidence')
        return {
          height: rect.height,
          bottom: answer.getBoundingClientRect().bottom - rect.top,
          overflow: document.documentElement.scrollWidth > innerWidth,
        }
      })
      assert.ok(!layout.overflow, 'Report overflow at ' + width)
      assert.ok(
        layout.bottom <= height - 25,
        'Revenue and disclosures must fit on first screen at ' + width,
      )
      assert.ok(
        layout.height <= height * (width === 320 ? 2.25 : width === 390 ? 2 : 1.5),
        'Report too long at ' + width,
      )
    }
    await page.setViewportSize({ width: 390, height: 844 })
    if (channel) {
      assert.match(text, /1 of 20 uploads/)
      assert.ok(text.indexOf('Not publicly verifiable') < text.indexOf('Worth a low-cost trial'))
      assert.ok(await report.locator('.takeaway').isVisible())
      assert.deepEqual(await report.locator('.takeaway dd').allTextContents(), ['11', '20', '10'])
      const disclosure = report.locator('.evidence summary')
      await disclosure.press('Enter')
      assert.equal(
        await report.locator('.evidence li a').getAttribute('href'),
        'https://www.youtube.com/watch?v=video000003',
      )
      await disclosure.press('Enter')
      assert.ok(await report.locator('.evidence li a').isHidden())
      assert.equal(await report.locator('.upload:visible').count(), 0)
      await report.getByText('Recent public uploads (20)').click()
      assert.equal(await report.locator('.upload:visible').count(), 20)
      assert.equal(
        await page.locator('.uploads-source a').getAttribute('href'),
        'https://www.youtube.com/channel/test',
      )
    } else {
      assert.match(text, short ? /Shorts report/ : /Video report/)
      assert.match(text, /Paid promotion declared/)
      assert.doesNotMatch(text, /1 of 20 uploads|Worth a low-cost trial|Blocked in GB/)
      assert.equal(await report.locator('.upload').count(), 0)
      assert.deepEqual(await report.locator(':scope > dl dd').allTextContents(), [
        '10',
        '0',
        'Unavailable',
      ])
      await report.getByText('Video details', { exact: true }).click()
      assert.match(await report.innerText(), /Blocked in GB/)
      await report.getByText('Channel analysis & trial ideas').click()
      assert.ok(await report.locator('.takeaway').isVisible())
    }
    assert.equal(await report.locator('.study-row:visible').count(), 3)
    await report.getByText('What to try next', { exact: true }).click()
    assert.equal(await report.locator('.pilot ol li:visible').count(), 3)
    await report.getByText('How we compared views', { exact: true }).click()
    assert.match(await report.innerText(), /from 11 to 10 views/)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.equal(checks.length, 3)
  await page.locator('.mode').click()
  assert.ok(await page.locator('.data-source .logo-dark').isVisible())
  const [privacy] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('.checker-links a').click(),
  ])
  await privacy.waitForURL(base + '/privacy/')
  privacy.setDefaultTimeout(5500)
  await privacy.click('#forget-consent')
  await page.locator('#report').waitFor({ state: 'hidden' })
  await privacy.close()
  await check()
  await dialog.waitFor()
  await page.click('#cancel-check')
  await page.evaluate(() => localStorage.setItem('checker.privacyVersion', 'old-policy'))
  await check()
  await dialog.waitFor()
  assert.equal(checks.length, 3)
  await page.click('#cancel-check')
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError')
      },
    }),
  )
  await page.reload()
  await page.fill('#query', 'https://www.youtube.com/user/testuser?si=abc')
  await check()
  await page.click('#agree-check')
  await page.locator('#report').waitFor()
  assert.deepEqual(checks.at(-1), {
    query: 'https://www.youtube.com/user/testuser',
    acceptedPolicy: privacyVersion,
  })
  await check()
  await dialog.waitFor()
  assert.equal(checks.length, 4)
  console.log(
    'Consent, cancellation, recall, reset, policy changes, blocked storage and source links passed',
  )
  await page.click('#cancel-check')
  for (const [q, headline] of [
    ['@mixed', '1 of 19 uploads'],
    ['@missing', 'Disclosure data unavailable'],
    ['@empty', 'No public uploads returned'],
  ]) {
    await page.fill('#query', q)
    await check()
    await page.click('#agree-check')
    await report.waitFor()
    assert.equal(await report.locator('.evidence strong').last().innerText(), headline)
    if (q === '@mixed') assert.match(await report.innerText(), /Disclosure data missing for 1 upload/)
    if (q === '@empty') {
      assert.equal(await report.locator('.study-row').count(), 0)
      assert.doesNotMatch(await report.innerText(), /Worth a low-cost trial|None found/)
    }
  }
  await page.locator('.close').click()
  assert.ok(await report.isHidden())
  assert.ok(await page.locator('#query').evaluate((el) => el === document.activeElement))
  assert.deepEqual(errors, [])
  console.log('Navigation, calculators, validation, sample, dark mode and simulated reports passed')
} finally {
  await browser.close()
}
