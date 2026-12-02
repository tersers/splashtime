import { useState } from 'preact/hooks';
import type { Child, Pool } from '../types';
import type { KidInfo, PoolAvailability } from '../logic/model';
import { ageInMonths, birthFromAge } from '../logic/model';
import { distanceKm, lookupPostalCode } from '../logic/geo';
import { KID_COLORS, newChild, type AppState } from '../state';
import { SUPERVISE_UNDER_YEARS } from '../data/supervision';

type Setter = (fn: (s: AppState) => Partial<AppState>) => void;

interface Props {
  state: AppState;
  set: Setter;
  pools: Pool[];
  /** Pools that haven't posted the chosen term's schedule can't be picked. */
  poolStatus: Map<string, PoolAvailability>;
  kids: KidInfo[];
  today: string;
  countParents: boolean;
  paintMode: boolean;
  onPaintMode: (on: boolean) => void;
  onForget: () => void;
}

export function SidePanel(props: Props) {
  return (
    <div class="panel-inner">
      <PrivacyCard {...props} />
      <PoolsSection {...props} />
      <KidsSection {...props} />
      <AvailabilitySection {...props} />
    </div>
  );
}

function PrivacyCard({ state, set, onForget }: Props) {
  return (
    <section class="card privacy" aria-label="Privacy">
      <p class="privacy-line">
        <span aria-hidden="true">🔒 </span>
        <strong>No servers, no tracking—your inputs never leave this browser.</strong>
      </p>
      <label class="check">
        <input
          type="checkbox"
          checked={state.remember}
          onChange={(e) => set(() => ({ remember: e.currentTarget.checked }))}
        />
        Remember on this device
      </label>
      <p class="hint">
        {state.remember
          ? "Saved in this browser's local storage only."
          : 'Kept in memory only. Closing the tab clears it.'}
      </p>
      <button
        type="button"
        class="btn btn-quiet"
        onClick={() => {
          if (confirm('Forget everything? This clears all your inputs from this browser.')) onForget();
        }}
      >
        Forget everything
      </button>
    </section>
  );
}

/** Optional: sorts the pool list by distance. Lives inside the pools question. */
function SortByDistance({ state, set }: Pick<Props, 'state' | 'set'>) {
  const [message, setMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const useGeolocation = () => {
    if (!('geolocation' in navigator)) {
      setMessage("This browser can't share your location. Try a postal code instead.");
      return;
    }
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        set(() => ({ location: { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'your current location' } }));
      },
      () => {
        setLocating(false);
        setMessage("Couldn't get your location. Try a postal code instead.");
      },
      { maximumAge: 600_000, timeout: 15_000 },
    );
  };

  const submitPostal = (e: Event) => {
    e.preventDefault();
    const r = lookupPostalCode(state.postalInput);
    if (r.ok) {
      setMessage(null);
      set(() => ({ location: { lat: r.lat, lng: r.lng, label: `${r.fsa} (${r.label})` } }));
    } else setMessage(r.message);
  };

  return (
    <div class="sort-near">
      <p class="hint">
        <strong>Closest first?</strong> Optional. Your location stays in this browser.
      </p>
      <button type="button" class="btn" onClick={useGeolocation} disabled={locating}>
        {locating ? 'Locating…' : '📍 Use my location'}
      </button>
      <form class="row" onSubmit={submitPostal}>
        <label class="sr-only" for="postal">
          Postal code
        </label>
        <input
          id="postal"
          class="input"
          placeholder="or postal code"
          autocomplete="postal-code"
          value={state.postalInput}
          maxLength={8}
          onInput={(e) => set(() => ({ postalInput: e.currentTarget.value }))}
        />
        <button type="submit" class="btn">
          Set
        </button>
      </form>
      {message && (
        <p class="notice" role="status">
          {message}
        </p>
      )}
      {state.location && !message && <p class="ok">Sorting pools by distance from {state.location.label}.</p>}
    </div>
  );
}

function PoolsSection({ state, set, pools, poolStatus }: Props) {
  const loc = state.location;
  const list = pools
    .map((p) => ({ pool: p, km: loc ? distanceKm(loc, p) : null }))
    .sort((a, b) => (a.km !== null && b.km !== null ? a.km - b.km : a.pool.name.localeCompare(b.pool.name)));
  const selected = new Set(state.selectedPoolIds);
  const posted = (id: string) => poolStatus.get(id)?.posted ?? false;
  const toggle = (id: string, on: boolean) =>
    set((s) => ({
      selectedPoolIds: on ? [...s.selectedPoolIds, id] : s.selectedPoolIds.filter((x) => x !== id),
    }));

  return (
    <section id="q-pools" class="card">
      <h2>
        <span class="step">1</span> Which pools work for you?
      </h2>
      <SortByDistance state={state} set={set} />
      <div class="row-links">
        <button
          type="button"
          class="link"
          onClick={() =>
            set((s) => ({ selectedPoolIds: [...new Set([...s.selectedPoolIds, ...pools.filter((p) => posted(p.id)).map((p) => p.id)])] }))
          }
        >
          Select all
        </button>
        <button type="button" class="link" onClick={() => set(() => ({ selectedPoolIds: [] }))}>
          Clear
        </button>
      </div>
      <ul class="pool-list">
        {list.map(({ pool, km }) => {
          const status = poolStatus.get(pool.id);
          const open = status?.posted ?? false;
          const noteId = `pool-note-${pool.id}`;
          return (
            <li key={pool.id}>
              <label class={`check pool ${open ? '' : 'unposted'}`}>
                <input
                  type="checkbox"
                  checked={open && selected.has(pool.id)}
                  disabled={!open}
                  aria-describedby={open ? undefined : noteId}
                  onChange={(e) => toggle(pool.id, e.currentTarget.checked)}
                />
                <span>
                  <span class="pool-name">{pool.name}</span>
                  <span class="pool-meta">
                    {km !== null && <strong>{km < 10 ? km.toFixed(1) : Math.round(km)} km · </strong>}
                    {pool.address}
                  </span>
                  {!open && status?.note && (
                    <span class="pool-note" id={noteId}>
                      {status.note}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function KidsSection({ state, set, kids, today }: Props) {
  const setCount = (n: number) =>
    set((s) => {
      const count = Math.max(1, Math.min(KID_COLORS.length, n));
      const children = s.children.slice(0, count);
      while (children.length < count) children.push(newChild(children.length, children.map((c) => c.color)));
      const ids = new Set(children.map((c) => c.id));
      const selections = Object.fromEntries(Object.entries(s.selections).filter(([k]) => ids.has(k)));
      return { children, selections };
    });

  return (
    <section id="q-ages" class="card">
      <h2>
        <span class="step">2</span> Your swimmers
      </h2>
      <div class="row">
        <label for="kid-count">How many kids?</label>
        <div class="stepper">
          <button type="button" class="btn" aria-label="One fewer" onClick={() => setCount(state.children.length - 1)}>
            −
          </button>
          <input
            id="kid-count"
            class="input num"
            type="number"
            min={1}
            max={KID_COLORS.length}
            value={state.children.length}
            onChange={(e) => setCount(Number(e.currentTarget.value) || 1)}
          />
          <button type="button" class="btn" aria-label="One more" onClick={() => setCount(state.children.length + 1)}>
            +
          </button>
        </div>
      </div>
      {kids.map((k) => (
        <KidCard
          key={k.child.id}
          kid={k}
          set={set}
          today={today}
          usedColors={state.children.map((c) => c.color)}
          siblings={kids.length > 1}
        />
      ))}
    </section>
  );
}

function KidCard({
  kid,
  set,
  today,
  usedColors,
  siblings,
}: {
  kid: KidInfo;
  set: Setter;
  today: string;
  usedColors: string[];
  /** The supervision question only matters with 2+ kids. */
  siblings: boolean;
}) {
  const c = kid.child;
  const update = (patch: Partial<Child>) =>
    set((s) => ({ children: s.children.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
  const age = ageInMonths(c, today);
  const years = age === null ? '' : String(Math.floor(age / 12));
  const months = age === null ? '' : String(age % 12);
  const setAge = (y: number, m: number) => {
    const b = birthFromAge(y, m, today);
    update({ birthYear: b.year, birthMonth: b.month });
  };
  const choice = kid.categoryOptions.length > 1;
  const younger = kid.categoryOptions[0];
  const older = kid.categoryOptions[kid.categoryOptions.length - 1];
  const idp = `kid-${c.id}`;

  return (
    <div class="kid" style={{ '--kid': c.color }}>
      <div class="kid-head">
        <span class="swatch" aria-hidden="true" />
        <label class="sr-only" for={`${idp}-name`}>
          Name (optional)
        </label>
        <input
          id={`${idp}-name`}
          class="input"
          placeholder={`Swimmer ${kid.index + 1} (name optional)`}
          value={c.name}
          maxLength={30}
          onInput={(e) => update({ name: e.currentTarget.value })}
        />
      </div>
      <fieldset class="age">
        <legend>Age today</legend>
        <select
          class="input"
          aria-label="Years"
          data-needs-age={kid.hasAge ? undefined : ''}
          value={years}
          onChange={(e) => setAge(Number(e.currentTarget.value), Number(months || 0))}
        >
          <option value="" disabled>
            Years
          </option>
          {Array.from({ length: 14 }, (_, i) => (
            <option value={String(i)} key={i}>
              {i} {i === 1 ? 'year' : 'years'}
            </option>
          ))}
        </select>
        <select
          class="input"
          aria-label="Months"
          value={months}
          onChange={(e) => setAge(Number(years || 0), Number(e.currentTarget.value))}
        >
          <option value="" disabled>
            Months
          </option>
          {Array.from({ length: 12 }, (_, i) => (
            <option value={String(i)} key={i}>
              {i} {i === 1 ? 'month' : 'months'}
            </option>
          ))}
        </select>
      </fieldset>
      {kid.hasAge && <p class="hint">Eligibility uses their age on each pool's session start date.</p>}

      {choice && (
        <fieldset class="choice">
          <legend>
            {kid.displayName} fits {kid.categoryOptions.map((x) => x.name).join(' or ')}. You know them best—which one?
          </legend>
          <div class="seg">
            {(
              [
                ['younger', `Younger: ${younger.name}`],
                ['older', `Older: ${older.name}`],
                [null, 'Show both'],
              ] as const
            ).map(([value, label]) => (
              <label class={`seg-item ${c.preference === value ? 'on' : ''}`} key={String(value)}>
                <input
                  type="radio"
                  name={`${idp}-pref`}
                  checked={c.preference === value}
                  onChange={() => update({ preference: value, level: null })}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {kid.levelOptions.length > 1 && (
        <div class="row">
          <label for={`${idp}-level`}>Level (optional)</label>
          <select
            id={`${idp}-level`}
            class="input"
            value={c.level && kid.levelOptions.includes(c.level) ? c.level : ''}
            onChange={(e) => update({ level: e.currentTarget.value || null })}
          >
            <option value="">All levels</option>
            {kid.levelOptions.map((l) => (
              <option value={l} key={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      )}

      {siblings && (
        <div class="choice">
          <label class="check">
            <input
              type="checkbox"
              checked={kid.supervised}
              onChange={(e) => update({ needsSupervision: e.currentTarget.checked })}
            />
            Needs supervision out of the water
          </label>
          <p class="hint">
            While a parent is in the water with a sibling, another adult watches {kid.displayName}. On by default under{' '}
            {SUPERVISE_UNDER_YEARS}.
          </p>
        </div>
      )}

      <div class="colors" role="radiogroup" aria-label={`Colour for ${kid.displayName}`}>
        {KID_COLORS.map((col) => (
          <button
            type="button"
            key={col}
            role="radio"
            aria-checked={c.color === col}
            aria-label={col}
            class={`color-dot ${c.color === col ? 'on' : ''}`}
            style={{ background: col }}
            disabled={c.color !== col && usedColors.includes(col)}
            onClick={() => update({ color: col })}
          />
        ))}
      </div>
    </div>
  );
}

function AvailabilitySection({ state, set, countParents, paintMode, onPaintMode }: Props) {
  const painted = state.availability.length > 0;
  return (
    <section class="card">
      <h2>
        <span class="step">3</span> When can you go?
      </h2>
      <p class="hint">
        {painted
          ? 'Only your painted times count as available.'
          : countParents
            ? 'Right now any time works, with 2 parents. Paint your free times to narrow things down.'
            : 'Right now every time counts as available. Paint your free times to narrow things down.'}
      </p>
      <button
        type="button"
        class={`btn ${paintMode ? 'btn-on' : 'btn-primary'}`}
        aria-pressed={paintMode}
        onClick={() => onPaintMode(!paintMode)}
      >
        {paintMode ? '✓ Done painting' : '🖌 Parent availability'}
      </button>
      {paintMode && (
        <p class="hint">
          Drag on the calendar to paint in 15-minute steps (across several days at once, too). On a touch screen, tap
          to toggle half-hours. Start on a painted spot to erase.
        </p>
      )}
      {countParents && (
        <fieldset class="choice">
          <legend>How many parents can come during the times you paint?</legend>
          <div class="seg">
            {([1, 2] as const).map((n) => (
              <label class={`seg-item ${state.paintParents === n ? 'on' : ''}`} key={n}>
                <input
                  type="radio"
                  name="paint-parents"
                  checked={state.paintParents === n}
                  onChange={() => set(() => ({ paintParents: n }))}
                />
                {n} parent{n > 1 ? 's' : ''}
              </label>
            ))}
          </div>
          <p class="hint">
            Two parents let kids swim at the same time when a parent must be in the water, or at two different pools,
            and let one parent watch the kids out of the water while the other is in it.
          </p>
        </fieldset>
      )}
      <button type="button" class="btn btn-quiet" disabled={!painted} onClick={() => set(() => ({ availability: [] }))}>
        Reset parent availability
      </button>
    </section>
  );
}
