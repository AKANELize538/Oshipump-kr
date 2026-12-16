# OshiPump: Korean VTuber Market

**100% Virtual Paper-Trading Simulation · No real crypto, tokens, or real money**

OshiPump is an independent fan dashboard that combines public Korean VTuber activity with a fictional exchange interface. Start with 1,000 VP, switch between creator tickers, inspect simulated price/market-cap charts, and try paper buys and sells. There is no wallet, blockchain, token issuance, order book, cash value, user account, or prize. Creator names and upload titles link to their original source and imply no affiliation.

## Quick start

Requirements: Node.js **24.x** and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No environment variables, credentials, or external services are required to use Demo Mode. For a production check, use `npm run build` followed by `npm start`. Run `npm test` for the Vitest suite.

## Architecture and data

- **App:** Next.js App Router, TypeScript, Tailwind CSS 4, React, Lucide icons, and a custom keyboard-accessible SVG area chart. The English interface displays UTF-8 channel and video titles.
- **`GET /api/sources?ids=UC…,UC…`:** Accepts up to 15 IDs from the verified Korean creator catalog. The server reads YouTube's public [Atom feeds](https://developers.google.com/youtube/data/guides/push_notifications), not the quota-based YouTube Data API. No YouTube API key is needed. The same route adds verified, public recent activity from linked CHZZK, SOOP and CIME channels. It parses the newest public upload titles and timestamps, builds official YouTube watch links and thumbnail URLs from validated video IDs, and rejects malformed XML, external entities, and mismatched channels. Responses identify each feed as live, cached, or illustrative demo.
- **Caching:** Next.js revalidates successful upstream fetches on a ten-minute window. The server caps per-instance memory, deduplicates overlapping fetches and serves its last good data when available; a cold start can use a bundled, dated snapshot of the verified Korean YouTube feeds for up to seven days. Otherwise it returns labeled illustrative items. The browser refreshes every five minutes while open, with a manual refresh option. In-memory fallback across Vercel invocations is best-effort, not a database.
- **Watchlist:** The eight featured creators are Tabi, Lize, Hina, Mashiro, Jururu, VIichan, Ruvi of HANAVI, and SCOSHISM. Alongside the curated `lib/catalog-kr.json` directory, `lib/catalog-auto.json` bundles 300+ verified Korean VTubers discovered across CHZZK, SOOP, CIME, and YouTube. Filter by platform, affiliation, or debut status, search by name/ticker/team, and star entries to keep a local watchlist.
- **Auto-Discovery & New Debut Radar:** `GET /api/discover` scans public CHZZK, SOOP, CIME, and YouTube endpoints for active and newly debuting Korean VTubers, automatically generating unique paper tickers (`DEBUT` / `AUTO` badges) and registering them in the market. `POST /api/discover` lets visitors verify and list any creator by pasting their CHZZK, SOOP, CIME, or YouTube channel URL.
- **GitHub Actions Auto-Sync:** Run `npm run sync:vtubers` locally or enable `.github/workflows/sync-vtubers.yml` on GitHub to automatically scan all four platforms every 6 hours and commit newly debuting Korean VTubers to `lib/catalog-auto.json`.
- **Signals:** Demo Mode uses upload recency, headline keywords, and deterministic creator seeds; if RSS is unavailable it uses labeled sample titles. Optional Grok mode produces a bounded hype score, synthetic 24-hour movement, a short comment and event tags. Labels are simulated reactions to titles, not measured sentiment or claims about the creator. Announcements, concerts, and activity are represented only if in the public uploads supplied. The chat is rotating fictional commentary, not messages from real people.
- **Paper accounting:** Current quotes use a reference price and simulated movement. Market cap assumes 1,000,000 fictional units. The chart is deterministic synthetic history, not a market record. The curve measures hype against a preset milestone and never mints anything. Fills are whole units at the displayed price with no fees or slippage; VP is stored in hundredths. Wallet, basis, latest 25 fills and custom creators are stored only in this browser's `localStorage`; clearing site data resets them. Live Grok results last for the current page session only.

## Optional Grok setup

1. Obtain a personal xAI API key from the [xAI console](https://console.x.ai/). Use only on a deployment you trust. Using xAI can incur provider charges, independently of the free simulation.
2. Open a creator with live or cached real titles, click **Analyze with Grok**, enter the key, then explicitly send one request. The app sends the key and public titles over HTTPS to its same-origin route; the route sends the key only in the bearer header to the fixed [xAI Chat Completions endpoint](https://grok.com/product/api/chat). The application does not persist or log the key. Do not configure infrastructure or observability to capture this request's body. No browser storage, analytics, background calls, or shared operator key are used.
3. The default model is `grok-4.7`. To override it, copy `.env.example` to `.env.local` for local development, or set the server-side `XAI_MODEL` variable on Vercel. Use a model with JSON output that your xAI account can access. **Never** set a `NEXT_PUBLIC_` secret. No deploy-level key is necessary.

`POST /api/grok-analyze` accepts `channelId`, `ticker`, optional `apiKey` and up to eight public `titles`. It returns `{ mode, analysis: { hype, change, comment, tags? }, reason }`. On missing key, provider failure or invalid output, the app stays functional in Demo Mode. Tests use mocked upstream responses, not a paid xAI request.

## Deploy on Vercel

1. Extract the ZIP and push the directory containing `package.json` to your own Git repository.
2. On Vercel click **Add New → Project**, import the repository, and choose the **Next.js** framework preset. If this project is in a subdirectory, set **Root Directory** to that directory. Use Node.js **24.x**. The default install and build commands work with the included lockfile. Do not use static export; the app needs both route handlers.
3. Leave environment variables empty for Demo Mode, or set only `XAI_MODEL` to override the default. To enable Google AdSense in the two non-intrusive ad slots, set `NEXT_PUBLIC_ADSENSE_CLIENT` (e.g. `ca-pub-…`), `NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR`, and `NEXT_PUBLIC_ADSENSE_SLOT_BANNER` (public IDs only, not secrets). Deploy and confirm both routes from the deployment URL. With no xAI key, the simulation still works. If a platform is inaccessible from that runtime, the status distinguishes cached data from the unavailable platform.
4. For a public deployment, review your hosting and provider policies and usage allowances. Optional per-client limits on `/api/sources` and `/api/grok-analyze` can protect hosting capacity. This package does not create a Vercel project, publish a Git repository, or configure paid services.

Official guides: [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers), [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [Vercel Node runtimes](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

## License

MIT for this project's source code. Creator names, videos, and thumbnails remain the property of their respective owners.

The bundled fallback contains only recent public title/link/timestamp metadata captured from YouTube; it is not a live data mirror.

## Korean platform coverage

- **YouTube:** public Atom uploads for the curated channels.
- **CHZZK:** reads the linked creators’ publicly listed VOD metadata when the first-party consumer endpoint is reachable. If it does not return data, the secondary adapter reads public Naver search results for official CHZZK VOD pages, validating the result's creator channel ID and matching video links. These indexed results are marked cached, not live. The adapter can also use the official CHZZK Live OpenAPI with server-only credentials and fall back to manually verified dated VODs. For any channel without a usable source, official channel links remain available.
- **SOOP:** reads the station’s public VOD catalog; paid and age-gated results are filtered.
- **CIME (씨미):** reads metadata only for public replay cards rendered on the official creator page. Ignores playback URLs, private playback and adult results.

These three consumer feeds are not guaranteed public developer APIs, and provider changes or deployment-region availability can interrupt them. The app contains no login or access-control workarounds. The UI makes cached status visible and never relabels a YouTube upload as an activity on another platform. A platform feed is not a live-stream availability monitor.

### Optional official CHZZK coverage

Register a developer application on [CHZZK Developers](https://developers.chzzk.naver.com/) and set `CHZZK_CLIENT_ID` and `CHZZK_CLIENT_SECRET` in the deployment environment. The server reads up to three pages of the public [OpenAPI live list](https://chzzk.gitbook.io/chzzk/chzzk-api/live). Not appearing in those pages does not mean a creator is offline. The OpenAPI does not replace VOD history, and no credential is needed for the public search and dated VOD archive fallbacks. Do not put either credential in a client-side variable.
