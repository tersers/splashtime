import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Weekday } from '../types';
import { catalog } from '../data/catalog';
import {
  CatalogIndex,
  buildCalendarItems,
  defaultTermId,
  childDisplayName,
  deriveKid,
  groupKey,
  levelSections,
  listTerms,
  parentCountNeeded,
  poolAvailability,
  type CalItem,
} from '../logic/model';
import { paintRange } from '../logic/availability';
import { formatDate, todayString } from '../logic/time';
import { decodePlan, isPlanFragment } from '../logic/share';
import { forgetEverything, loadState, persistState, type AppState, type ViewMode } from '../state';
import { Calendar, OUTLINE_LABEL, OutlineIcon, type SetupQuestion } from './Calendar';
import { SidePanel } from './SidePanel';
import { PickToast, PicksButton, Summary, unpickedKids, type PickNote } from './Summary';
import { Toast, ToastRegion } from './Toast';

const idx = new CatalogIndex(catalog);
const terms = listTerms(catalog);
const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const POOL_IDS = new Set(catalog.pools.map((p) => p.id));
const GROUP_KEYS = new Set(catalog.programs.map(groupKey));

export function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [paintMode, setPaintMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [pickNote, setPickNote] = useState<PickNote | null>(null);
  /** Whether the week view's cards are squeezed too narrow to read. */
  const [crowded, setCrowded] = useState(false);
  /** The 3-day suggestion shows at most once per visit. */
  const [crowdHint, setCrowdHint] = useState<'unseen' | 'showing' | 'done'>('unseen');
  const openSummary = () => {
    setPickNote(null);
    setSummaryOpen(true);
  };
  /** Wide screens only: the details panel is hidden to give the calendar room. */
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const narrow = useMediaQuery(NARROW);
  /** Show or hide the panel on wide screens, keeping focus on the control that replaces the one clicked. */
  const setPanel = (open: boolean) => {
    setPanelCollapsed(!open);
    requestAnimationFrame(() => document.getElementById(open ? 'panel-hide' : 'panel-rail')?.focus());
  };
  const today = todayString();

  const set = useCallback((fn: (s: AppState) => Partial<AppState>) => setState((s) => ({ ...s, ...fn(s) })), []);

  useEffect(() => persistState(state), [state]);

  // Open a shared plan from the link's fragment, on load and when another share link is pasted in.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const open = async () => {
      if (!isPlanFragment(location.hash)) return;
      const plan = await decodePlan(location.hash, POOL_IDS);
      // Drop the fragment so a reload or later edits don't keep reapplying it.
      history.replaceState(null, '', location.pathname + location.search);
      if (!plan) {
        setPickNote({ id: Date.now(), text: "That share link couldn't be read.", next: 'It may have been cut off when it was copied.' });
        return;
      }
      const s = stateRef.current;
      const hasPlan = s.selectedPoolIds.length > 0 || Object.keys(s.selections).length > 0;
      if (hasPlan && !confirm('Open the shared plan? It replaces the swimmers, pools and picks you have here.')) return;
      const missing: string[] = [];
      const selections: Record<string, string> = {};
      for (const [childId, key] of Object.entries(plan.selections)) {
        if (GROUP_KEYS.has(key)) selections[childId] = key;
        else {
          const i = plan.children.findIndex((c) => c.id === childId);
          missing.push(`${key.split('|')[2] ?? 'a class'} for ${childDisplayName(plan.children[i], i)}`);
        }
      }
      setPaintMode(false);
      setState((prev) => ({ ...prev, ...plan, selections }));
      setPickNote({
        id: Date.now(),
        text: 'Opened a shared plan.',
        next: missing.length > 0 ? `No longer listed by the pool: ${missing.join(', ')}.` : null,
      });
    };
    void open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);

  const termId = terms.some((t) => t.id === state.termId) ? state.termId : defaultTermId(terms, today);
  const term = terms.find((t) => t.id === termId);
  const poolStatus = useMemo(() => new Map(catalog.pools.map((p) => [p.id, poolAvailability(catalog, term, p.id)])), [term]);
  const postedPools = useMemo(() => new Set(catalog.pools.filter((p) => poolStatus.get(p.id)?.posted).map((p) => p.id)), [poolStatus]);
  // Picks at pools that haven't posted this term stay saved but don't count until they do.
  const selectedPools = useMemo(
    () => new Set(state.selectedPoolIds.filter((id) => postedPools.has(id))),
    [state.selectedPoolIds, postedPools],
  );

  // With no pools picked yet, use every posted pool so the age and level questions can still be answered.
  const candidates = useMemo(
    () => idx.programsFor(termId, selectedPools.size > 0 ? selectedPools : postedPools),
    [termId, selectedPools, postedPools],
  );
  const levels = useMemo(() => levelSections(candidates, idx), [candidates]);
  const kids = useMemo(
    () => state.children.map((c, i) => deriveKid(c, i, candidates, idx, today)),
    [state.children, candidates, today],
  );

  const countParents = parentCountNeeded(kids, selectedPools.size);
  const multiKid = kids.length > 1;
  // Matching across pools only means something with 2+ kids and 2+ pools.
  const canCrossPool = multiKid && selectedPools.size > 1;
  const crossPool = canCrossPool && state.crossPool;

  const items = useMemo(
    () =>
      selectedPools.size > 0 ? buildCalendarItems(kids, state.selections, state.availability, countParents, crossPool) : [],
    [kids, selectedPools, state.selections, state.availability, countParents, crossPool],
  );

  const visible = items.filter(
    (i) =>
      i.selected || ((!state.hideUnavailable || i.available) && (!(state.combosOnly && multiKid) || i.outline !== null)),
  );
  const selected = items.filter((i) => i.selected);

  const dayCount = state.view === 'week' ? 7 : state.view === '3day' ? 3 : 1;
  const firstDay = state.view === 'week' ? 0 : state.viewStart;
  const days = Array.from({ length: dayCount }, (_, i) => ALL_DAYS[(firstDay + i) % 7]);

  const setup = { pools: selectedPools.size > 0, ages: kids.some((k) => k.hasLevel || (k.hasAge && !k.needsLevel)) };
  const setupDone = setup.pools && setup.ages;

  let emptyMessage: string | null = null;
  if (!setupDone) {
    // The setup prompt covers this case.
  } else if (items.length === 0) emptyMessage = `No classes match in ${term?.name ?? 'this term'}. Try more pools, another level or age, or another term.`;
  else if (visible.filter((i) => i.group.days.some((d) => days.includes(d))).length === 0)
    emptyMessage = 'Nothing to show here with the current filters.';

  // Painting is optional, so it's offered once there are classes to narrow down rather than asked up front.
  const showNarrowNudge =
    setupDone && items.length > 0 && state.availability.length === 0 && !paintMode && !state.narrowNudgeDismissed;

  const onSelect = (item: CalItem) => {
    if (item.selected) setPickNote(null);
    else {
      const left = unpickedKids(selected, kids).filter((k) => k.child.id !== item.kid.child.id);
      setPickNote({
        id: Date.now(),
        text: multiKid ? `${item.group.program.name} picked for ${item.kid.displayName}.` : `${item.group.program.name} picked.`,
        next: left.length > 0 ? `Still to pick: ${left.map((k) => k.displayName).join(', ')}.` : null,
      });
    }
    set((s) => {
      const selections = { ...s.selections };
      if (item.selected) delete selections[item.kid.child.id];
      else selections[item.kid.child.id] = item.group.key;
      return { selections };
    });
  };

  const onPaint = (paintDays: Weekday[], start: number, end: number, parents: 0 | 1 | 2) =>
    set((s) => ({ availability: paintDays.reduce((acc, d) => paintRange(acc, d, start, end, parents), s.availability) }));

  const setView = (view: ViewMode) => {
    if (view !== 'week' && crowdHint === 'showing') setCrowdHint('done');
    set((s) => ({ view, viewStart: view === 'week' ? 0 : s.viewStart }));
  };

  useEffect(() => {
    if (crowdHint === 'unseen' && crowded && state.view === 'week' && !paintMode) setCrowdHint('showing');
  }, [crowded, state.view, paintMode, crowdHint]);
  const shift = (by: number) => set((s) => ({ viewStart: (s.viewStart + by + 7) % 7 }));

  return (
    <div class={`app ${drawerOpen ? 'drawer-open' : ''} ${panelCollapsed ? 'panel-collapsed' : ''} ${setupDone ? '' : 'setup-pending'}`}>
      <header class="topbar">
        <button type="button" class="btn menu-btn" aria-expanded={drawerOpen} aria-controls="panel" onClick={() => setDrawerOpen(!drawerOpen)}>
          ☰ <span>Your details</span>
        </button>
        <h1 class="logo">
          <span aria-hidden="true">🏊 </span>Splashtime
        </h1>
        <p class="tagline">Swim lessons that fit your family, across Greater Victoria.</p>
        <PicksButton selected={selected} kids={kids} onOpen={openSummary} />
      </header>
      <div class="layout">
        <aside id="panel" class="panel" aria-label="Your details">
          <div class="panel-close">
            <button type="button" class="btn" onClick={() => setDrawerOpen(false)}>
              Show calendar
            </button>
          </div>
          <div class="panel-head">
            <h2>Your details</h2>
            <button
              type="button"
              id="panel-hide"
              class="btn btn-quiet"
              aria-expanded="true"
              aria-controls="panel"
              aria-label="Hide your details"
              onClick={() => setPanel(false)}
            >
              <span aria-hidden="true">«</span> Hide
            </button>
          </div>
          <SidePanel
            state={state}
            set={set}
            pools={catalog.pools}
            poolStatus={poolStatus}
            kids={kids}
            levels={levels}
            today={today}
            onForget={() => {
              setPaintMode(false);
              setState(forgetEverything());
            }}
          />
        </aside>
        {panelCollapsed && (
          <button
            type="button"
            id="panel-rail"
            class="panel-rail"
            aria-expanded="false"
            aria-controls="panel"
            aria-label="Show your details"
            onClick={() => setPanel(true)}
          >
            <span class="panel-rail-icon" aria-hidden="true">
              »
            </span>
            <span class="panel-rail-label" aria-hidden="true">
              Your details
            </span>
          </button>
        )}
        {drawerOpen && (
          <div class="backdrop" onClick={() => setDrawerOpen(false)}>
            {/* Hints that tapping the grey area closes the panel. */}
            <span class="backdrop-hint" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path
                  d="M8.25 3.5 3.75 8l4.5 4.5M12.25 3.5 7.75 8l4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
          </div>
        )}
        <main class="main">
          <div class="toolbar">
            <label class="term">
              <span class="sr-only">Term</span>
              <select class="input" value={termId ?? ''} onChange={(e) => set(() => ({ termId: e.currentTarget.value }))}>
                {terms.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            {term && (
              <span class="term-dates muted">
                {formatDate(term.startDate, false)} – {formatDate(term.endDate)} · a typical week
              </span>
            )}
            <div class="spacer" />
            <div class="seg seg-compact" role="group" aria-label="Calendar view">
              {(
                [
                  ['day', 'Day'],
                  ['3day', '3 days'],
                  ['week', 'Week'],
                ] as const
              ).map(([v, label]) => (
                <button type="button" key={v} class={`seg-item ${state.view === v ? 'on' : ''}`} aria-pressed={state.view === v} onClick={() => setView(v)}>
                  {label}
                </button>
              ))}
            </div>
            {state.view !== 'week' && (
              <div class="nav">
                <button type="button" class="btn btn-icon" aria-label="Previous day" onClick={() => shift(-1)}>
                  <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
                <button type="button" class="btn btn-icon" aria-label="Next day" onClick={() => shift(1)}>
                  <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M6 3 L11 8 L6 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
              </div>
            )}
          </div>
          <div class="toolbar toolbar-2">
            <button
              type="button"
              class={`btn ${paintMode ? 'btn-on' : ''}`}
              aria-pressed={paintMode}
              onClick={() => setPaintMode(!paintMode)}
            >
              {paintMode ? '✓ Done painting' : '🖌 Parent availability'}
            </button>
            {paintMode && countParents && (
              <div class="seg seg-compact" role="group" aria-label="Parents for painted times">
                {([1, 2] as const).map((n) => (
                  <button
                    type="button"
                    key={n}
                    class={`seg-item ${state.paintParents === n ? 'on' : ''}`}
                    aria-pressed={state.paintParents === n}
                    onClick={() => set(() => ({ paintParents: n }))}
                  >
                    {n} parent{n > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            )}
            {paintMode && state.availability.length > 0 && (
              <button type="button" class="btn btn-quiet" onClick={() => set(() => ({ availability: [] }))}>
                Reset parent availability
              </button>
            )}
            <label class="check">
              <input
                type="checkbox"
                checked={state.hideUnavailable}
                onChange={(e) => set(() => ({ hideUnavailable: e.currentTarget.checked }))}
              />
              Hide unavailable
            </label>
            {multiKid && (
              <label class="check">
                <input
                  type="checkbox"
                  checked={state.combosOnly}
                  onChange={(e) => set(() => ({ combosOnly: e.currentTarget.checked }))}
                />
                Combos only
              </label>
            )}
            {canCrossPool && (
              <label class="check">
                <input
                  type="checkbox"
                  checked={state.crossPool}
                  onChange={(e) => set(() => ({ crossPool: e.currentTarget.checked }))}
                />
                Match classes at other pools
              </label>
            )}
          </div>
          {showNarrowNudge && (
            <div class="nudge" role="note">
              <p>
                <strong>Want fewer options?</strong>{' '}
                {countParents
                  ? "Right now we're assuming 2 parents can go any time. Paint the times you're free and the rest fade out."
                  : "Right now every time counts. Paint the times you're free and the rest fade out."}
              </p>
              <div class="nudge-actions">
                <button type="button" class="btn btn-primary" onClick={() => setPaintMode(true)}>
                  🖌 Paint my free times
                </button>
                <button type="button" class="btn btn-quiet" onClick={() => set(() => ({ narrowNudgeDismissed: true }))}>
                  No thanks
                </button>
              </div>
            </div>
          )}
          {paintMode && (
            <p class="paint-hint" role="status">
              Painting{countParents ? ` with ${state.paintParents} parent${state.paintParents > 1 ? 's' : ''}` : ''}: drag
              to paint, start on a painted spot to erase. On touch screens, tap half-hours.
            </p>
          )}
          <Legend
            kids={kids}
            multiKid={multiKid}
            crossPool={crossPool}
            unpainted={state.availability.length === 0 && !showNarrowNudge}
          />
          <Calendar
            days={days}
            items={visible}
            blocks={state.availability}
            countParents={countParents}
            paintMode={paintMode}
            paintParents={state.paintParents}
            showKidNames={multiKid}
            onPaint={onPaint}
            onSelect={onSelect}
            emptyMessage={emptyMessage}
            setup={setupDone ? null : setup}
            onCrowded={setCrowded}
            onGoToQuestion={(which) => {
              if (narrow) setDrawerOpen(true);
              else setPanelCollapsed(false);
              requestAnimationFrame(() => goToQuestion(which));
            }}
          />
          <ToastRegion>
            {summaryOpen ? null : pickNote ? (
              <PickToast note={pickNote} onOpen={openSummary} onDismiss={() => setPickNote(null)} />
            ) : crowdHint === 'showing' && state.view === 'week' && !paintMode ? (
              <Toast
                id="crowded"
                text="The week is getting crowded."
                next="3-day view gives each class room for its name and time."
                action="Switch to 3 days"
                onAction={() => setView('3day')}
                onDismiss={() => setCrowdHint('done')}
                timeoutMs={15000}
              />
            ) : null}
          </ToastRegion>
          <Summary
            open={summaryOpen}
            onClose={() => setSummaryOpen(false)}
            selected={selected}
            kids={kids}
            plan={state}
            onRemoveAll={() => set(() => ({ selections: {} }))}
            onRemove={(id) =>
              set((s) => {
                const selections = { ...s.selections };
                delete selections[id];
                return { selections };
              })
            }
          />
        </main>
      </div>
    </div>
  );
}

function Legend({
  kids,
  multiKid,
  crossPool,
  unpainted,
}: {
  kids: ReturnType<typeof deriveKid>[];
  multiKid: boolean;
  crossPool: boolean;
  unpainted: boolean;
}) {
  return (
    <ul class="legend" aria-label="Legend">
      {kids.map((k) => (
        <li key={k.child.id} style={{ '--kid': k.child.color }}>
          <span class="swatch" aria-hidden="true" />
          {k.displayName}
        </li>
      ))}
      {multiKid && (
        <>
          <li>
            <span class="legend-outline combo" aria-hidden="true">
              <OutlineIcon kind="combo" />
            </span>
            {OUTLINE_LABEL.combo}
          </li>
          {crossPool && (
            <li>
              <span class="legend-outline split" aria-hidden="true">
                <OutlineIcon kind="split" />
              </span>
              {OUTLINE_LABEL.split}
            </li>
          )}
          <li>
            <span class="legend-outline near" aria-hidden="true">
              <OutlineIcon kind="near" />
            </span>
            {OUTLINE_LABEL.near}
          </li>
        </>
      )}
      <li>
        <span class="legend-dim" aria-hidden="true" />
        Faded: outside your availability, not enough parents, or clashes with a pick
      </li>
      {multiKid && unpainted && (
        <li class="legend-note">Assuming 2 parents are free any time. Paint your availability if that's not you.</li>
      )}
    </ul>
  );
}

/** Matches the drawer breakpoint in styles.css. */
const NARROW = '(max-width: 900px)';

/** Scroll a setup question's card into view, focus its first unanswered control, and flash it. */
function goToQuestion(which: SetupQuestion) {
  const card = document.getElementById(`q-${which}`);
  if (!card) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  const target = card.querySelector<HTMLElement>(which === 'pools' ? 'input[type=checkbox]' : '[data-needs-input]');
  target?.focus({ preventScroll: true });
  card.classList.remove('flash');
  void card.offsetWidth; // restart the animation on repeat clicks
  card.classList.add('flash');
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}
