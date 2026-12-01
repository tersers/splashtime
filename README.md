# Splashtime

Find swim lesson times that fit your family at Greater Victoria pools. Frontend-only static site: no servers, no tracking—your inputs never leave the browser. See [plan.md](plan.md) for the product spec.

## Develop

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm test       # unit tests (Vitest)
pnpm build      # type-check, validate schedule data, build to dist/
pnpm preview    # serve the production build
```

`pnpm build` fails if the schedule data is invalid (`src/data/validate.ts`). The production build adds a Content-Security-Policy that blocks requests to any other site.

## Schedule data

Lesson times come from the pools' own booking sites, fetched at build time, never by the running app:

| Pools | Booking site | How |
|---|---|---|
| Oak Bay, Esquimalt, Panorama, SEAPARC | PerfectMind | JSON the booking pages load |
| Commonwealth, Gordon Head | Active Communities | JSON the search page loads |
| Juan de Fuca | Intelligenz | HTML course lists |

```bash
pnpm ingest     # fetch every pool's classes into src/data/schedule.json
```

It writes nothing if a site fails, if a class name matches no rule in `src/data/levels.ts` (add a rule or extend the ignore list), or if the result doesn't validate. Commit `schedule.json` when it changes.

**Daily refresh:** `.github/workflows/refresh-schedule.yml` runs `pnpm ingest` every morning. When the schedule changed, it deploys and then commits `schedule.json` to `main`. Deploying needs the `CLOUDFLARE_API_TOKEN` (with "Cloudflare Pages: Edit") and `CLOUDFLARE_ACCOUNT_ID` repository secrets; without them it only commits. Run it by hand from the Actions tab with "Run workflow".

**New term:** add it to `src/data/terms.ts` (name, dates, and any pool's expected posting date or registration opening that its site doesn't publish), then run `pnpm ingest`. Pools that haven't posted that term's classes are greyed out in the pool list until a later run finds them.

**New pool or calendar:** add it to `src/data/pools.ts` and `scripts/ingest/sources.ts`.

## Deploy (Cloudflare Pages)

The site is a static upload of `dist/` to Cloudflare Pages (free tier). The build also writes `dist/_headers`, so Cloudflare sends the security headers (CSP, `no-referrer`, no framing) as real HTTP headers.

```bash
pnpm exec wrangler login     # once: opens Cloudflare in your browser
pnpm pages:deploy            # build and publish to production
pnpm pages:preview           # build and publish a preview URL instead
```

The first deploy asks to create the `splashtime` Pages project. Settings live in `wrangler.jsonc` (wrangler's usage metrics are turned off there).

## Layout

- `src/data/` — pools, postal-code areas, program categories, the term picker (`terms.ts`), level names (`levels.ts`), and the fetched schedule (`schedule.json`).
- `scripts/ingest/` — fetches the schedule from each pool's booking site (see below).
- `src/logic/` — eligibility, availability painting, combo outlines, compatibility (`model.ts`), and `.ics` export.
- `src/ui/` — Preact components: side panel, calendar, summary.
- `src/state.ts` — app state; saved to `localStorage` only when "Remember on this device" is on.
