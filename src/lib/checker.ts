import { parse, type Video, type Report } from './youtube.ts'
import { path, studio } from './pages'
import '../styles/report.css'
const form = document.querySelector<HTMLFormElement>('#checker')!
const query = form.querySelector('input')!
const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!
const paste = form.querySelector<HTMLButtonElement>('#paste')!
const issue = document.getElementById('issue')!
const report = document.getElementById('report')!
const sample = document.querySelector<HTMLButtonElement>('#sample')!
const number = new Intl.NumberFormat('en-US')
const count = (n?: string) => (n === undefined ? 'Unavailable' : number.format(Number(n)))
const date = (t: string) =>
  new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
function duration(d?: string) {
  const m = d?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!m) return 'Unknown duration'
  const [, days, h, mn, s] = m.map((i) => Number(i || 0))
  const hrs = days * 24 + h
  if (!hrs && !mn && !s) return 'Unknown duration'
  return (hrs ? hrs + ':' : '') + String(mn).padStart(hrs ? 2 : 1, '0') + ':' + String(s).padStart(2, '0')
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, content = '', cls = '') {
  const item = document.createElement(tag)
  if (content) item.textContent = content
  if (cls) item.className = cls
  return item
}
function link(label: string, href: string) {
  const a = el('a', label)
  a.href = href
  if (href.startsWith('https://')) {
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  }
  return a
}
function image(src?: string) {
  const img = el('img')
  img.alt = ''
  img.loading = 'lazy'
  img.referrerPolicy = 'no-referrer'
  if (src && /^https:\/\/[\w.-]+\.(?:ytimg.com|ggpht.com|googleusercontent.com)\//i.test(src))
    img.src = src
  else img.hidden = true
  img.onerror = () => {
    img.hidden = true
  }
  return img
}
function metrics(pairs: [string, string][]) {
  const dl = el('dl')
  pairs.forEach(([label, v]) => {
    const div = el('div')
    div.append(el('dt', label), el('dd', v))
    dl.append(div)
  })
  return dl
}
const videoURL = (id: string) => 'https://www.youtube.com/watch?v=' + encodeURIComponent(id)
const disclosure = (v: Video) => (v.paid ? 'Paid promotion declared' : 'No public declaration found')
function video(v: Video, full = false) {
  const row = el('div', '', 'upload')
  const a = link('', videoURL(v.id))
  a.append(image(v.thumb))
  a.setAttribute('aria-label', 'Open video on YouTube')
  const copy = el('div')
  copy.append(
    link(v.title, videoURL(v.id)),
    el('p', date(v.date) + ' · ' + duration(v.duration)),
    el('p', disclosure(v), v.paid ? 'positive' : ''),
  )
  row.append(
    a,
    copy,
    metrics([
      ['Views', count(v.views)],
      ['Likes', count(v.likes)],
      ['Comments', count(v.comments)],
    ]),
  )
  if (full) {
    const extra = el('div', '', 'extra')
    const regions = v.regions?.allowed
      ? 'Available only in ' + (v.regions.allowed.join(', ') || 'no listed countries')
      : v.regions?.blocked
        ? 'Blocked in ' + (v.regions.blocked.join(', ') || 'no listed countries')
        : 'No regional restriction listed'
    extra.append(el('p', regions), el('p', 'Tags · ' + (v.tags?.join(', ') || 'None returned')))
    if (v.description) {
      const details = el('details')
      details.append(el('summary', 'Video description'), el('p', v.description))
      extra.append(details)
    }
    row.append(extra)
  }
  return row
}
function start(label: string, title: string) {
  const close = el('button', 'Close report ×', 'close')
  close.onclick = () => {
    report.hidden = true
    query.focus()
  }
  report.replaceChildren(close, el('small', label), el('h2', title))
}
function status() {
  const panel = el('div', '', 'result-note')
  panel.append(
    el('h3', 'Ad revenue sharing · Not publicly verifiable'),
    el(
      'p',
      'YouTube does not publish the creator’s current YPP membership or ad settings here. Views, ads and paid promotion labels cannot confirm a payout.',
    ),
  )
  panel.append(link('My channel · Open Studio → Earn ↗', studio), link('Check eligibility →', path(1)))
  report.append(panel)
}
function reveal() {
  report.hidden = false
  report.focus({ preventScroll: true })
  report.scrollIntoView({ block: 'start' })
}
function draw(data: Report) {
  const c = data.channel,
    v = data.target
  start(
    (v ? 'Video' : 'Channel') + ' report · YouTube Data API · ' + new Date(data.timestamp).toUTCString(),
    v?.title ?? c.name,
  )
  const head = el('div', '', 'channel')
  head.append(
    image(c.thumb),
    link(c.name + ' ↗', 'https://www.youtube.com/channel/' + encodeURIComponent(c.id)),
  )
  report.append(head)
  status()
  if (v) {
    report.append(el('h3', 'Selected video'), video(v, true))
  }
  report.append(
    el('h3', 'Channel details'),
    metrics([
      ['Subscribers', count(c.subs)],
      ['Total views', count(c.views)],
      ['Public videos', count(c.count)],
      ['Created', date(c.date)],
    ]),
  )
  const info = el('details')
  info.append(
    el('summary', 'Channel ID, location and description'),
    el('p', c.id + ' · ' + (c.country || 'Location unavailable')),
    el('p', c.description || 'No description returned.'),
  )
  report.append(info)
  const paid = data.uploads.filter((x) => x.paid)
  report.append(el('h3', 'Paid promotion disclosures'))
  if (paid.length) {
    const ul = el('ul')
    for (const item of paid) {
      const li = el('li')
      li.append(link(item.title + ' ↗', videoURL(item.id)))
      ul.append(li)
    }
    report.append(ul)
  } else
    report.append(el('p', 'No paid promotion declaration was returned for the recent uploads below.'))
  report.append(
    el(
      'p',
      'A declaration can cover a gift, sponsorship or endorsement. Missing labels do not rule out commercial relationships.',
    ),
    el('h3', 'Recent public uploads'),
  )
  if (!data.uploads.length) report.append(el('p', 'No public uploads were returned.'))
  for (const item of data.uploads) report.append(video(item))
  report.append(
    el('p', 'Source · YouTube. Up to 20 recent public uploads. Unavailable counts are not zero.'),
  )
  reveal()
}
sample.onclick = () => {
  issue.hidden = true
  start('Sample report · Research example · December 31, 2026', 'Design with Canva')
  report.append(
    el(
      'p',
      'This example shows what a paid promotion declaration can tell you. It is a dated editorial example, not a live lookup.',
    ),
  )
  status()
  report.append(
    el('h3', 'Paid promotion disclosures'),
    el(
      'p',
      'We found declarations on these two videos during our review. The declarations do not specify payment amounts.',
    ),
  )
  const list = el('ul')
  for (const [name, id] of [
    ['Higgsfield AI for Beginners', 'jtUkDirWIBE'],
    ['I Turned My Photos Into a 4K AI Short Film', '7uwuyB4gTvQ'],
  ]) {
    const li = el('li')
    li.append(link(name + ' ↗', videoURL(id)))
    list.append(li)
  }
  report.append(list, link('How to verify a channel →', path(4)))
  reveal()
}
function error(s: string) {
  issue.textContent = s
  issue.hidden = false
}
paste.onclick = async () => {
  try {
    query.value = await navigator.clipboard.readText()
    query.dispatchEvent(new Event('input'))
  } catch {
    error('Clipboard permission is unavailable. Paste the link into the input directly.')
  }
  query.focus()
}
query.oninput = () => {
  issue.hidden = true
  report.hidden = true
  query.removeAttribute('aria-invalid')
}
form.onsubmit = async (event) => {
  event.preventDefault()
  if (submit.disabled) return
  report.hidden = issue.hidden = true
  if (!parse(query.value)) {
    query.focus()
    query.setAttribute('aria-invalid', 'true')
    error('Enter a valid YouTube channel or video link, channel ID or @handle.')
    return
  }
  const busy = (active: boolean) => {
    submit.disabled = paste.disabled = sample.disabled = query.readOnly = active
    submit.querySelector('span')!.textContent = active ? 'Checking…' : 'Check now'
    form.setAttribute('aria-busy', String(active))
  }
  busy(true)
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.value.trim() }),
      signal: AbortSignal.timeout(20000),
    })
    const result = await response.json()
    if (!response.ok) {
      error(result.error || 'Could not check this link. Try again later.')
      return
    }
    draw(result)
  } catch {
    error('Unable to reach the checker. Check your connection and try again.')
  } finally {
    busy(false)
  }
}
