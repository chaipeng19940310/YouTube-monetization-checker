import { check, json } from './check.ts'
interface Env {
  ASSETS: Fetcher
  YOUTUBE_API_KEY?: string
  CHECKS: RateLimit
}
export default {
  async fetch(req, env, ctx) {
    if (new URL(req.url).pathname !== '/api/check') return env.ASSETS.fetch(req)
    const key = req.headers.get('CF-Connecting-IP') ?? 'local'
    if (!(await env.CHECKS.limit({ key })).success)
      return json({ error: 'Too many checks. Try again in one minute.' }, 429)
    return check(req, env, { cache: caches.default, wait: (p) => ctx.waitUntil(p) })
  },
} satisfies ExportedHandler<Env>
