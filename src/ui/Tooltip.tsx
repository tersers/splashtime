import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/**
 * One shared tooltip for the whole page. Any element with a `data-tip`
 * attribute gets it on mouse hover or keyboard focus; lines are split on "\n"
 * and the first line is shown as a heading. It replaces the native `title`
 * tooltip, which is slow to appear and easy to miss.
 *
 * Add `data-tip-tap` to also open it with a click or tap (and close it with a
 * second one), for help icons that need to work on touch screens.
 *
 * It's a popover, so it shows in the top layer, above modal dialogs. It is
 * aria-hidden: elements that use it should carry their own aria-label with the
 * same text.
 */

/** Hover delay before the first tooltip appears. */
const SHOW_DELAY_MS = 120;
/** After one closes, moving onto another tip within this window shows it at once. */
const WARM_MS = 400;
/** Gap between the target and the tooltip, in px. */
const GAP = 8;
/** Minimum distance from the viewport edge, in px. */
const EDGE = 8;

function tipTarget(node: EventTarget | null): HTMLElement | null {
  return node instanceof Element ? node.closest<HTMLElement>('[data-tip]') : null;
}

export function Tooltip() {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [text, setText] = useState('');
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;
    let timer: number | undefined;
    let closedAt = 0;
    /** The open tip was opened (or pinned) by a click, so a second click closes it. */
    let tapped = false;

    const show = (el: HTMLElement, immediate: boolean) => {
      if (el === current) return;
      clearTimeout(timer);
      const open = () => {
        current = el;
        setTarget(el);
      };
      if (immediate || current || performance.now() - closedAt < WARM_MS) open();
      else timer = window.setTimeout(open, SHOW_DELAY_MS);
    };
    const hide = () => {
      clearTimeout(timer);
      if (current) closedAt = performance.now();
      current = null;
      tapped = false;
      setTarget(null);
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = tipTarget(e.target);
      if (el) show(el, false);
      else if (current || timer) hide();
    };
    const onOut = (e: PointerEvent) => {
      const from = tipTarget(e.target);
      if (from && !from.contains(e.relatedTarget as Node | null) && tipTarget(e.relatedTarget) !== from) {
        // Keep a keyboard-focused tip open when the mouse merely passes by.
        if (from !== document.activeElement || !from.matches(':focus-visible')) hide();
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = tipTarget(e.target);
      if (el && el.matches(':focus-visible')) show(el, true);
    };
    const onFocusOut = (e: FocusEvent) => {
      if (tipTarget(e.target) === current) hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && current) hide();
    };
    const onDown = (e: PointerEvent) => {
      // A tap elsewhere closes the tip; a tap on it is left for onClick to toggle.
      if (e.pointerType === 'touch' && tipTarget(e.target) !== current) hide();
    };
    const onClick = (e: MouseEvent) => {
      const el = tipTarget(e.target);
      if (!el?.hasAttribute('data-tip-tap')) return;
      if (el === current && tapped) hide();
      else {
        show(el, true);
        tapped = true;
      }
    };

    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('click', onClick);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, []);

  // Follow the target's text as it changes (e.g. "Click to select" → "Selected"),
  // and close if the target leaves the page.
  useEffect(() => {
    if (!target) return;
    const sync = () => {
      if (!target.isConnected || !target.dataset.tip) setTarget(null);
      else setText(target.dataset.tip);
    };
    sync();
    const attrs = new MutationObserver(sync);
    attrs.observe(target, { attributes: true, attributeFilter: ['data-tip'] });
    const removal = new MutationObserver(sync);
    removal.observe(document.body, { childList: true, subtree: true });
    return () => {
      attrs.disconnect();
      removal.disconnect();
    };
  }, [target]);

  // Place above the target, or below when there is no room; keep it on screen.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!target || !tip) {
      setPos(null);
      return;
    }
    // Re-raise each time so it sits above any dialog opened since.
    if (tip.matches(':popover-open')) tip.hidePopover();
    tip.showPopover();
    const r = target.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const below = r.top - GAP - h < EDGE && r.bottom + GAP + h <= vh - EDGE;
    const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, EDGE), vw - w - EDGE);
    const top = below ? r.bottom + GAP : Math.max(r.top - GAP - h, EDGE);
    setPos({ left, top, below });
  }, [target, text]);

  if (!target || !text) return null;
  const [head, ...rest] = text.split('\n');
  return (
    <div
      ref={tipRef}
      class={`tooltip ${pos ? 'shown' : ''} ${pos?.below ? 'below' : ''}`}
      style={pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : undefined}
      popover="manual"
      aria-hidden="true"
    >
      <div class="tooltip-head">{head}</div>
      {rest.map((line, i) => (
        <div class="tooltip-line" key={i}>
          {line}
        </div>
      ))}
    </div>
  );
}
