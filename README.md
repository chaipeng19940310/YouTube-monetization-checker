# Monetization Checker

English creator tools built with Astro and TypeScript. Cloudflare Workers serves static assets and the public YouTube Data API v3 bridge. No database, OAuth, ad trackers or private income inference.

## Run locally

Use Node 24. Run `npm ci`, then `npm run dev`. Put a restricted YouTube Data API v3 key in `.env` as `YOUTUBE_API_KEY` for Astro development. Use `.dev.vars` for local Wrangler. These files are ignored. Do not use a PUBLIC_ prefix. Only the server calls Google. Without a key, the checker returns an explicit 503. The editorial sample, calculators and guides still work.

Run `npm run verify` for type checks, unit tests, a static build and SEO validation. Start the built Worker with `npm run preview`. Run `npm run test:browser` in another terminal. Install Chromium with `npx playwright install chromium` if necessary, or set `CHROME_BIN`. Simulated API responses are test-only.

## Automatic deployment to the existing test Worker

Cloudflare Workers Builds publishes pushes to `main` for the existing `yt-monetization-checker` Worker. Use the repository root, Node 24.13 or newer, `npm run verify` and `npx wrangler deploy --keep-vars`. Leave preview branch builds off and keep `YOUTUBE_API_KEY` in the Worker's runtime secrets. The test build leaves `SITE_URL` unset and includes `noindex`. Anyone with the workers.dev URL can still access it.

GitHub Actions independently checks pull requests and pushes, including browser tests. Leave the GitHub deployment secrets unset while Workers Builds is connected to avoid a second publisher. Check the Cloudflare build result for the same commit. A successful GitHub test run alone does not confirm deployment.

To verify the published test build, set `PREVIEW_URL` to the Worker's HTTPS origin, then run `EXPECTED_REVISION=$(git rev-parse HEAD) node tests/smoke.mjs`. This checks the homepage revision header, seven pages, their indexing policy and public channel and video lookups. Set `SHORTS_VIDEO_ID` to a public Short's 11-character ID to include a Shorts lookup. The preview header contains the first 12 characters of the commit ID supplied by Workers Builds.

## Publish to the custom domain

The intended origin is https://ytmonetizationchecker.org. The Worker name is `yt-monetization-checker`. After registering the domain, connect the zone to Cloudflare and bind the apex hostname to the Worker under **Settings → Domains & Routes → Custom Domain**. Verify DNS and HTTPS before running the production smoke test. Setting the canonical URL alone does not configure DNS.

The display name and default origin live in `src/lib/site.ts`. Keep the brand distinct from the homepage title and the Worker identifier. Refresh `public/social.png` after a name change. The two “Developed with YouTube” PNGs and the small red 14px icon are unmodified files from the [YouTube API branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines#downloads). Use the light artwork on dark backgrounds and vice versa.

When the custom domain is ready, set the Workers Builds build variable `SITE_URL` to the public HTTPS origin and deploy again. Check the public site, register it in Search Console and Bing Webmaster Tools and submit /sitemap.xml.

For a manual release, use the same `SITE_URL` during the build and when running `node tests/smoke.mjs`. For a manual test deployment, leave it unset, run `WRANGLER_OUTPUT_FILE_PATH=/tmp/deploy.jsonl npx wrangler deploy --keep-vars`, then run `node tests/smoke.mjs /tmp/deploy.jsonl`.

## Content and data

Before a live check the browser requests explicit agreement and saves only the policy version for this choice. Reset it on /privacy/. The Worker checks the version sent with each lookup before reading a cached report or contacting YouTube. This is a client declaration, not authentication. Update `privacyVersion` in `src/lib/site.ts` and the displayed policy date together when data use changes.

TDH and permanent paths live in src/lib/pages.ts. Only change published metadata after reviewing search data and obtaining approval. The SEO audit counts article text including headings and tables, excluding the shared source box, navigation and templates. Density equals exact phrase occurrences times words in the phrase divided by article words. Search rankings are not guaranteed.

The public checker reads channels.list, playlistItems.list and videos.list. Public reports expire from the edge cache after ten minutes. Per-location limits allow 15 requests per IP address per minute. Monitor both API and Cloudflare quotas. There is no paid quota upgrade configured. Keep credentials and full user queries out of logs. Review YouTube API policies and the privacy contact before release.

Rule cutover is implemented in src/lib/rules.ts with the application date in UTC. Review the [official transition details](https://support.google.com/youtube/answer/12843009?hl=en) and [announcement](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/) when the rules change. The dated editorial example references the prior review of public disclosures. It is separate from live results.
