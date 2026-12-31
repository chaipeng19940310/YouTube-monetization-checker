import { parse, type Target, type Report, type Video } from '../src/lib/youtube.ts'
import { privacyVersion } from '../src/lib/site.ts'
type Config = { YOUTUBE_API_KEY?: string }
type ApiItem = {
  id: string
  snippet: {
    title: string
    publishedAt: string
    channelId: string
    description: string
    country?: string
    thumbnails?: Record<string, { url: string }>
    tags?: string[]
  }
  contentDetails?: {
    relatedPlaylists?: { uploads?: string }
    videoId?: string
    duration?: string
    regionRestriction?: Video['regions']
  }
  statistics?: {
    viewCount?: string
    subscriberCount?: string
    hiddenSubscriberCount?: boolean
    videoCount?: string
    likeCount?: string
    commentCount?: string
  }
  paidProductPlacementDetails?: { hasPaidProductPlacement?: boolean }
}
class LookupError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
const thumb = (v: ApiItem) => v.snippet.thumbnails?.medium?.url ?? v.snippet.thumbnails?.default?.url
function video(v: ApiItem): Video {
  return {
    id: v.id,
    title: v.snippet.title,
    thumb: thumb(v),
    date: v.snippet.publishedAt,
    description: v.snippet.description,
    tags: v.snippet.tags,
    views: v.statistics?.viewCount,
    likes: v.statistics?.likeCount,
    comments: v.statistics?.commentCount,
    duration: v.contentDetails?.duration,
    regions: v.contentDetails?.regionRestriction,
    paid: v.paidProductPlacementDetails?.hasPaidProductPlacement,
  }
}
export async function lookup(t: Target, key: string, send: typeof fetch = fetch): Promise<Report> {
  const signal = AbortSignal.timeout(15000)
  async function list(resource: string, part: string, params: Record<string, string>) {
    const url = new URL('https://www.googleapis.com/youtube/v3/' + resource)
    url.search = new URLSearchParams({ part, ...params }).toString()
    // Our Workers compatibility date supports manual redirects. Reject 3xx below
    // so the API key can never follow a redirect to a different host.
    const response = await send(url, { headers: { 'X-Goog-Api-Key': key }, signal, redirect: 'manual' })
    if (!response.ok) {
      if (response.status === 403 || response.status === 429)
        throw new LookupError(503, 'YouTube data access is temporarily limited. Please try again later.')
      if (response.status === 404) return []
      throw new LookupError(502, 'YouTube could not complete this lookup. Please retry.')
    }
    const data = (await response.json()) as { items?: ApiItem[]; pageInfo?: { totalResults?: number } }
    if (Array.isArray(data.items)) return data.items
    if (data.pageInfo?.totalResults === 0) return []
    throw new LookupError(502, 'YouTube returned an incomplete response. Please retry.')
  }
  const getVideos = (ids: string[]) =>
    list('videos', 'snippet,contentDetails,statistics,paidProductPlacementDetails', { id: ids.join(',') })
  const selected = t.kind === 'video' ? (await getVideos([t.id]))[0] : undefined
  if (t.kind === 'video' && !selected)
    throw new LookupError(404, 'No public video found. Check the link or try another video.')
  const param = t.kind === 'handle' ? 'forHandle' : t.kind === 'user' ? 'forUsername' : 'id'
  const [c] = await list('channels', 'snippet,statistics,contentDetails', {
    [param]: selected?.snippet.channelId ?? t.id,
  })
  if (!c) throw new LookupError(404, 'Channel not found. Check the handle or use a public channel URL.')
  const listId = c.contentDetails?.relatedPlaylists?.uploads
  const entries = listId
    ? await list('playlistItems', 'contentDetails', { playlistId: listId, maxResults: '20' })
    : []
  const ids = entries.map((i) => i.contentDetails?.videoId).filter((id): id is string => !!id)
  // Reuse the selected video's snapshot when it is also a recent upload.
  const remaining = ids.filter((id) => id !== selected?.id)
  const recent = remaining.length ? await getVideos(remaining) : []
  const map = new Map(recent.map((v) => [v.id, v]))
  if (selected) map.set(selected.id, selected)
  const stats = c.statistics
  return {
    timestamp: new Date().toISOString(),
    channel: {
      id: c.id,
      name: c.snippet.title,
      thumb: thumb(c),
      description: c.snippet.description,
      date: c.snippet.publishedAt,
      country: c.snippet.country,
      subs: stats?.hiddenSubscriberCount ? undefined : stats?.subscriberCount,
      views: stats?.viewCount,
      count: stats?.videoCount,
    },
    target: selected ? video(selected) : undefined,
    uploads: ids.flatMap((id) => {
      const item = map.get(id)
      return item ? [video(item)] : []
    }),
  }
}
export const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  })
export async function check(
  req: Request,
  env: Config,
  edge?: { cache: Cache; wait: (p: Promise<unknown>) => void },
) {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  if (req.headers.get('sec-fetch-site') === 'cross-site')
    return json({ error: 'Open the checker to submit a link.' }, 403)
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'Expected JSON.' }, 415)
  if (Number(req.headers.get('content-length')) > 4096) return json({ error: 'Link too long.' }, 413)
  const data = (await req.json().catch(() => null)) as {
    query?: unknown
    acceptedPolicy?: unknown
  } | null
  const t = typeof data?.query === 'string' ? parse(data.query) : null
  if (!t) return json({ error: 'Enter a YouTube channel or video URL, channel ID, or @handle.' }, 400)
  if (data?.acceptedPolicy !== privacyVersion)
    return json(
      { error: 'Reload the checker and agree to the current Privacy Policy before checking.' },
      403,
    )
  if (!env.YOUTUBE_API_KEY)
    return json(
      {
        error:
          'Live checks are unavailable because the server has no YouTube API key. You can still view the sample report.',
      },
      503,
    )
  try {
    const cacheKey = new URL('/_reports/v2/' + t.kind + '/' + encodeURIComponent(t.id), req.url).href
    const hit = await edge?.cache.match(cacheKey)
    if (hit) return json(await hit.json())
    const report = await lookup(t, env.YOUTUBE_API_KEY)
    if (edge)
      edge.wait(
        edge.cache.put(
          cacheKey,
          Response.json(report, { headers: { 'Cache-Control': 'public, max-age=600' } }),
        ),
      )
    return json(report)
  } catch (err) {
    if (err instanceof LookupError) return json({ error: err.message }, err.status)
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'))
      return json({ error: 'YouTube did not respond in time. Retry in a moment.' }, 504)
    return json({ error: 'The lookup failed. Please try again in a moment.' }, 502)
  }
}
