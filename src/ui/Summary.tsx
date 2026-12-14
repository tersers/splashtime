import { useEffect, useRef, useState } from 'preact/hooks';
import type { CalItem, KidInfo } from '../logic/model';
import { allPicksIcs, classScheduleIcs, downloadIcs, registrationReminderIcs } from '../logic/ics';
import { planUrl, type PlanState } from '../logic/share';
import { countOccurrences, formatDate, formatDays, formatLocalDateTime, formatRange } from '../logic/time';
import { Toast } from './Toast';

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Kids who have classes to choose from but no pick yet. */
export function unpickedKids(selected: CalItem[], kids: KidInfo[]) {
  return kids.filter((k) => k.groups.length > 0 && !selected.some((s) => s.kid.child.id === k.child.id));
}

/** Top-bar button that opens the picks summary, showing how many swimmers have a pick. */
export function PicksButton({ selected, kids, onOpen }: { selected: CalItem[]; kids: KidInfo[]; onOpen: () => void }) {
  const total = selected.length + unpickedKids(selected, kids).length;
  const count = total > 1 ? `${selected.length}/${total}` : String(selected.length);
  return (
    <button
      type="button"
      class={`btn picks-btn ${selected.length > 0 ? 'btn-primary' : ''}`}
      aria-haspopup="dialog"
      aria-label={`Your picks: ${selected.length} of ${total} swimmer${total === 1 ? '' : 's'} picked`}
      onClick={onOpen}
    >
      <span aria-hidden="true">📋</span>
      <span class="picks-label">Your picks</span>
      {/* Keyed on the count so the badge pops each time a pick is added or removed. */}
      <span class="picks-count" key={selected.length} aria-hidden="true">
        {count}
      </span>
    </button>
  );
}

const LINK_HELP = [
  'Nothing is saved on a server',
  "The link itself holds your plan: your swimmers' names and ages, pools, picks and free times. Splashtime keeps no copy, so the link is the only way back to this plan.",
  'Anyone with the link can open it. Your postal code and location are left out.',
].join('\n');

/** Phones and tablets get the system share sheet; everything else copies the link. */
function canShare() {
  return typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Share or copy a link that reopens these picks, and download them all as one calendar file. */
function ShareBar({ plan, selected }: { plan: PlanState; selected: CalItem[] }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (status === 'idle') return;
    const t = setTimeout(() => setStatus('idle'), 2500);
    return () => clearTimeout(t);
  }, [status]);
  const share = canShare();

  const onLink = async () => {
    const url = await planUrl(plan);
    if (share) {
      try {
        await navigator.share({ title: 'Swim lesson picks', text: 'Our swim lesson picks on Splashtime', url });
      } catch {
        // Closing the share sheet rejects too; nothing to report.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('failed');
      prompt('Copy this link:', url);
    }
  };

  return (
    <div class="share-bar">
      <button type="button" class="btn btn-primary" onClick={onLink}>
        <span aria-hidden="true">🔗</span> {share ? 'Share link' : status === 'copied' ? 'Link copied' : 'Copy link'}
      </button>
      <button
        type="button"
        class="help-tip"
        aria-label={`About the link. ${LINK_HELP.replace(/\n/g, '. ')}`}
        data-tip={LINK_HELP}
        data-tip-tap
      >
        ?
      </button>
      {selected.length > 1 && (
        <button
          type="button"
          class="btn"
          onClick={() =>
            downloadIcs('swim-lessons.ics', allPicksIcs(selected.map((i) => ({ group: i.group, kidName: i.kid.displayName }))))
          }
        >
          <span aria-hidden="true">📅</span> Add all to calendar (.ics)
        </button>
      )}
      <span class="sr-only" role="status">
        {status === 'copied' ? 'Link copied.' : status === 'failed' ? "Couldn't copy the link automatically." : ''}
      </span>
    </div>
  );
}

/** Modal summary of every pick, with registration links and calendar downloads. */
export function Summary({
  open,
  onClose,
  selected,
  kids,
  onRemove,
  onRemoveAll,
  plan,
}: {
  plan: PlanState;
  open: boolean;
  onClose: () => void;
  selected: CalItem[];
  kids: KidInfo[];
  onRemove: (childId: string) => void;
  onRemoveAll: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  const unpicked = unpickedKids(selected, kids);

  return (
    <dialog
      ref={ref}
      class="summary"
      aria-labelledby="summary-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself, outside its content box.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div class="summary-head">
        <h2 id="summary-title">Your picks</h2>
        <div class="summary-head-actions">
          {selected.length > 1 && (
            <button
              type="button"
              class="btn btn-quiet"
              onClick={() => confirm(`Remove all ${selected.length} picks?`) && onRemoveAll()}
            >
              Remove all
            </button>
          )}
          <button type="button" class="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      {selected.length === 0 && (
        <p class="summary-empty">
          Nothing picked yet. Click a class on the calendar to pick it for a swimmer, then come back here for registration
          dates, links and calendar reminders.
        </p>
      )}
      {selected.length > 0 && <ShareBar plan={plan} selected={selected} />}
      {selected.length > 0 && <div class="summary-grid">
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
                    {formatDate(g.startDate, false)} – {formatDate(g.endDate)} · {classes} {classes === 1 ? 'class' : 'classes'}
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
                {g.spotsLeft !== undefined && (
                  <>
                    <dt>Spaces</dt>
                    <dd>
                      {g.full ? (
                        <>
                          <span class="pick-full">Full</span> at the last daily check. The booking site may have a waitlist.
                        </>
                      ) : (
                        <>
                          {g.spotsLeft} left at the last daily check
                        </>
                      )}
                    </dd>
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
                  {g.pool.registrationNote && (
                    <>
                      <br />
                      {g.pool.registrationNote}
                    </>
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
      </div>}
      {selected.length > 0 && unpicked.length > 0 && (
        <p class="hint">Still to pick: {unpicked.map((k) => k.displayName).join(', ')}.</p>
      )}
    </dialog>
  );
}

export interface PickNote {
  /** Changes on every pick, so a repeat pick restarts the timer and the slide-in. */
  id: number;
  text: string;
  next: string | null;
}

/** Short note after a pick, pointing at the summary. */
export function PickToast({ note, onOpen, onDismiss }: { note: PickNote; onOpen: () => void; onDismiss: () => void }) {
  return <Toast id={note.id} text={note.text} next={note.next} action="See your picks" onAction={onOpen} onDismiss={onDismiss} />;
}
