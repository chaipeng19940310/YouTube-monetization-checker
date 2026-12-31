# YT Monetization Checker

English creator tools built with Astro and TypeScript. Cloudflare Workers serves static assets and the public YouTube Data API v3 bridge. No database, OAuth, ad trackers or private income inference.

## Run locally

Use Node 24. Run `npm ci`, then `npm run dev`. Put a restricted YouTube Data API v3 key in `.env` as `YOUTUBE_API_KEY` for Astro development. Use `.dev.vars` for local Wrangler. These files are ignored. Do not use a PUBLIC_ prefix. Only the server calls Google. Without a key, the checker returns an explicit 503. The editorial sample, calculators and guides still work.

Run `npm run verify` for type checks, unit tests, a static build and SEO validation. Start the built Worker with `npm run preview`. Run `npm run test:browser` in another terminal. Install Chromium with `npx playwright install chromium` if necessary, or set `CHROME_BIN`. Simulated API responses are test-only.

## Automatic deployment to the existing test Worker

The GitHub Actions workflow runs verification on pull requests and pushes to `main`. Only verified commits on `main` can deploy. Use one publisher per Worker. If a Cloudflare Workers Builds trigger is already connected to this repository, disconnect it before enabling this workflow.

1. Keep `YOUTUBE_API_KEY` in the existing `yt-monetization-checker` Worker's **Settings → Variables and Secrets** as a runtime Secret. Wrangler checks for it on deploy. Do not put the YouTube key in GitHub.
2. Create a [Cloudflare deployment token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) with Workers Scripts edit access for the target account. Use a dedicated token and restrict its scope to that account.
3. In GitHub under **Settings → Secrets and variables → Actions**, save `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as repository secrets. Leave the repository variable `SITE_URL` unset while testing. Test builds include `noindex` and use the planned canonical domain. Anyone with the workers.dev URL can access them.
4. Push to `main` or run the workflow manually on `main`. Check the deployment and live verification steps in Actions. Confirm the commit SHA under Cloudflare **Deployments**.

If both secrets are absent, push checks run without publishing. Incomplete credentials or a manual main run without credentials fail the settings check. After a deployment, the workflow checks seven live pages, their indexing directives and real YouTube channel and video lookups. A failed live check occurs after publication. Investigate and roll back through Cloudflare if necessary.

## Publish to the custom domain

The intended origin is https://ytmonetizationchecker.org. The Worker name is `yt-monetization-checker`. After registering the domain, connect the zone to Cloudflare and bind the apex hostname to the Worker under **Settings → Domains & Routes → Custom Domain**. Verify DNS and HTTPS before running the production smoke test. Setting the canonical URL alone does not configure DNS.

The [YouTube API branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines#requirements) explicitly restrict “YT” in an app name. Resolve the branding conflict before launching with the API. The display name and default origin live in `src/lib/site.ts`. Refresh `public/social.png` after a name change.

When the custom domain is ready, set the GitHub Actions repository variable `SITE_URL` to the public HTTPS origin and deploy again. Check the public site, register it in Search Console and Bing Webmaster Tools and submit /sitemap.xml.

For a manual release, use the same `SITE_URL` during the build and when running `node tests/smoke.mjs`. For a manual test deployment, leave it unset, run `WRANGLER_OUTPUT_FILE_PATH=/tmp/deploy.jsonl npx wrangler deploy --keep-vars`, then run `node tests/smoke.mjs /tmp/deploy.jsonl`.

## Content and data

TDH and permanent paths live in src/lib/pages.ts. Only change published metadata after reviewing search data and obtaining approval. The SEO audit counts article text including headings and tables, excluding the shared source box, navigation and templates. Density equals exact phrase occurrences times words in the phrase divided by article words. Search rankings are not guaranteed.

The public checker reads channels.list, playlistItems.list and videos.list. Public reports expire from the edge cache after ten minutes. Per-location limits allow 15 requests per IP address per minute. Monitor both API and Cloudflare quotas. There is no paid quota upgrade configured. Keep credentials and full user queries out of logs. Review YouTube API policies and the privacy contact before release.

Rule cutover is implemented in src/lib/rules.ts with the application date in UTC. Review the [official transition details](https://support.google.com/youtube/answer/12843009?hl=en) and [announcement](https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/) when the rules change. The dated editorial example references the prior review of public disclosures. It is separate from live results.
