/** Small fetch helpers: a plain user agent, cookies for form tokens, retries and a request cap. */

const USER_AGENT = 'Mozilla/5.0 (compatible; splashtime-schedule-fetch)';

/** Requests in flight at once, across every site. Keeps us a polite, occasional visitor. */
const MAX_IN_FLIGHT = 3;
let inFlight = 0;
const waiting: (() => void)[] = [];

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((resolve) => waiting.push(resolve));
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

export class HttpError extends Error {}

/** A cookie jar for one site visit, so a page's form token matches its session cookie. */
export class Session {
  private cookies = new Map<string, string>();

  async request(url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await slot(() =>
          fetch(url, {
            method: init.method ?? 'GET',
            body: init.body,
            redirect: 'follow',
            signal: AbortSignal.timeout(30_000),
            headers: {
              'User-Agent': USER_AGENT,
              ...(this.cookies.size > 0 && { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') }),
              ...init.headers,
            },
          }),
        );
        for (const c of res.headers.getSetCookie()) {
          const [pair] = c.split(';');
          const eq = pair.indexOf('=');
          if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
        }
        if (res.status >= 500 && attempt < 3) throw new HttpError(`${res.status} from ${url}`);
        if (!res.ok) throw new HttpError(`${res.status} ${res.statusText} from ${init.method ?? 'GET'} ${url}`);
        return res;
      } catch (e) {
        if (attempt >= 3 || (e instanceof HttpError && !/^5\d\d /.test(e.message))) throw e;
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }

  async text(url: string, init?: Parameters<Session['request']>[1]): Promise<string> {
    return (await this.request(url, init)).text();
  }

  async json<T>(url: string, init?: Parameters<Session['request']>[1]): Promise<T> {
    const res = await this.request(url, init);
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('json')) throw new HttpError(`Expected JSON from ${url}, got ${type}`);
    return res.json() as Promise<T>;
  }
}

/** Collapses HTML to text: drops tags, decodes the common entities, squeezes spaces. */
export function htmlText(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "3:30 PM" or "03:30 pm" → "15:30". */
export function to24h(clock: string): string {
  if (/^noon$/i.test(clock.trim())) return '12:00';
  if (/^midnight$/i.test(clock.trim())) return '00:00';
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?[Mm]\.?$/.exec(clock.trim());
  if (!m) throw new Error(`Unreadable time: "${clock}"`);
  const h = (Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`;
}

export function minutesBetween(start24: string, end24: string): number {
  const [h1, m1] = start24.split(':').map(Number);
  const [h2, m2] = end24.split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
}

/** "$70.65" or "$1,070.65 - $80" → 70.65 (the first amount). */
export function parsePrice(s: string | undefined): number | undefined {
  const m = s?.replace(/,/g, '').match(/\$?(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : undefined;
}
