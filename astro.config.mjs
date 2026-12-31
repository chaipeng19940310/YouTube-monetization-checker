import { defineConfig } from 'astro/config'
import { appendFile } from 'node:fs/promises'
import { loadEnv } from 'vite'
import { siteOrigin } from './src/lib/site.ts'
const { SITE_URL, YOUTUBE_API_KEY } = loadEnv(process.env.NODE_ENV || 'production', process.cwd(), '')
if (SITE_URL) {
  const origin = new URL(SITE_URL)
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/')
    throw new Error('SITE_URL must be the public HTTPS origin.')
}
export default defineConfig({
  site: SITE_URL || siteOrigin,
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [
    {
      name: 'preview-build-revision',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const sha = process.env.WORKERS_CI_COMMIT_SHA
          if (!SITE_URL && /^[a-f0-9]{40}$/.test(sha ?? '')) {
            await appendFile(new URL('_headers', dir), `\n/\n  X-Build-Revision: ${sha.slice(0, 12)}\n`)
          }
        },
      },
    },
    {
      name: 'local-checker',
      hooks: {
        'astro:server:setup': ({ server }) => {
          server.middlewares.use('/api/check', async (req, res) => {
            const { check } = await server.ssrLoadModule('/worker/check.ts')
            const body = []
            for await (const chunk of req) {
              body.push(chunk)
              if (Buffer.concat(body).length > 4096) {
                res.writeHead(413)
                res.end()
                return
              }
            }
            const result = await check(
              new Request('http://localhost/api/check', {
                method: req.method,
                headers: req.headers,
                body: req.method === 'POST' ? Buffer.concat(body) : undefined,
              }),
              { YOUTUBE_API_KEY },
            )
            res.writeHead(result.status, Object.fromEntries(result.headers))
            res.end(await result.text())
          })
        },
      },
    },
  ],
})
