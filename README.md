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

## Deploy (Cloudflare Pages)

The site is a static upload of `dist/` to Cloudflare Pages (free tier). The build also writes `dist/_headers`, so Cloudflare sends the security headers (CSP, `no-referrer`, no framing) as real HTTP headers.

```bash
pnpm exec wrangler login     # once: opens Cloudflare in your browser
pnpm pages:deploy            # build and publish to production
pnpm pages:preview           # build and publish a preview URL instead
```

The first deploy asks to create the `splashtime` Pages project. Settings live in `wrangler.jsonc` (wrangler's usage metrics are turned off there).

## Layout

- `src/data/` — pools, postal-code areas, program categories, and the mock schedule (`mockSchedule.ts`). Replace the mock with real data in `catalog.ts`; set `isSample: false` to hide the banner.
- `src/logic/` — eligibility, availability painting, combo outlines, compatibility (`model.ts`), and `.ics` export.
- `src/ui/` — Preact components: side panel, calendar, summary.
- `src/state.ts` — app state; saved to `localStorage` only when "Remember on this device" is on.
