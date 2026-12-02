import { describe, expect, it } from 'vitest';
import { decodePlan, encodePlan, fromPlan, isPlanFragment, planUrl, toPlan, type PlanState } from './share';
import { child } from './fixtures.test-helpers';

const pools = new Set(['esquimalt', 'crystal']);

function plan(): PlanState {
  const ava = child({ id: 'a', name: 'Ava', birthYear: 2020, birthMonth: 5, level: 'Preschool 3', color: '#e8710a', needsSupervision: false });
  const ben = child({ id: 'b', name: '', birthYear: 2022, birthMonth: 11, preference: 'younger', color: '#1a73e8' });
  return {
    termId: 'winter-2027',
    selectedPoolIds: ['esquimalt', 'crystal'],
    children: [ava, ben],
    selections: { a: 'esquimalt|s1|Preschool 3|2|16:30|30||' },
    availability: [{ day: 2, start: 960, end: 1080, parents: 1 }],
    paintParents: 2,
  };
}

describe('share links', () => {
  it('round-trips a plan through the URL fragment', async () => {
    const hash = `#${await encodePlan(plan())}`;
    expect(isPlanFragment(hash)).toBe(true);
    const back = await decodePlan(hash, pools);
    expect(back).not.toBeNull();
    // Swimmers get fresh ids, so compare everything else by position.
    expect(toPlan(back!)).toEqual(toPlan(plan()));
    expect(back!.children.map((c) => c.id)).not.toEqual(['a', 'b']);
  });

  it('keeps the plan out of the query string', async () => {
    const url = new URL(await planUrl(plan(), 'https://example.test/?x=1#old'));
    expect(url.search).toBe('?x=1');
    expect(url.hash.startsWith('#plan=1.')).toBe(true);
    expect(url.toString().length).toBeLessThan(500);
  });

  it('rejects fragments it cannot read', async () => {
    const good = await encodePlan(plan());
    expect(await decodePlan('#something-else', pools)).toBeNull();
    expect(await decodePlan(`#${good.replace('plan=1.', 'plan=9.')}`, pools)).toBeNull();
    expect(await decodePlan(`#${good.slice(0, good.length / 2)}`, pools)).toBeNull();
    expect(await decodePlan('#plan=1.!!!', pools)).toBeNull();
  });

  it('drops data it does not trust', () => {
    const back = fromPlan(
      {
        t: 'winter-2027',
        p: ['esquimalt', 'nowhere', 7],
        k: [['Ava', 1800, 13, 'oldest', 5, 'red;background:url(x)', 42]],
        a: [[2, 960, 900, 1], [9, 0, 60, 1], [1, 600, 660, 2]],
      },
      pools,
    )!;
    expect(back.selectedPoolIds).toEqual(['esquimalt']);
    const [kid] = back.children;
    expect(kid).toMatchObject({ name: 'Ava', birthYear: null, birthMonth: null, preference: null, level: null });
    expect(kid.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(back.selections).toEqual({});
    expect(back.availability).toEqual([{ day: 1, start: 600, end: 660, parents: 2 }]);
    expect(fromPlan({ k: [] }, pools)).toBeNull();
    expect(fromPlan('nope', pools)).toBeNull();
  });
});

describe('share links from before supervision', () => {
  it('reads a missing supervision choice as the default', () => {
    const raw = { t: 'w', p: [], k: [['Ava', 2020, 5, null, null, '#e8710a', null]], a: [] };
    expect(fromPlan(raw, pools)!.children[0].needsSupervision).toBeNull();
  });
});
