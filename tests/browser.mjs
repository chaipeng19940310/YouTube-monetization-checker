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
  for (const q of ['@test', 'https://youtube.com/shorts/' + id + '?si=private&list=123']) {
    await page.reload()
    await page.fill('#query', q)
    await check()
    if (q === '@test') {
      await dialog.waitFor()
      assert.equal(checks.length, 0)
      await page.click('#agree-check')
    }
    await page.locator('#report').waitFor({ state: 'visible' })
    assert.ok(await dialog.isHidden())
    assert.deepEqual(checks.at(-1), { query: q === '@test' ? q : id, acceptedPolicy: privacyVersion })
    assert.equal(
      await page.evaluate(() => localStorage.getItem('checker.privacyVersion')),
      privacyVersion,
    )
    const badge = page.locator('.data-source > a')
    assert.equal(
      await badge.getAttribute('href'),
      'https://www.youtube.com/' + (q === '@test' ? 'channel/test' : 'watch?v=' + id),
    )
    assert.ok(await badge.locator('.logo-light').isVisible())
    assert.ok(await badge.locator('.logo-dark').isHidden())
    assert.equal(
      await page.locator('.uploads-source a').getAttribute('href'),
      'https://www.youtube.com/channel/test',
    )
    assert.equal(await page.locator('.upload').count(), q === '@test' ? 20 : 21)
    const report = await page.locator('#report').innerText()
    assert.match(report, /Not publicly verifiable/)
    assert.match(report, /YouTube Data API/)
    assert.match(report, /Comparisons and advice are ours/)
    assert.match(report, /Paid promotion declared/)
    assert.match(report, /1 of 20 with a declaration/)
    assert.match(report, /Worth a low-cost trial/)
    assert.equal(await page.locator('.study-row').count(), 3)
    assert.equal(await page.locator('.view-row strong').last().textContent(), '10')
    assert.equal(await page.locator('.pilot ol li').count(), 3)
    assert.match(report, /A <script> tag/)
    assert.match(report, /Unavailable/)
    if (q.includes(id)) assert.match(report, /Blocked in GB/)
    assert.equal(await page.locator('#report script').count(), 0)
    assert.equal(page.url(), base + '/')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.equal(checks.length, 2)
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
  assert.equal(checks.length, 2)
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
  assert.equal(checks.length, 3)
  console.log(
    'Consent, cancellation, recall, reset, policy changes, blocked storage and source links passed',
  )
  assert.deepEqual(errors, [])
  console.log('Navigation, calculators, validation, sample, dark mode and simulated reports passed')
} finally {
  await browser.close()
}
