import { useEffect, useRef, useState } from 'preact/hooks';
import type { CSSProperties, TargetedPointerEvent } from 'preact';
import type { AvailabilityBlock, Weekday } from '../types';
import { comboRuns, type CalItem } from '../logic/model';
import { isRangePainted } from '../logic/availability';
import { DAY_NAMES, DAY_SHORT, formatClock, formatDays, formatRange } from '../logic/time';

export const HOUR_START = 6;
export const HOUR_END = 21;
const HOUR_PX = 72;
const PX_PER_MIN = HOUR_PX / 60;
const DAY_START_MIN = HOUR_START * 60;
const DAY_END_MIN = HOUR_END * 60;

/** Star (great combo), fork (split across pools) and clock (near combo), drawn so they centre exactly. */
export function OutlineIcon({ kind }: { kind: 'combo' | 'split' | 'near' }) {
  if (kind === 'split')
    return (
      <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 14.5V8.5M8 8.5L3.2 3.5M8 8.5l4.8-5M3.2 3.5h3M3.2 3.5v3M12.8 3.5h-3M12.8 3.5v3"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  return kind === 'combo' ? (
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.6l1.95 4.2 4.6.5-3.45 3.1 1 4.6L8 11.7 3.9 14l1-4.6-3.45-3.1 4.6-.5z" fill="currentColor" />
    </svg>
  ) : (
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8" />
      <path d="M8 4.8V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </svg>
  );
}
export const OUTLINE_LABEL = {
  combo: 'Great combo: same pool, together or ≤30 min apart',
  split: 'Split: same time at two pools, a parent at each',
  near: 'Near combo: same pool, 31–60 min apart',
} as const;

/** Occupancy comes from the daily refresh, so it can be a day out of date. */
export const FULL_NOTE = 'Full at the last daily check. The booking site may have a waitlist or a newly opened spot.';

function listNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

interface Props {
  days: Weekday[];
  items: CalItem[];
  blocks: AvailabilityBlock[];
  countParents: boolean;
  paintMode: boolean;
  paintParents: 1 | 2;
  showKidNames: boolean;
  onPaint: (days: Weekday[], start: number, end: number, parents: 0 | 1 | 2) => void;
  onSelect: (item: CalItem) => void;
  emptyMessage: string | null;
  /** What's been answered so far, or null once the calendar can show classes. */
  setup: { pools: boolean; ages: boolean } | null;
  /** Bring a setup question into view (opening the drawer on narrow screens). */
  onGoToQuestion: (which: SetupQuestion) => void;
  /** Called with whether class cards are squeezed too narrow to read. */
  onCrowded?: (crowded: boolean) => void;
}

/** Cards narrower than this (px) can't show more than a letter or two. */
const CROWDED_CARD_PX = 40;
/** How many such cards make the view feel crowded rather than having one busy slot. */
const CROWDED_MIN_CARDS = 3;

export type SetupQuestion = 'pools' | 'ages';

interface Box {
  start: number;
  end: number;
  /** How many card-widths the unit needs (a combo run with side-by-side classes needs more). */
  weight: number;
}

interface Slot<T> {
  unit: T;
  /** Fractions of the parent's width. */
  left: number;
  width: number;
}

/** Google-Calendar-style side-by-side layout; wider units get proportionally wider lanes. */
function layoutLanes<T extends Box>(units: T[]): Slot<T>[] {
  const sorted = [...units].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Slot<T>[] = [];
  let cluster: { unit: T; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const weights = laneEnds.map(() => 0);
    for (const c of cluster) weights[c.lane] = Math.max(weights[c.lane], c.unit.weight);
    const total = weights.reduce((x, y) => x + y, 0);
    for (const c of cluster) {
      const before = weights.slice(0, c.lane).reduce((x, y) => x + y, 0);
      out.push({ unit: c.unit, left: before / total, width: weights[c.lane] / total });
    }
    cluster = [];
    laneEnds = [];
  };
  for (const u of sorted) {
    if (u.start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    let lane = laneEnds.findIndex((end) => end <= u.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(u.end);
    } else laneEnds[lane] = u.end;
    cluster.push({ unit: u, lane });
    clusterEnd = Math.max(clusterEnd, u.end);
  }
  flush();
  return out;
}

function describe(item: CalItem, day: Weekday, inRun: boolean): string {
  const g = item.group;
  const parts = [
    `${item.kid.displayName}: ${g.program.name}`,
    `${g.pool.name}`,
    `${formatDays(g.days)} ${formatRange(g.start, g.end)}`,
  ];
  if (g.sections.length > 1) parts.push(`${g.sections.length} identical sections`);
  if (g.full) parts.push(FULL_NOTE);
  if (g.parentInWater) parts.push('Parent in the water');
  if (inRun) parts.push(OUTLINE_LABEL.combo);
  else if (item.dayOutline[day] === 'split') parts.push(OUTLINE_LABEL.split);
  else if (item.dayOutline[day] === 'near') parts.push(OUTLINE_LABEL.near);
  if (item.unwatched.length > 0)
    parts.push(
      `Needs another adult to watch ${listNames(item.unwatched.map((k) => k.displayName))} while a parent is in the water with ${item.kid.displayName}`,
    );
  else if (!item.available) parts.push('Outside your availability');
  if (!item.compatible) parts.push("Clashes with another kid's selected class");
  parts.push(item.selected ? 'Selected — click to unselect' : 'Click to select');
  return parts.join('\n');
}

interface Drag {
  pointerId: number;
  startDay: number;
  startSlot: number;
  day: number;
  slot: number;
  erase: boolean;
}

export function Calendar(props: Props) {
  const { days, items, blocks, countParents, paintMode, paintParents } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 2.5 * HOUR_PX;
  }, []);

  // Measure the laid-out cards, again whenever the calendar is resized.
  const onCrowded = useRef(props.onCrowded);
  onCrowded.current = props.onCrowded;
  useEffect(() => {
    const cols = colsRef.current;
    if (!cols) return;
    const check = () => {
      const squeezed = [...cols.querySelectorAll<HTMLElement>('.event')].filter(
        (e) => e.getBoundingClientRect().width < CROWDED_CARD_PX,
      ).length;
      onCrowded.current?.(squeezed >= CROWDED_MIN_CARDS);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(cols);
    return () => ro.disconnect();
  }, [items, days.length]);

  const effectiveParents = countParents ? paintParents : 1;

  const locate = (e: PointerEvent, step: number) => {
    const rect = colsRef.current!.getBoundingClientRect();
    const dayIdx = Math.min(days.length - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * days.length)));
    const minute = DAY_START_MIN + (e.clientY - rect.top) / PX_PER_MIN;
    const slot = Math.min(DAY_END_MIN - step, Math.max(DAY_START_MIN, Math.floor(minute / step) * step));
    return { dayIdx, slot };
  };

  const isPainted = (day: Weekday, start: number, end: number) =>
    isRangePainted(blocks, day, start, end, countParents ? effectiveParents : 'any');

  const onPointerDown = (e: TargetedPointerEvent<HTMLDivElement>) => {
    if (!paintMode || e.button > 0) return;
    if (e.pointerType === 'touch') {
      touchStart.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { dayIdx, slot } = locate(e, 15);
    setDrag({
      pointerId: e.pointerId,
      startDay: dayIdx,
      startSlot: slot,
      day: dayIdx,
      slot,
      erase: isPainted(days[dayIdx], slot, slot + 15),
    });
  };

  const onPointerMove = (e: TargetedPointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { dayIdx, slot } = locate(e, 15);
    if (dayIdx !== drag.day || slot !== drag.slot) setDrag({ ...drag, day: dayIdx, slot });
  };

  const onPointerUp = (e: TargetedPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      const t = touchStart.current;
      touchStart.current = null;
      if (!paintMode || !t) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10 || Date.now() - t.t > 600) return;
      // Tap toggles a half-hour cell.
      const { dayIdx, slot } = locate(e, 30);
      const day = days[dayIdx];
      props.onPaint([day], slot, slot + 30, isPainted(day, slot, slot + 30) ? 0 : effectiveParents);
      return;
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    const r = dragRect(drag);
    props.onPaint(days.slice(r.d0, r.d1 + 1), r.start, r.end, drag.erase ? 0 : effectiveParents);
    setDrag(null);
  };

  const dragRect = (d: Drag) => ({
    d0: Math.min(d.startDay, d.day),
    d1: Math.max(d.startDay, d.day),
    start: Math.min(d.startSlot, d.slot),
    end: Math.max(d.startSlot, d.slot) + 15,
  });

  const hours: number[] = [];
  for (let h = HOUR_START; h < HOUR_END; h++) hours.push(h);
  const bodyHeight = (HOUR_END - HOUR_START) * HOUR_PX;
  const preview = drag ? dragRect(drag) : null;

  return (
    <div class={`cal ${paintMode ? 'cal-painting' : ''} ${props.setup && !paintMode ? 'cal-locked' : ''}`} style={{ '--days': days.length } as CSSProperties}>
      <div class="cal-scroll" ref={scrollRef}>
        <div class="cal-inner">
          <div class="cal-head" role="row">
            <div class="cal-gutter" />
            {days.map((d) => (
              <div class="cal-dayname" role="columnheader" key={d}>
                <span class="long">{DAY_NAMES[d]}</span>
                <span class="short">{DAY_SHORT[d]}</span>
              </div>
            ))}
          </div>
          <div class="cal-body" style={{ height: `${bodyHeight}px` }}>
            <div class="cal-gutter cal-times" aria-hidden="true">
              {hours.map((h) => (
                <div class="cal-time" style={{ top: `${(h - HOUR_START) * HOUR_PX}px` }} key={h}>
                  {h === HOUR_START ? '' : formatClock(h * 60)}
                </div>
              ))}
            </div>
            <div
              class="cal-cols"
              ref={colsRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                setDrag(null);
                touchStart.current = null;
              }}
            >
              {days.map((d, di) => (
                <DayColumn
                  key={d}
                  day={d}
                  items={items.filter((i) => i.group.days.includes(d))}
                  blocks={blocks.filter((b) => b.day === d)}
                  countParents={countParents}
                  paintMode={paintMode}
                  showKidNames={props.showKidNames}
                  onSelect={props.onSelect}
                  preview={
                    preview && di >= preview.d0 && di <= preview.d1
                      ? { start: preview.start, end: preview.end, erase: drag!.erase }
                      : null
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      {props.setup && !paintMode && <SetupPrompt setup={props.setup} onGoTo={props.onGoToQuestion} />}
      {props.emptyMessage && !paintMode && (
        <div class="cal-empty" role="status">
          {props.emptyMessage}
        </div>
      )}
    </div>
  );
}

function SetupPrompt({ setup, onGoTo }: { setup: { pools: boolean; ages: boolean }; onGoTo: (which: SetupQuestion) => void }) {
  const steps: { key: SetupQuestion; done: boolean; label: string }[] = [
    { key: 'pools', done: setup.pools, label: 'Pick the pools that work for you' },
    { key: 'ages', done: setup.ages, label: "Enter your swimmers' levels or ages" },
  ];
  const next = steps.find((s) => !s.done)!;
  return (
    <div class="setup" role="status">
      <div class="setup-card">
        <p class="setup-title">Answer these questions first</p>
        <p class="hint wide-only">
          They're <span class="step">1</span> and <span class="step">2</span> on the left.
        </p>
        <ul class="setup-steps">
          {steps.map((s) => (
            <li class={s.done ? 'done' : ''} key={s.key}>
              <span class="setup-check" aria-hidden="true">
                {s.done ? '✓' : ''}
              </span>
              {s.done ? (
                s.label
              ) : (
                <button type="button" class="link setup-step" onClick={() => onGoTo(s.key)}>
                  {s.label}
                </button>
              )}
              <span class="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
            </li>
          ))}
        </ul>
        <p class="hint">Then the classes that fit show up here.</p>
        <button type="button" class="btn btn-primary setup-open" onClick={() => onGoTo(next.key)}>
          <span class="narrow-only">Open your details</span>
          <span class="wide-only">{next.key === 'pools' ? 'Start with pools' : 'Enter levels or ages'}</span>
        </button>
      </div>
    </div>
  );
}

function top(min: number) {
  return (Math.max(min, DAY_START_MIN) - DAY_START_MIN) * PX_PER_MIN;
}

/** Inset between a combo run's gold perimeter and its cards, in px. */
const RUN_PAD = 3;

interface CardBox extends Box {
  item: CalItem;
}

interface RunBox extends Box {
  cards: Slot<CardBox>[];
}

function isDim(item: CalItem) {
  return !item.selected && (!item.available || !item.compatible);
}

function DayColumn(props: {
  day: Weekday;
  items: CalItem[];
  blocks: AvailabilityBlock[];
  countParents: boolean;
  paintMode: boolean;
  showKidNames: boolean;
  onSelect: (i: CalItem) => void;
  preview: { start: number; end: number; erase: boolean } | null;
}) {
  const runs: RunBox[] = comboRuns(props.items, props.day).map((members) => {
    const cards = layoutLanes(members.map((item) => ({ item, start: item.group.start, end: item.group.end, weight: 1 })));
    return {
      cards,
      start: Math.min(...members.map((m) => m.group.start)),
      end: Math.max(...members.map((m) => m.group.end)),
      weight: Math.round(Math.max(...cards.map((c) => 1 / c.width))),
    };
  });
  const placed = layoutLanes(runs);

  const card = (item: CalItem, style: CSSProperties, inRun: boolean) => {
    const g = item.group;
    const solo = inRun ? null : item.dayOutline[props.day];
    const badge = inRun ? 'combo' : solo === 'split' || solo === 'near' ? solo : null;
    const cls = ['event', item.selected && 'selected', g.full && 'full', isDim(item) && 'dim', badge && badge !== 'combo' && `outline-${badge}`]
      .filter(Boolean)
      .join(' ');
    const text = describe(item, props.day, inRun);
    return (
      <button
        type="button"
        class={cls}
        key={item.key}
        tabIndex={props.paintMode ? -1 : 0}
        aria-pressed={item.selected}
        data-tip={props.paintMode ? undefined : text}
        aria-label={text.replace(/\n/g, '. ')}
        style={{ '--kid': item.kid.child.color, ...style } as CSSProperties}
        onClick={() => !props.paintMode && props.onSelect(item)}
      >
        <span class="ev-title">
          {badge && (
            <span class={`ev-badge ${badge}`} aria-hidden="true">
              <OutlineIcon kind={badge} />
            </span>
          )}
          {item.selected && <span aria-hidden="true">✓ </span>}
          {g.program.name}
          {g.sections.length > 1 && <span class="ev-count"> ×{g.sections.length}</span>}
        </span>
        {g.full && (
          <span class="ev-full" aria-hidden="true">
            Full
          </span>
        )}
        <span class="ev-meta">
          {formatRange(g.start, g.end)} · {g.pool.shortName}
          {props.showKidNames && <> · {item.kid.displayName}</>}
        </span>
      </button>
    );
  };

  const cardHeight = (item: CalItem) => Math.max(18, (item.group.end - item.group.start) * PX_PER_MIN - 2);

  return (
    <div class="cal-col" aria-label={DAY_NAMES[props.day]}>
      {props.blocks.map((b) => (
        <div
          class={`avail avail-${props.countParents ? b.parents : 1}`}
          style={{ top: `${top(b.start)}px`, height: `${(Math.min(b.end, DAY_END_MIN) - Math.max(b.start, DAY_START_MIN)) * PX_PER_MIN}px` }}
          key={`${b.start}-${b.end}`}
        >
          {props.countParents && (
            <span class="avail-label">
              {b.parents} parent{b.parents > 1 ? 's' : ''}
            </span>
          )}
        </div>
      ))}
      {props.preview && (
        <div
          class={`paint-preview ${props.preview.erase ? 'erase' : ''}`}
          style={{ top: `${top(props.preview.start)}px`, height: `${(props.preview.end - props.preview.start) * PX_PER_MIN}px` }}
        />
      )}
      {placed.map(({ unit: run, left, width }) => {
        const lane = { left: `calc(${left * 100}% + 1px)`, width: `calc(${width * 100}% - 3px)` };
        if (run.cards.length === 1) {
          const item = run.cards[0].unit.item;
          return card(item, { top: `${top(item.group.start)}px`, height: `${cardHeight(item)}px`, ...lane }, false);
        }
        const members = run.cards.map((c) => c.unit.item);
        const kids = [...new Set(members.map((m) => m.kid.displayName))];
        return (
          <div
            class={`combo-run ${members.every(isDim) ? 'dim' : ''}`}
            role="group"
            aria-label={`Great combo at ${members[0].group.pool.name} for ${kids.join(' and ')}`}
            key={members.map((m) => m.key).join('+')}
            style={{
              top: `${top(run.start) - RUN_PAD}px`,
              height: `${(run.end - run.start) * PX_PER_MIN + RUN_PAD * 2 - 2}px`,
              ...lane,
            }}
          >
            <div class="combo-run-inner">
              {run.cards.map(({ unit: { item }, left: l, width: w }) =>
                card(
                  item,
                  {
                    top: `${(item.group.start - run.start) * PX_PER_MIN}px`,
                    height: `${cardHeight(item)}px`,
                    left: `${l * 100}%`,
                    width: `calc(${w * 100}% - 2px)`,
                  },
                  true,
                ),
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
