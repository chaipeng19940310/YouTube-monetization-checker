import type { Report, Video } from './youtube.ts'

type Row = { video: Video; views: number }
const minExamples = 5
const day = 86400000

export function seconds(value?: string) {
  const m = value?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/)
  if (!m) return
  const [, d, h, min, sec] = m.map((x) => Number(x || 0))
  return d * 86400 + h * 3600 + min * 60 + sec || undefined
}

function summarize(rows: Row[]) {
  if (!rows.length) return
  const ranked = [...rows].sort((a, b) => b.views - a.views)
  const total = ranked.reduce((sum, row) => sum + row.views, 0)
  const others = total - ranked[0].views
  const lengths = rows
    .map(({ video }) => seconds(video.duration))
    .filter((length): length is number => length != null)
  const shortest = Math.min(...lengths)
  const longest = Math.max(...lengths)
  return {
    ranked,
    // Duration alone does not identify a Short. Flag broad differences for the reader.
    varied: shortest <= 90 && longest >= 600,
    shortest,
    longest,
    aboveMean: rows.filter((row) => row.views >= total / rows.length).length,
    total,
    mean: total / rows.length,
    withoutTop: rows.length > 1 ? others / (rows.length - 1) : undefined,
    oneDominates: ranked[0].views > others,
    aboveOne: ranked.filter((row) => row.views > 1).length,
  }
}

// Only arithmetic and ordering within one channel. Use the report time so cached
// results never change groups just because the browser has a different clock.
export function review({ uploads, timestamp }: Pick<Report, 'uploads' | 'timestamp'>) {
  const videos = [...new Map(uploads.map((v) => [v.id, v])).values()].slice(0, 20)
  const paid = videos.filter((v) => v.paid === true)
  const unknown = videos.filter((v) => v.paid == null).length
  const now = Date.parse(timestamp)
  const rows: Row[] = [],
    mature: Row[] = []
  let early = 0,
    old = 0,
    undated = 0
  for (const video of videos) {
    if (!/^\d+$/.test(video.views ?? '') || !Number.isSafeInteger(Number(video.views))) continue
    const row = { video, views: Number(video.views) }
    rows.push(row)
    const age = (now - Date.parse(video.date)) / day
    if (!Number.isFinite(age) || age < 0) undated++
    else if (age < 7) early++
    else if (age > 90) old++
    else mature.push(row)
  }
  const all = summarize(rows),
    comparison = summarize(mature)
  const n = mature.length
  const decision =
    n < minExamples
      ? 'limited'
      : !comparison?.total
        ? 'quiet'
        : comparison.oneDominates
          ? 'concentrated'
          : comparison.aboveOne <= n / 2
            ? 'sparse'
            : 'pilot'
  return {
    videos,
    paid,
    unknown,
    all,
    comparison,
    decision,
    early,
    old,
    undated,
    missing: videos.length - rows.length,
    minExamples,
  }
}
export type Review = ReturnType<typeof review>
