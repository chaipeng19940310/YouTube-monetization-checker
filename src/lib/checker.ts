import { review, seconds, type Review } from './review.ts'
import { parse, type Video, type Report } from './youtube.ts'
import { path, studio } from './pages'
import { hasConsent, onConsentChange, rememberConsent } from './consent'
import { privacyVersion } from './site'
import '../styles/report.css'
const form = document.querySelector<HTMLFormElement>('#checker')!
const query = form.querySelector('input')!
const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!
const paste = form.querySelector<HTMLButtonElement>('#paste')!
const issue = document.getElementById('issue')!
const report = document.getElementById('report')!
const sample = document.querySelector<HTMLButtonElement>('#sample')!
const consent = document.querySelector<HTMLDialogElement>('#consent')!
let activeCheck: AbortController | undefined
const number = new Intl.NumberFormat('en-US')
const count = (n?: string) => (n === undefined ? 'Unavailable' : number.format(Number(n)))
const date = (t: string) =>
  new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
function clock(total: number) {
  const h = Math.floor(total / 3600)
  return (
    (h ? h + ':' : '') +
    String(Math.floor(total / 60) % 60).padStart(h ? 2 : 1, '0') +
    ':' +
    String(total % 60).padStart(2, '0')
  )
}
function duration(d?: string) {
  const total = seconds(d)
  return total ? clock(total) : 'Unknown duration'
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
const disclosure = (v: Video) =>
  v.paid
    ? 'Paid promotion declared'
    : v.paid == null
      ? 'Disclosure data unavailable'
      : 'No public declaration found'
function fold(label: string, ...content: HTMLElement[]) {
  const details = el('details')
  details.append(el('summary', label), ...content)
  return details
}

function videoStats(v: Video) {
  return metrics([
    ['Views', count(v.views)],
    ['Likes', count(v.likes)],
    ['Comments', count(v.comments)],
  ])
}

function upload(v: Video) {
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
  row.append(a, copy, videoStats(v))
  return row
}

function videoDetails(v: Video) {
  const regions = v.regions?.allowed
    ? 'Available only in ' + (v.regions.allowed.join(', ') || 'no listed countries')
    : v.regions?.blocked
      ? 'Blocked in ' + (v.regions.blocked.join(', ') || 'no listed countries')
      : 'No regional restriction listed'
  const details = fold(
    'Video details',
    el('p', regions),
    el('p', 'Tags · ' + (v.tags?.join(', ') || 'None returned')),
  )
  if (v.description) details.append(el('p', v.description))
  return details
}

function start(label: string, title: string, media?: HTMLImageElement) {
  const bar = el('div', '', 'report-bar')
  const close = el('button', 'Close ×', 'close')
  close.setAttribute('aria-label', 'Close report')
  close.onclick = () => {
    report.hidden = true
    query.focus()
    query.select()
  }
  bar.append(el('small', label), close)
  const header = el('div', '', 'channel')
  if (media) header.append(media)
  const info = el('div')
  info.append(el('h2', title))
  header.append(info)
  report.replaceChildren(bar, header)
  return info
}

function dataSource(url: string, isVideo: boolean) {
  const source = el('div', '', 'data-source')
  const badge = link('', url)
  badge.setAttribute('aria-label', 'Developed with YouTube · Open original on YouTube')
  for (const color of ['dark', 'light']) {
    const logo = el('img', '', 'logo-' + color)
    logo.src = '/developed-with-youtube-sentence-case-' + color + '.png'
    logo.alt = ''
    logo.width = 280
    logo.height = 100
    badge.append(logo)
  }
  const text = el('div')
  text.append(
    link(isVideo ? 'View video on YouTube ↗' : 'View channel on YouTube ↗', url),
    el('small', 'Counts and disclosures from the YouTube Data API. Comparisons and advice are ours.'),
  )
  source.append(text, badge)
  return source
}

function reveal() {
  report.hidden = false
  report.focus({ preventScroll: true })
  report.scrollIntoView({ block: 'start' })
}

function evidence(promotions: HTMLElement) {
  const block = el('section', '', 'evidence')
  const ads = el('div')
  const note = el('p')
  note.append('Only the creator can check in ', link('YouTube Studio', studio))
  ads.append(el('h3', 'YouTube ad revenue'), el('strong', 'Not publicly verifiable'), note)
  block.append(ads, promotions)
  return block
}

function promotion(label: string, headline: string, note: string, declared: boolean) {
  const box = el('div', '', declared ? 'declared' : '')
  box.append(el('h3', label), el('strong', headline))
  if (note) box.append(el('p', note))
  return box
}

const paidNote = 'Gifts count too. No amount is shown.'
const missingNote = 'Other deals are still possible.'

function videoPromotion(v: Video, shortLink: boolean) {
  return promotion(
    'Paid promotion · ' + (shortLink ? 'this Short' : 'this video'),
    disclosure(v),
    v.paid == null ? 'YouTube returned no disclosure data.' : v.paid ? paidNote : missingNote,
    v.paid === true,
  )
}

function channelPromotions(r: Review) {
  // Only count explicit true/false values. A missing flag is inconclusive.
  const n = r.videos.length
  const known = n - r.unknown
  const k = r.paid.length
  const headline = !n
    ? 'No public uploads returned'
    : !known
      ? 'Disclosure data unavailable'
      : k
        ? k + ' of ' + uploadsText(known)
        : 'None found in ' + uploadsText(known)
  const box = promotion(
    'Paid promotions · recent videos',
    headline,
    known ? (k ? paidNote : missingNote) : '',
    k > 0,
  )
  if (r.unknown && known)
    box.append(el('p', 'Disclosure data missing for ' + uploadsText(r.unknown) + '.'))
  if (k) {
    const list = el('ul')
    for (const v of r.paid) {
      const li = el('li')
      li.append(link(v.title + ' ↗', videoURL(v.id)))
      list.append(li)
    }
    box.append(fold('View disclosures (' + k + ')', list))
  }
  return box
}

const viewCount = (n: number) => number.format(Math.round(n))
const avg = (n: number) => (n > 0 && n < 1 ? '<1' : viewCount(n))
const uploadsText = (n: number) => n + ' ' + (n === 1 ? 'upload' : 'uploads')

function advice(r: Review) {
  const c = r.comparison
  const n = c?.ranked.length ?? 0
  if (!c || r.decision === 'limited') {
    return [
      r.early ? 'Wait for more results' : 'Find more examples first',
      'We found ' + n + ' of the ' + r.minExamples + ' videos needed for a 7–90 day comparison.',
    ]
  }
  if (r.decision === 'quiet') return ['Hold off on production', 'All ' + n + ' videos have zero views.']
  if (r.decision === 'concentrated')
    return ['Study the standout first', 'One video drew more views than all the others combined.']
  if (r.decision === 'sparse')
    return ['Check more examples first', n - c.aboveOne + ' of ' + n + ' videos have one view or fewer.']
  if (c.varied)
    return [
      'Compare similar lengths',
      'Videos range from ' +
        clock(c.shortest) +
        ' to ' +
        clock(c.longest) +
        '. Test one format at a time.',
    ]
  const reach = c.aboveMean + ' of ' + n + ' videos reached the average. '
  return r.paid.length >= 2
    ? ['Test without a sponsor', reach + 'Plan for zero sponsor income at first.']
    : ['Worth a low-cost trial', reach + 'Try one idea before investing more.']
}

function insights(r: Review) {
  const section = el('section', '', 'insights')
  const box = el('div', '', 'takeaway')
  const [title, reason] = advice(r)
  box.append(el('span', 'Is this worth trying? · Our take', 'eyebrow'), el('h3', title), el('p', reason))
  const c = r.comparison
  if (c && c.ranked.length >= r.minExamples && c.withoutTop != null) {
    box.append(
      metrics([
        ['Average', avg(c.mean)],
        ['Highest', viewCount(c.ranked[0].views)],
        ['Avg. without top', avg(c.withoutTop)],
      ]),
      el('small', 'Views · ' + uploadsText(c.ranked.length) + ' aged 7–90 days'),
    )
  }
  section.append(box)
  const picks = (c ?? r.all)?.ranked.filter((row) => row.views > 0).slice(0, 3) ?? []
  if (picks.length) {
    const study = el('div', '', 'study')
    study.append(el('h3', c ? 'Top videos · 7–90 days old' : 'Top videos outside the comparison'))
    for (const { video: v, views } of picks) {
      const row = link('', videoURL(v.id))
      row.className = 'study-row'
      const copy = el('span')
      copy.append(el('span', v.title), el('small', viewCount(views) + ' views · ' + duration(v.duration)))
      row.append(image(v.thumb), copy)
      study.append(row)
    }
    section.append(study)
  }
  return section
}

function method(r: Review) {
  const section = fold('How we compared views')
  const a = r.all
  const c = r.comparison
  const n = c?.ranked.length ?? 0
  if (!a) {
    section.append(el('p', 'No public view counts available for comparison.'))
    return section
  }
  section.append(
    el(
      'p',
      'Lifetime views for ' + uploadsText(a.ranked.length) + ' with public counts. Averages are rounded.',
    ),
    metrics([
      ['Total views', number.format(a.total)],
      ['Average views', avg(a.mean)],
      ['Highest views', number.format(a.ranked[0].views)],
      ['Average without top', a.withoutTop == null ? 'Unavailable' : avg(a.withoutTop)],
    ]),
  )
  const omitted = [
    r.early && r.early + ' under 7 days',
    r.old && r.old + ' over 90 days',
    r.missing && r.missing + ' without a view count',
    r.undated && r.undated + ' without a usable date',
  ].filter(Boolean)
  if (omitted.length)
    section.append(el('p', 'Excluded from the 7–90 day comparison · ' + omitted.join(', ') + '.'))
  if (c && c.withoutTop != null) {
    const top = c.ranked[0]
    const note = el('p')
    note.append(
      'For ' + uploadsText(n) + ' aged 7–90 days, removing ',
      link(top.video.title + ' ↗', videoURL(top.video.id)),
      ' changes the average from ' + avg(c.mean) + ' to ' + avg(c.withoutTop) + ' views.',
    )
    section.append(note)
  }
  section.append(
    el(
      'p',
      'Our trial advice needs at least five uploads aged 7–90 days with view counts. We flag a single hit if it has over half the views, and weak demand if at least half have one view or fewer.',
    ),
    el(
      'p',
      'We flag mixed lengths when clips of 90 seconds or less appear alongside videos of 10 minutes or longer. Multiple promotion disclosures prompt a reminder to budget without a sponsor. Views cannot predict profit.',
    ),
  )
  return section
}

function trialPlan(r: Review) {
  const plan = fold('What to try next')
  plan.className = 'pilot'
  const c = r.comparison
  const list = el('ol')
  const length = seconds(c?.ranked[0]?.video.duration)
  const lines =
    r.decision === 'limited' || r.decision === 'quiet' || r.decision === 'sparse'
      ? [
          r.early
            ? 'Check the newest uploads once they are a week old.'
            : 'Find another channel with several recent uploads on this subject.',
          'Answer a recurring viewer question with equipment you already own.',
          'Wait for more examples before paying for production.',
        ]
      : [
          r.decision === 'concentrated'
            ? 'Compare the two most viewed videos. If the first depends on a rare event, try the second idea.'
            : length && length <= 90
              ? 'Try a short original clip. Open with the payoff, then show how it happened.'
              : 'Show the outcome first, then walk through the key moments using your own material.',
          'Try three original videos on one topic. Vary the opening and keep the length and budget similar.',
          'If fewer than two beat your usual first-week views, revise the opening before spending more. New channel? Use this batch as your baseline.',
        ]
  for (const line of lines) list.append(el('li', line))
  plan.append(list)
  if (c?.varied) plan.append(el('p', 'Compare short clips separately from long videos.'))
  return plan
}

function channelDetails(c: Report['channel']) {
  return fold(
    'Channel details',
    metrics([
      ['Total views', count(c.views)],
      ['Public videos', count(c.count)],
      ['Created', date(c.date)],
    ]),
    el('p', c.id + ' · ' + (c.country || 'Location unavailable')),
    el('p', c.description || 'No description returned.'),
    link('Check eligibility →', path(1)),
  )
}

function recentUploads(r: Review, channelURL: string) {
  const section = fold('Recent public uploads (' + r.videos.length + ')')
  const source = el('p', '', 'uploads-source')
  source.append(link('View channel on YouTube ↗', channelURL), ' · YouTube Data API')
  section.append(source)
  for (const item of r.videos) section.append(upload(item))
  return section
}

function draw(data: Report, shortLink: boolean) {
  const c = data.channel
  const v = data.target
  const r = review(data)
  const retrieved =
    date(data.timestamp) + ' · ' + new Date(data.timestamp).toISOString().slice(11, 16) + '\u00a0UTC'
  const channelURL = 'https://www.youtube.com/channel/' + encodeURIComponent(c.id)
  const label = !v ? 'Channel report' : shortLink ? 'Shorts report' : 'Video report'
  const media = image(v ? v.thumb : c.thumb)
  if (v) media.className = 'preview'
  const head = start(label + ' · ' + retrieved, v?.title ?? c.name, media)
  const meta = el('small')
  if (v) meta.append(link(c.name, channelURL), ' · ')
  meta.append(c.subs === undefined ? 'Subscribers unavailable' : count(c.subs) + ' subscribers')
  if (v) meta.append(el('span', date(v.date) + ' · ' + duration(v.duration), 'published'))
  head.append(meta)

  report.append(evidence(v ? videoPromotion(v, shortLink) : channelPromotions(r)))
  if (v) report.append(videoStats(v))
  report.append(dataSource(v ? videoURL(v.id) : channelURL, !!v))

  if (v) {
    report.append(
      videoDetails(v),
      fold('Channel analysis & trial ideas', insights(r), trialPlan(r), method(r)),
      channelDetails(c),
    )
  } else {
    report.append(insights(r), trialPlan(r), channelDetails(c))
    if (r.videos.length) report.append(recentUploads(r, channelURL))
    report.append(method(r))
  }
  reveal()
}

sample.onclick = () => {
  issue.hidden = true
  const head = start('Sample report · Dec 31, 2026', 'Design with Canva')
  head.append(el('small', 'Editorial example · Two videos reviewed in December 2026'))
  const promos = promotion('Paid promotions · sample', '2 of 2 declared', paidNote, true)
  const list = el('ul')
  for (const [name, id] of [
    ['Higgsfield AI for Beginners', 'jtUkDirWIBE'],
    ['I Turned My Photos Into a 4K AI Short Film', '7uwuyB4gTvQ'],
  ]) {
    const li = el('li')
    li.append(link(name + ' ↗', videoURL(id)))
    list.append(li)
  }
  promos.append(fold('View disclosures (2)', list))
  const take = el('div', '', 'takeaway')
  take.append(
    el('span', 'Is this worth trying? · Our take', 'eyebrow'),
    el('h3', 'Check more examples first'),
    el('p', 'Two disclosures alone cannot establish demand. Run a live check for current data.'),
  )
  report.append(
    evidence(promos),
    take,
    fold(
      'What to try next',
      el(
        'p',
        'Try one original tutorial using a tool you already have. Show the finished design first, then teach one technique. Compare its first week with your other lessons before buying software.',
      ),
    ),
    link('How to verify a channel →', path(4)),
  )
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
form.onsubmit = (event) => {
  event.preventDefault()
  if (!consent.open) void runCheck(false)
}
document.getElementById('cancel-check')!.onclick = () => consent.close()
document.getElementById('agree-check')!.onclick = () => {
  if (!consent.open) return
  consent.close()
  rememberConsent()
  void runCheck(true)
}
onConsentChange(() => {
  if (hasConsent()) return
  activeCheck?.abort()
  if (report.querySelector('.data-source')) {
    report.hidden = true
    report.replaceChildren()
  }
})
async function runCheck(justAgreed: boolean) {
  if (submit.disabled) return
  report.hidden = issue.hidden = true
  const target = parse(query.value)
  if (!target) {
    query.focus()
    query.setAttribute('aria-invalid', 'true')
    error('Enter a valid YouTube channel or video link, channel ID or @handle.')
    return
  }
  if (!justAgreed && !hasConsent()) {
    consent.showModal()
    return
  }
  // Preserve the legacy /user/ route while discarding pasted tracking and playlist parameters.
  const identifier = target.kind === 'user' ? 'https://www.youtube.com/user/' + target.id : target.id
  const busy = (active: boolean) => {
    submit.disabled = paste.disabled = sample.disabled = query.readOnly = active
    submit.querySelector('span')!.textContent = active ? 'Checking…' : 'Check now'
    form.setAttribute('aria-busy', String(active))
  }
  busy(true)
  const controller = new AbortController()
  activeCheck = controller
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: identifier, acceptedPolicy: privacyVersion }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    })
    const result = await response.json()
    if (controller.signal.aborted) return
    if (!response.ok) {
      error(result.error || 'Could not check this link. Try again later.')
      return
    }
    // Keep the input format as display context only. Duration cannot identify a Short.
    draw(result, target.kind === 'video' && /^[^?#]*\/shorts\//.test(query.value))
  } catch {
    if (!controller.signal.aborted)
      error('Unable to reach the checker. Check your connection and try again.')
  } finally {
    activeCheck = undefined
    busy(false)
  }
}
