// The splashtime Worker. Cloudflare serves the site's files from dist/ before
// this code runs; it only adds:
//  - fetch: any path that isn't a file goes back to the assets (their 404),
//    so the site behaves exactly as when it was assets-only.
//  - scheduled: the cron trigger in wrangler.jsonc starts the "Refresh
//    schedule" GitHub workflow, because GitHub's own schedule ran hours late.

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
  GITHUB_TOKEN: string // secret. Fine-grained token: this repo only, Actions read and write
  REPO: string
  WORKFLOW: string
  BRANCH: string
}

async function dispatch(env: Env): Promise<void> {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN secret is not set')
  const url = `https://api.github.com/repos/${env.REPO}/actions/workflows/${env.WORKFLOW}/dispatches`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'splashtime-cron',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: env.BRANCH }),
  })
  // Throwing marks the invocation as failed in the Worker's logs.
  if (!res.ok) throw new Error(`GitHub answered ${res.status}: ${await res.text()}`)
  console.log(`Started ${env.WORKFLOW} on ${env.BRANCH}`)
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return env.ASSETS.fetch(request)
  },
  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await dispatch(env)
  },
}
