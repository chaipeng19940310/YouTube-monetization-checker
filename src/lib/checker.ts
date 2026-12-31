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
    el(
      'small',
      'Counts and disclosures come from the YouTube Data API. Comparisons and advice are ours.',
    ),
  )
  source.append(text, badge)
  return source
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
function disclosures(r: Review, selected?: Video) {
  const block = el('section', '', 'evidence')
  const ads = el('div')
  ads.append(
    el('h3', 'YouTube ad revenue'),
    el('strong', 'Not publicly verifiable'),
    el('p', 'Only the creator can confirm ad sharing in YouTube Studio.'),
  )
  const promotions = el('div')
  const n = r.videos.length,
    k = r.paid.length
  const headline = !n
    ? 'No recent uploads returned'
    : n === r.unknown
      ? 'Disclosure data unavailable'
      : k
        ? k + ' of ' + n + ' with a declaration'
        : 'None found in ' + n + ' ' + (n === 1 ? 'upload' : 'uploads')
  promotions.append(
    el('h3', 'Paid promotions · recent uploads'),
    el('strong', headline),
    el(
      'p',
      k
        ? 'A declaration can cover gifts or fees. It does not show the amount.'
        : 'Missing declarations do not rule out other deals.',
    ),
  )
  if (r.unknown && r.unknown < n)
    promotions.append(el('p', 'Disclosure data missing for ' + r.unknown + ' of ' + n + '.'))
  if (k) {
    const first = r.paid[0]
    promotions.append(link(first.title + ' ↗', videoURL(first.id)))
    if (k > 1) {
      const more = el('details')
      const list = el('ul')
      for (const v of r.paid.slice(1)) {
        const li = el('li')
        li.append(link(v.title + ' ↗', videoURL(v.id)))
        list.append(li)
      }
      more.append(el('summary', 'Show ' + (k - 1) + ' more'), list)
      promotions.append(more)
    }
  }
  if (selected) ads.append(el('p', 'This video · ' + disclosure(selected)))
  block.append(ads, promotions)
  return block
}

const viewCount = (n: number) => number.format(Math.round(n))
const avg = (n: number) => (n > 0 && n < 1 ? '<1' : viewCount(n))
const uploadsText = (n: number) => n + ' ' + (n === 1 ? 'upload' : 'uploads')

function takeaway(r: Review) {
  const box = el('section', '', 'takeaway')
  const c = r.comparison,
    n = c?.ranked.length ?? 0
  let title, reason
  if (r.decision === 'limited' || !c) {
    title = r.early ? 'Wait for more results' : 'Find more examples first'
    reason =
      'Only ' +
      uploadsText(n) +
      ' out of ' +
      r.videos.length +
      ' ' +
      (n === 1 ? 'has' : 'have') +
      ' a view count and ' +
      (n === 1 ? 'is' : 'are') +
      ' 7–90 days old. '
    if (!r.videos.length) reason = 'There are no public uploads in this report. '
    else if (!n) reason = 'No uploads in this sample have both a view count and 7–90 days of history. '
    reason += 'Look for at least ' + r.minExamples + ' examples before committing time or money.'
  } else if (r.decision === 'quiet') {
    title = 'Hold off on production'
    reason =
      'All ' +
      n +
      ' uploads in the comparison show zero views. Check a different reference before investing.'
  } else if (r.decision === 'concentrated') {
    title = 'Study the standout before spending'
    reason =
      'One upload has more views than the other ' +
      (n - 1) +
      ' combined. Without it, average views drop from ' +
      avg(c.mean) +
      ' to ' +
      avg(c.withoutTop!) +
      '.'
  } else if (r.decision === 'sparse') {
    title = 'Check more examples before filming'
    reason =
      n -
      c.aboveOne +
      ' of ' +
      n +
      ' uploads have one view or fewer. That gives you little evidence of repeat interest.'
  } else {
    const range =
      'Excluding the top video, the other ' + (n - 1) + ' average ' + avg(c.withoutTop!) + ' views.'
    if (c.varied) {
      title = 'Test one video length at a time'
      reason =
        'The ' +
        n +
        ' videos range from ' +
        clock(c.shortest) +
        ' to ' +
        clock(c.longest) +
        '. ' +
        range +
        ' Mixing such different lengths makes that average a poor target.'
    } else if (r.paid.length >= 2) {
      title = 'Test the idea without relying on a sponsor'
      reason =
        r.paid.length +
        ' recent uploads have promotion disclosures. A deal may be hard to repeat. ' +
        range
    } else {
      title = 'Worth a low-cost trial'
      reason =
        c.aboveMean +
        ' of ' +
        n +
        ' videos reached the group average of ' +
        avg(c.mean) +
        ' views. ' +
        range
    }
  }
  box.append(el('span', 'Is this worth trying? · Our take', 'eyebrow'), el('h3', title), el('p', reason))
  if (n >= r.minExamples)
    box.append(
      el(
        'small',
        'Our suggestion uses at least five uploads aged 7–90 days. Views alone cannot predict your profit.',
      ),
    )
  return box
}

function comparison(r: Review) {
  const section = el('section', '', 'performance')
  section.append(el('h3', 'Recent views'))
  if (!r.all) {
    section.append(el('p', 'No public view counts available for comparison.'))
    return section
  }
  const a = r.all,
    c = r.comparison
  section.append(
    el(
      'p',
      'Lifetime views for the latest ' +
        uploadsText(r.videos.length) +
        '. Counts available for ' +
        a.ranked.length +
        '.',
    ),
    metrics([
      ['Total views', number.format(a.total)],
      ['Average views', avg(a.mean)],
      ['Highest views', number.format(a.ranked[0].views)],
      ['Average without top', a.withoutTop == null ? 'Unavailable' : avg(a.withoutTop)],
    ]),
  )
  const comparisonBox = el('div', '', 'view-chart')
  const n = c?.ranked.length ?? 0
  comparisonBox.append(el('h4', 'Without the top video · ' + uploadsText(n) + ' aged 7–90 days'))
  if (c && c.withoutTop != null) {
    for (const [key, value] of [
      ['Average views', c.mean],
      ['Excluding the top video', c.withoutTop],
    ] as const) {
      const row = el('div', '', 'view-row')
      const bar = el('div', '', 'view-track')
      bar.setAttribute('aria-hidden', 'true')
      const fill = el('span')
      fill.style.width = (c.mean ? (100 * value) / c.mean : 0) + '%'
      bar.append(fill)
      row.append(el('span', key), bar, el('strong', avg(value)))
      comparisonBox.append(row)
    }
    const top = c.ranked[0]
    const note = el('p')
    note.append(
      'Removed one video with ' + viewCount(top.views) + ' views · ',
      link(top.video.title + ' ↗', videoURL(top.video.id)),
    )
    comparisonBox.append(note)
  } else
    comparisonBox.append(
      el('p', 'At least two public counts in this date range are needed to remove one video.'),
    )
  const omitted = [
    r.early && r.early + ' under 7 days',
    r.old && r.old + ' over 90 days',
    r.missing && r.missing + ' without a view count',
    r.undated && r.undated + ' without a usable date',
  ].filter(Boolean)
  if (omitted.length)
    comparisonBox.append(el('p', 'Excluded from this comparison · ' + omitted.join(', ') + '.'))
  comparisonBox.append(
    el(
      'small',
      'We use publication dates to skip very new and old uploads. Views are totals to date. Videos differ in age and length. Averages are rounded.',
    ),
  )
  const rules = el('details')
  rules.append(
    el('summary', 'How we choose a trial suggestion'),
    el(
      'p',
      'We compare at least five uploads with counts, published 7–90 days before this check. We flag a single hit when it has more than half of all comparison views. If at least half the videos have one view or fewer, there is little evidence to work with.',
    ),
    el(
      'p',
      'Otherwise we suggest a small experiment. We flag mixed lengths when a video of 90 seconds or less appears alongside one of 10 minutes or longer. Multiple promotion declarations prompt a reminder to budget without a sponsor. These are our editorial guidelines. YouTube does not assess your idea here.',
    ),
  )
  section.append(comparisonBox, rules)
  return section
}
function study(r: Review) {
  const section = el('section', '', 'study')
  const c = r.comparison
  const picks = (c ?? r.all)?.ranked.filter((row) => row.views > 0).slice(0, 3) ?? []
  if (picks.length) {
    section.append(
      el('h3', 'Videos to study'),
      el(
        'p',
        c
          ? 'Most viewed among the uploads aged 7–90 days.'
          : 'Most viewed in the sample. These fall outside the comparison.',
      ),
    )
    const prompts = [
      'Watch the opening. How soon does it deliver what the title promises?',
      'Does this video deliver a similar payoff in a different way?',
      'What could you recreate with your own materials?',
    ]
    picks.forEach(({ video: v, views }, i) => {
      const row = el('div', '', 'study-row')
      const copy = el('div')
      copy.append(
        link(v.title + ' ↗', videoURL(v.id)),
        el('small', date(v.date) + ' · ' + duration(v.duration) + ' · ' + viewCount(views) + ' views'),
        el('p', prompts[i]),
      )
      row.append(el('span', String(i + 1)), copy)
      section.append(row)
    })
  }
  const plan = el('div', '', 'pilot')
  plan.append(el('h3', 'What to try next'))
  const list = el('ol')
  const key = picks[0]?.video
  const length = seconds(key?.duration)
  const brief = length != null && length <= 90
  const action = brief
    ? 'The most viewed example runs ' +
      clock(length) +
      '. Try a brief original clip. Open with the payoff, then show how it happened.'
    : 'Outline one original story. Show the outcome first, then walk through the key moments using your own material.'
  const lines =
    r.decision === 'limited' || r.decision === 'quiet' || r.decision === 'sparse'
      ? [
          r.early
            ? 'Check the newest uploads again once they are a week old.'
            : 'Find another active channel with several recent uploads on this subject.',
          'Write down a viewer question that appears in several titles. Test one original answer with equipment you already own.',
          'Wait for more examples before paying for production.',
        ]
      : [
          r.decision === 'concentrated'
            ? picks.length > 1
              ? 'Compare the two most viewed videos. If the first depends on an unusual event, test the second idea instead.'
              : 'Find a second example of the same idea before you commit to it.'
            : action,
          (r.decision === 'concentrated' ? action + ' ' : '') +
            'Try three original videos on the same topic. Vary the opening and keep the length and budget similar.',
          'Compare each video’s first seven days with your usual first week. If fewer than two beat that baseline, revise the opening before spending more. With no baseline, use this batch to establish one.',
        ]
  for (const line of lines) list.append(el('li', line))
  plan.append(list)
  if (c?.varied)
    plan.append(
      el(
        'p',
        'Compare your trial only with videos of a similar length. Keep short clips and longer productions separate.',
      ),
    )
  if (r.paid.length)
    plan.append(
      el(
        'p',
        'Open a declared promotion above and note where the product fits the story. Budget for zero sponsor income until you have a deal.',
      ),
    )
  section.append(plan)
  return section
}
function draw(data: Report) {
  const c = data.channel,
    v = data.target
  const r = review(data)
  const retrieved =
    date(data.timestamp) + ' · ' + new Date(data.timestamp).toISOString().slice(11, 16) + ' UTC'
  start((v ? 'Video' : 'Channel') + ' report · YouTube Data API · ' + retrieved, v?.title ?? c.name)
  const channelURL = 'https://www.youtube.com/channel/' + encodeURIComponent(c.id)
  const head = el('div', '', 'channel')
  head.append(
    image(c.thumb),
    link(v ? c.name + ' ↗' : 'Open channel on YouTube ↗', channelURL),
    el('small', count(c.subs) + ' subscribers'),
  )
  report.append(head, takeaway(r), disclosures(r, v), dataSource(v ? videoURL(v.id) : channelURL, !!v))
  if (v) report.append(el('h3', 'Selected video'), video(v, true))
  report.append(comparison(r), study(r))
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
  const owner = el('p', '', 'owner')
  owner.append(link('My channel · Open Studio → Earn ↗', studio), link('Check eligibility →', path(1)))
  report.append(info, owner, el('h3', 'Recent public uploads'))
  const uploadsSource = el('p', '', 'uploads-source')
  uploadsSource.append(
    link('View channel on YouTube ↗', channelURL),
    ' · Up to 20 public uploads from the YouTube Data API. Missing counts are excluded.',
  )
  report.append(uploadsSource)
  if (!r.videos.length) report.append(el('p', 'No public uploads were returned.'))
  for (const item of r.videos) report.append(video(item))
  reveal()
}
sample.onclick = () => {
  issue.hidden = true
  start('Sample report · Research example · December 31, 2026', 'Design with Canva')
  report.append(
    el(
      'p',
      'This is an editorial example using two YouTube videos reviewed in December 2026. The links below open the originals on YouTube. Run a live check for current data.',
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
  report.append(
    list,
    el('h3', 'What to try next'),
    el(
      'p',
      'Two disclosures alone cannot establish demand. Try one original tutorial using a tool you already have. Show the finished design first, then teach one technique. Compare its first week with your other lessons before buying software.',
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
    draw(result)
  } catch {
    if (!controller.signal.aborted)
      error('Unable to reach the checker. Check your connection and try again.')
  } finally {
    activeCheck = undefined
    busy(false)
  }
}
