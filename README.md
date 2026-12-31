# ChannelScope

English creator tools built with Astro and TypeScript. Cloudflare Workers serves static assets and the public YouTube Data API v3 bridge. No database, OAuth, ad trackers or private income inference.

## Run locally

Use Node 24. Run `npm ci`, then `npm run dev`. Put a restricted YouTube Data API v3 key in `.env` as `YOUTUBE_API_KEY` for Astro development. Use `.dev.vars` for local Wrangler. These files are ignored. Do not use a PUBLIC_ prefix. Only the server calls Google. Without a key, the checker returns an explicit 503. The editorial sample, calculators and guides still work.

Run `npm run verify` for type checks, unit tests, a static build and SEO validation. Start the built Worker with `npm run preview`. Run `npm run test:browser` in another terminal. Install Chromium with `npx playwright install chromium` if necessary, or set `CHROME_BIN`. Simulated API responses are test-only.

## Publish

Use an existing Cloudflare account and enable its workers.dev subdomain. The Worker name is `channelscope` in wrangler.jsonc. Use a different unused name if that name already belongs to another service on the account. A custom domain requires separate DNS and Worker route configuration. Use the actual public HTTPS origin without a path, query string or fragment.

In the GitHub repository, open **Settings → Secrets and variables → Actions**.

| Type | Name | Purpose |
| --- | --- | --- |
| Variable | SITE_URL | Canonical origin, for example https://channelscope.YOUR-SUBDOMAIN.workers.dev with your real subdomain |
| Secret | CLOUDFLARE_ACCOUNT_ID | Target account |
| Secret | CLOUDFLARE_API_TOKEN | Cloudflare Worker deployment token scoped to that account |
| Secret | YOUTUBE_API_KEY | A Google project key restricted to YouTube Data API v3, for server use |

Push to main or run the workflow from the Actions tab. Verification runs on PRs. Publishing skips when configuration is absent. The workflow uploads the YouTube key as a Worker secret, then verifies all seven primary pages and two real lookups. A smoke-test failure after publishing needs investigation and may require a rollback via Cloudflare. Check the public domain, register the verified site in Search Console and Bing Webmaster Tools and submit /sitemap.xml once you have access.

For direct deployment, set SITE_URL during the build, authenticate Wrangler, set the Worker secret and run `npx wrangler deploy`. Verify with `node tests/smoke.mjs` using the same SITE_URL. Builds without SITE_URL default to localhost and noindex. Never use that output for production.

## Content and data

TDH and permanent paths live in src/lib/pages.ts. Only change published metadata after reviewing search data and obtaining approval. The SEO audit counts article text including headings and tables, excluding the shared source box, navigation and templates. Density equals exact phrase occurrences times words in the phrase divided by article words. Search rankings are not guaranteed.

The public checker reads channels.list, playlistItems.list and videos.list. Public reports expire from the edge cache after ten minutes. Per-location limits allow 15 requests per IP address per minute. Monitor both API and Cloudflare quotas. There is no paid quota upgrade configured. Keep credentials and full user queries out of logs. Review YouTube API policies and the privacy contact before release.

Rule cutover is implemented in src/lib/rules.ts with the application date in UTC. Review the [official transition details](https://support.google.com/youtube/answer/12843009?hl=en) and [announcement](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/) when the rules change. The dated editorial example references the prior review of public disclosures. It is separate from live results.
