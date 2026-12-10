import { useEffect, useRef, useState } from 'preact/hooks';
import { formatAgeRange, type LevelOption, type LevelSection } from '../logic/model';

interface Props {
  id: string;
  value: string | null;
  sections: LevelSection[];
  /** Levels with classes for the kid's age; the rest are marked. Null without an age. */
  levelsForAge: Set<string> | null;
  onChange: (level: string | null) => void;
  /** Marks the input as the next thing to fill in (the setup prompt focuses it). */
  needed?: boolean;
}

const searchWords = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function levelLabel(o: Pick<LevelOption, 'level' | 'alias'>): string {
  return o.alias ? `${o.level} · ${o.alias}` : o.level;
}

/**
 * A searchable level picker (an ARIA combobox). Each naming scheme is its own
 * section, so "Dolphin" at Oak Bay and "Y Dolphin" never get mixed up. The
 * list opens inline rather than floating, so it scrolls with the drawer.
 */
export function LevelPicker({ id, value, sections, levelsForAge, onChange, needed }: Props) {
  const [open, setOpen] = useState(false);
  /** What's typed; null until the parent types, so the whole list shows on open. */
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  /** Show levels outside the kid's age too. */
  const [showAll, setShowAll] = useState(false);
  const listId = `${id}-list`;
  const root = useRef<HTMLDivElement>(null);

  const selected = sections.flatMap((s) => s.options).find((o) => o.level === value) ?? null;
  const words = searchWords(query ?? '');
  const filtered = sections
    .map((s) => ({
      ...s,
      options: s.options.filter((o) => {
        if (levelsForAge !== null && !showAll && !levelsForAge.has(o.level) && o.level !== value) return false;
        // Each typed word must start a word of the level, its alias or a pool, so "swim 2" finds Swimmer 2 but not Swimmer 12.
        const text = searchWords([o.level, o.alias ?? '', ...o.poolNames].join(' '));
        return words.every((w) => text.some((t) => t.startsWith(w)));
      }),
    }))
    .filter((s) => s.options.length > 0);
  const hidden = levelsForAge === null || showAll ? 0 : sections.flatMap((s) => s.options).filter((o) => !levelsForAge.has(o.level)).length;
  const flat = filtered.flatMap((s) => s.options);
  const optionId = (i: number) => `${id}-opt-${i}`;

  // The list opens inline, often below the fold at the bottom of the panel: bring it into view.
  useEffect(() => {
    if (open) root.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => {
    if (open) return;
    setOpen(true);
    setQuery(null);
    setActive(Math.max(0, flat.findIndex((o) => o.level === value)));
  };
  const close = () => {
    setOpen(false);
    setQuery(null);
  };
  const choose = (o: LevelOption) => {
    onChange(o.level);
    close();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return show();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => Math.min(flat.length - 1, Math.max(0, a + step)));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (flat[active]) choose(flat[active]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  };

  let i = 0;
  return (
    <div class="level-picker" ref={root}>
      <div class="lp-field">
        <input
          id={id}
          class="input"
          role="combobox"
          data-needs-input={needed ? '' : undefined}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && flat[active] ? optionId(active) : undefined}
          autocomplete="off"
          spellcheck={false}
          placeholder="Search, e.g. Octopus"
          value={open && query !== null ? query : selected ? levelLabel(selected) : ''}
          onFocus={(e) => {
            show();
            e.currentTarget.select();
          }}
          onClick={show}
          onBlur={close}
          onInput={(e) => {
            setOpen(true);
            setQuery(e.currentTarget.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {selected && (
          <button type="button" class="lp-clear" aria-label="Clear level" onClick={() => onChange(null)}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        )}
      </div>
      {open && (
        // Keep focus in the input while clicking an option.
        <div id={listId} class="lp-list" role="listbox" aria-label="Swim levels" onMouseDown={(e) => e.preventDefault()}>
          {filtered.length === 0 && <div class="lp-empty">No level matches “{query}”.</div>}
          {hidden > 0 && (
            <button type="button" class="lp-more" onClick={() => setShowAll(true)}>
              Fits their age · Show {hidden} more
            </button>
          )}
          {filtered.map((s) => {
            const headId = `${id}-sec-${s.id}`;
            return (
              <div role="group" aria-labelledby={headId} key={s.id}>
                <div class="lp-head" id={headId}>
                  {s.name}
                  {s.poolNames.join(', ') !== s.name && <span class="lp-pools"> · {s.poolNames.join(', ')}</span>}
                </div>
                {s.options.map((o) => {
                  const n = i++;
                  const otherAge = levelsForAge !== null && !levelsForAge.has(o.level);
                  const somePools = o.poolNames.length < s.poolNames.length;
                  return (
                    <div
                      key={o.level}
                      id={optionId(n)}
                      role="option"
                      aria-selected={o.level === value}
                      class={`lp-opt ${n === active ? 'active' : ''} ${otherAge ? 'other-age' : ''}`}
                      onMouseMove={() => n !== active && setActive(n)}
                      onClick={() => choose(o)}
                    >
                      <span>{levelLabel(o)}</span>
                      <span class="lp-note">
                        {[
                          formatAgeRange(o.ageMinMonths, o.ageMaxMonths),
                          somePools && o.poolNames.join(', '),
                          otherAge && 'not for their age',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
