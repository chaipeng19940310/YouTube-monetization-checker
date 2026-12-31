# YT Monetization Checker

English creator tools built with Astro and TypeScript. Cloudflare Workers serves static assets and the public YouTube Data API v3 bridge. No database, OAuth, ad trackers or private income inference.

## Run locally

Use Node 24. Run `npm ci`, then `npm run dev`. Put a restricted YouTube Data API v3 key in `.env` as `YOUTUBE_API_KEY` for Astro development. Use `.dev.vars` for local Wrangler. These files are ignored. Do not use a PUBLIC_ prefix. Only the server calls Google. Without a key, the checker returns an explicit 503. The editorial sample, calculators and guides still work.

Run `npm run verify` for type checks, unit tests, a static build and SEO validation. Start the built Worker with `npm run preview`. Run `npm run test:browser` in another terminal. Install Chromium with `npx playwright install chromium` if necessary, or set `CHROME_BIN`. Simulated API responses are test-only.

## Automatic deployment to the existing test Worker

In Cloudflare, select the existing `yt-monetization-checker` Worker under **Workers & Pages → Settings → Builds → Connect**. Authorize only this GitHub repository. Choose `main` as the production branch, the repository root as the build directory, `npm run verify` as the build command, and `npx wrangler deploy` as the deploy command. Use Node 24.13 or newer. Disable other branch deployments unless you need them.

Keep `YOUTUBE_API_KEY` in the Worker's **Settings → Variables and Secrets** as a runtime Secret. Workers Builds does not need a copy in its build environment. While testing, leave `SITE_URL` unset so that the HTML includes `noindex`. Anyone with the link can still reach the Worker unless you enable Cloudflare Access.

Check the deployed commit under **Deployments** after a push. GitHub verification and Cloudflare Builds run independently. A green GitHub check alone does not prove deployment. Use only one publisher for this Worker. When using Workers Builds, leave GitHub deployment secrets unset.

## Publish to the custom domain

The intended origin is https://ytmonetizationchecker.org. The Worker name is `yt-monetization-checker`. After registering the domain, connect the zone to Cloudflare and bind the apex hostname to the Worker under **Settings → Domains & Routes → Custom Domain**. Verify DNS and HTTPS before running the production smoke test. Setting the canonical URL alone does not configure DNS.

The [YouTube API branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines#requirements) explicitly restrict “YT” in an app name. Resolve the branding conflict before launching with the API. The display name and default origin live in `src/lib/site.ts`. Refresh `public/social.png` after a name change.

With Workers Builds, set the production `SITE_URL` as a **build** variable only when the HTTPS domain is ready. Trigger a new build to update the canonical URLs and indexing directives.

### Alternative publisher for production only

If using GitHub Actions for deployment instead of Workers Builds, disconnect the Workers Builds trigger first. In the GitHub repository, open **Settings → Secrets and variables → Actions**.

| Type | Name | Purpose |
| --- | --- | --- |
| Variable | SITE_URL | Public HTTPS origin, `https://ytmonetizationchecker.org` |
| Secret | CLOUDFLARE_ACCOUNT_ID | Target account |
| Secret | CLOUDFLARE_API_TOKEN | Cloudflare Worker deployment token scoped to that account |
| Secret | YOUTUBE_API_KEY | A Google project key restricted to YouTube Data API v3, for server use |

Push to main or run the workflow from the Actions tab. Verification runs on PRs. Publishing skips when configuration is absent. The workflow uploads the YouTube key as a Worker secret, then verifies all seven primary pages and two real lookups. A smoke-test failure after publishing needs investigation and may require a rollback via Cloudflare. Check the public domain, register the verified site in Search Console and Bing Webmaster Tools and submit /sitemap.xml once you have access.

For direct deployment, set SITE_URL during the build, authenticate Wrangler, set the Worker secret and run `npx wrangler deploy`. Verify with `node tests/smoke.mjs` using the same SITE_URL. Builds without SITE_URL use the planned canonical origin and include noindex. Never use that output for production.

## Content and data

TDH and permanent paths live in src/lib/pages.ts. Only change published metadata after reviewing search data and obtaining approval. The SEO audit counts article text including headings and tables, excluding the shared source box, navigation and templates. Density equals exact phrase occurrences times words in the phrase divided by article words. Search rankings are not guaranteed.

The public checker reads channels.list, playlistItems.list and videos.list. Public reports expire from the edge cache after ten minutes. Per-location limits allow 15 requests per IP address per minute. Monitor both API and Cloudflare quotas. There is no paid quota upgrade configured. Keep credentials and full user queries out of logs. Review YouTube API policies and the privacy contact before release.

Rule cutover is implemented in src/lib/rules.ts with the application date in UTC. Review the [official transition details](https://support.google.com/youtube/answer/12843009?hl=en) and [announcement](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/) when the rules change. The dated editorial example references the prior review of public disclosures. It is separate from live results.
