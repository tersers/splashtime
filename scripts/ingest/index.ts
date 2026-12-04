/**
 * `pnpm ingest`: fetches every pool's swim lessons for the terms in
 * src/data/terms.ts and writes src/data/schedule.json.
 *
 * Nothing is written when a site fails or a class name isn't recognised, so a
 * bad run never wipes good data. Pools with no classes in a term are simply
 * absent, and the app shows them as "not posted yet".
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pools } from '../../src/data/pools.ts';
import { terms } from '../../src/data/terms.ts';
import { categories } from '../../src/data/categories.ts';
import { levelAliases, levelSchemes } from '../../src/data/levels.ts';
import { validateCatalog } from '../../src/data/validate.ts';
import { addDays } from '../../src/logic/time.ts';
import { fetchActiveNet } from './activenet.ts';
import { buildSchedule } from './build.ts';
import { fetchIntelligenz } from './intelligenz.ts';
import { fetchPerfectMind } from './perfectmind.ts';
import { sources } from './sources.ts';
import type { RawClass } from './types.ts';

const OUT = fileURLToPath(new URL('../../src/data/schedule.json', import.meta.url));

async function fetchPool(poolId: string, from: string, to: string): Promise<RawClass[]> {
  const { source } = sources[poolId];
  switch (source.platform) {
    case 'perfectmind':
      return fetchPerfectMind(poolId, source, from, to);
    case 'activenet':
      return fetchActiveNet(poolId, source, from, to);
    case 'intelligenz':
      return fetchIntelligenz(poolId, source);
  }
}

async function main() {
  if (terms.length === 0) throw new Error('No terms in src/data/terms.ts');
  const from = addDays(terms.map((t) => t.startDate).sort()[0], -7);
  const to = terms.map((t) => t.endDate).sort().at(-1)!;

  const wired = pools.filter((p) => sources[p.id]);
  const results = await Promise.allSettled(wired.map((p) => fetchPool(p.id, from, to)));
  const failures = results.flatMap((r, i) => (r.status === 'rejected' ? [`${wired[i].name}: ${String(r.reason?.message ?? r.reason)}`] : []));
  if (failures.length > 0) {
    console.error(`Couldn't fetch ${failures.length} pool(s), so nothing was written:\n  - ${failures.join('\n  - ')}`);
    process.exit(1);
  }
  const raw = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));

  const { sessions, programs, unmapped } = buildSchedule(raw, terms, pools, sources);
  if (unmapped.length > 0) {
    console.error(
      `${unmapped.length} class name(s) match no rule in src/data/levels.ts. Add a rule, or extend its ignore list, then run again. Nothing was written.\n` +
        unmapped.map((u) => `  - ${u.poolId}: ${u.name}`).join('\n'),
    );
    process.exit(1);
  }
  const errors = validateCatalog({ pools, sessions, programs, categories, terms, levelSchemes, levelAliases });
  if (errors.length > 0) {
    console.error(`The fetched schedule doesn't validate, so nothing was written:\n  - ${errors.join('\n  - ')}`);
    process.exit(1);
  }

  const json = `${JSON.stringify({ sessions, programs }, null, 1)}\n`;
  const before = (() => {
    try {
      return readFileSync(OUT, 'utf8');
    } catch {
      return '';
    }
  })();
  if (json !== before) writeFileSync(OUT, json);

  for (const term of terms) {
    console.log(`\n${term.name}`);
    for (const pool of pools) {
      const n = programs.filter((p) => p.sessionId === `${pool.id}-${term.id}`).length;
      const why = pool.closed ?? (sources[pool.id] ? 'not posted yet' : 'no booking site configured');
      console.log(`  ${pool.shortName.padEnd(14)} ${n > 0 ? `${n} classes` : `— ${why}`}`);
    }
  }
  console.log(json === before ? '\nNo changes.' : `\nWrote ${OUT}`);
}

await main();
