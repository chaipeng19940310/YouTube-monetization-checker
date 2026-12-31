export type Target = { kind: 'video' | 'channel' | 'handle' | 'user'; id: string }
const video = /^[\w-]{11}$/,
  channel = /^UC[\w-]{22}$/
const handle = /^@[\p{L}\p{N}\p{M}._·-]{1,60}$/u
export function parse(raw: string): Target | null {
  const text = raw.trim()
  if (!text || text.length > 1000) return null
  if (channel.test(text)) return { kind: 'channel', id: text }
  if (handle.test(text)) return { kind: 'handle', id: text }
  if (video.test(text)) return { kind: 'video', id: text }
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text)
    const domain = url.hostname.toLowerCase()
    if (
      url.username ||
      url.password ||
      url.port ||
      !/^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(domain)
    )
      return null
    const [page, id] = url.pathname.split('/').slice(1).map(decodeURIComponent)
    if (['youtu.be', 'www.youtu.be'].includes(domain))
      return video.test(page) ? { kind: 'video', id: page } : null
    if (handle.test(page)) return { kind: 'handle', id: page }
    if (page === 'channel' && channel.test(id)) return { kind: 'channel', id }
    if (page === 'user' && id && /^[\w.-]{1,64}$/.test(id)) return { kind: 'user', id }
    const candidate =
      page === 'watch'
        ? url.searchParams.get('v')
        : ['shorts', 'live', 'embed'].includes(page)
          ? id
          : null
    if (candidate && video.test(candidate)) return { kind: 'video', id: candidate }
  } catch {}
  return null
}
export type Video = {
  id: string
  title: string
  date: string
  thumb?: string
  description: string
  views?: string
  likes?: string
  comments?: string
  duration?: string
  tags?: string[]
  regions?: { allowed?: string[]; blocked?: string[] }
  paid?: boolean
}
export type Report = {
  timestamp: string
  channel: {
    id: string
    name: string
    thumb?: string
    date: string
    country?: string
    subs?: string
    views?: string
    count?: string
    description: string
  }
  target?: Video
  uploads: Video[]
}
