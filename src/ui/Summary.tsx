import type { CalItem, KidInfo } from '../logic/model';
import { classScheduleIcs, downloadIcs, registrationReminderIcs } from '../logic/ics';
import { countOccurrences, formatDate, formatDays, formatLocalDateTime, formatRange } from '../logic/time';

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function Summary({
  selected,
  kids,
  onRemove,
}: {
  selected: CalItem[];
  kids: KidInfo[];
  onRemove: (childId: string) => void;
}) {
  if (selected.length === 0) return null;
  const unpicked = kids.filter((k) => k.groups.length > 0 && !selected.some((s) => s.kid.child.id === k.child.id));

  return (
    <section class="summary" aria-labelledby="summary-title">
      <h2 id="summary-title">Your picks</h2>
      <div class="summary-grid">
        {selected.map((item) => {
          const g = item.group;
          const kidName = item.kid.displayName;
          const url = g.program.registrationUrl ?? g.session.registrationUrl;
          const classes = g.program.classCount ?? countOccurrences(g.startDate, g.endDate, g.days);
          const opens = g.session.registrationOpens;
          const codes = g.sections.map((s) => s.courseCode).filter(Boolean);
          const base = `${slug(kidName)}-${slug(g.program.name)}`;
          return (
            <article class="pick" style={{ '--kid': item.kid.child.color }} key={item.key}>
              <header>
                <span class="swatch" aria-hidden="true" />
                <div>
                  <p class="pick-kid">{kidName}</p>
                  <h3>{g.program.name}</h3>
                </div>
                <button
                  type="button"
                  class="link"
                  aria-label={`Remove ${g.program.name} for ${kidName}`}
                  onClick={() => onRemove(item.kid.child.id)}
                >
                  Remove
                </button>
              </header>
              <dl>
                <dt>Where</dt>
                <dd>
                  {g.pool.name}
                  <br />
                  <span class="muted">{g.pool.address}</span>
                </dd>
                <dt>When</dt>
                <dd>
                  {formatDays(g.days)} {formatRange(g.start, g.end)}
                  <br />
                  <span class="muted">
                    {formatDate(g.startDate, false)} – {formatDate(g.endDate)} · {classes} classes
                  </span>
                </dd>
                {g.parentInWater && (
                  <>
                    <dt>Note</dt>
                    <dd>A parent joins in the water.</dd>
                  </>
                )}
                {codes.length > 0 && (
                  <>
                    <dt>{codes.length > 1 ? `${codes.length} sections` : 'Course'}</dt>
                    <dd>{codes.join(', ')}</dd>
                  </>
                )}
                {g.program.price !== undefined && (
                  <>
                    <dt>Price</dt>
                    <dd>${g.program.price.toFixed(2)}</dd>
                  </>
                )}
                <dt>Registration</dt>
                <dd>
                  {opens ? (
                    <strong>Opens {formatLocalDateTime(opens)}</strong>
                  ) : (
                    <span class="muted">The pool hasn't said when it opens. Check its site.</span>
                  )}
                </dd>
              </dl>
              <div class="pick-actions">
                <a class="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer">
                  Register ↗
                </a>
                {opens && (
                  <button
                    type="button"
                    class="btn"
                    onClick={() => downloadIcs(`register-${base}.ics`, registrationReminderIcs(g, kidName))}
                  >
                    ⏰ Registration reminder (.ics)
                  </button>
                )}
                <button
                  type="button"
                  class="btn"
                  onClick={() => downloadIcs(`${base}-schedule.ics`, classScheduleIcs(g, kidName))}
                >
                  📅 Class schedule (.ics)
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {unpicked.length > 0 && (
        <p class="hint">Still to pick: {unpicked.map((k) => k.displayName).join(', ')}.</p>
      )}
    </section>
  );
}
