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
| Commonwealth, Gordon Head, Westhills Y | Active Communities | JSON the search page loads (the Y: plus each class's meeting dates) |
| Juan de Fuca | Intelligenz | HTML course lists |

```bash
pnpm ingest     # fetch every pool's classes into src/data/schedule.json
```

It writes nothing if a site fails, if a class name matches no rule in `src/data/levels.ts` (add a rule or extend the ignore list), or if the result doesn't validate. Commit `schedule.json` when it changes.

**Daily refresh:** `.github/workflows/refresh-schedule.yml` runs `pnpm ingest` and commits `schedule.json` to `main` when it changed; Cloudflare deploys from there. A cron trigger on the site's Worker (`worker/index.ts`, `triggers` in `wrangler.jsonc`) starts it every day at 12:30 PM Victoria time (19:30 UTC; B.C. no longer changes its clocks) through GitHub's `workflow_dispatch` API, because GitHub's own schedule trigger ran hours late. Run it by hand from the Actions tab with "Run workflow".

The trigger needs one secret on the Worker, `GITHUB_TOKEN`: a fine-grained personal access token with access to this repository only and **Actions: Read and write**. Add it in the Cloudflare dashboard (splashtime → Settings → Variables and secrets, type Secret) or with `pnpm exec wrangler secret put GITHUB_TOKEN`. Deploys keep it. When the token expires, make a new one and replace the secret. Failed triggers show in the Worker's logs.

The workflow pushes as a GitHub App, so it still can when `main` requires pull requests. One-time setup:

1. Create the App at [github.com/settings/apps/new](https://github.com/settings/apps/new): any name (say `splashtime-refresh`), homepage = this repo's URL, untick **Webhook → Active**, set **Repository permissions → Contents** to **Read and write**, keep **Only on this account**.
2. On the App's page, copy the **Client ID**, then **Generate a private key** (a `.pem` file downloads).
3. **Install App** → this account → **Only select repositories** → `splashtime`.
4. In this repo, **Settings → Secrets and variables → Actions**: add variable `APP_CLIENT_ID` (the Client ID) and secret `APP_PRIVATE_KEY` (the whole `.pem` file, including the BEGIN/END lines).
5. **Settings → Rules → Rulesets → New branch ruleset** for the default branch, with **Require a pull request before merging** (plus **Restrict deletions** and **Block force pushes**). Under **Bypass list**, add the App (and **Repository admin** if you still want to push straight to `main` yourself).

Test it with "Run workflow". If the key leaks, delete it on the App's page and generate a new one.

To test the trigger locally: put `GITHUB_TOKEN=...` in `.dev.vars`, run `pnpm build && pnpm exec wrangler dev --test-scheduled`, then `curl "http://localhost:8787/__scheduled"` (this really starts the workflow).

**New term:** add it to `src/data/terms.ts` (name, dates, and any pool's expected posting date or registration opening that its site doesn't publish), then run `pnpm ingest`. Pools that haven't posted that term's classes are greyed out in the pool list until a later run finds them.

**New pool or calendar:** add it to `src/data/pools.ts` and `scripts/ingest/sources.ts`.

## Deploy (Cloudflare Workers)

A Cloudflare Worker (free tier; static assets plus the small `worker/index.ts`) is connected to this GitHub repository: every push to `main` builds the site (`pnpm build`) and runs `wrangler deploy`, which publishes `dist/`. That includes the daily `schedule.json` commits, so fresh schedules go live without anyone deploying. Settings live in `wrangler.jsonc`.

`pnpm cf:deploy` does the same by hand; `pnpm cf:preview` uploads a version to a `preview` URL without making it live.

The build also writes `dist/_headers`, so Cloudflare sends the security headers (CSP, `no-referrer`, no framing) as real HTTP headers.

## Layout

- `src/data/` — pools, postal-code areas, program categories, the term picker (`terms.ts`), level names (`levels.ts`), and the fetched schedule (`schedule.json`).
- `scripts/ingest/` — fetches the schedule from each pool's booking site (see below).
- `src/logic/` — eligibility, availability painting, combo outlines, compatibility (`model.ts`), and `.ics` export.
- `src/ui/` — Preact components: side panel, calendar, summary.
- `src/state.ts` — app state; saved to `localStorage` only when "Remember on this device" is on.
