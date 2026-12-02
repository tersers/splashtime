import { useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

export interface ToastProps {
  /** Changes when the toast should restart its timer and slide in again. */
  id: number | string;
  text: string;
  next?: string | null;
  action: string;
  onAction: () => void;
  onDismiss: () => void;
  /** Dismisses itself after this long. */
  timeoutMs?: number;
}

/** A short note at the bottom of the screen with one action. */
export function Toast({ id, text, next, action, onAction, onDismiss, timeoutMs = 8000 }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onDismiss, timeoutMs);
    return () => clearTimeout(t);
  }, [id]);

  return (
    <div class="toast" key={id}>
      <p>
        <strong>{text}</strong>
        {next && <span class="toast-next">{next}</span>}
      </p>
      <button type="button" class="btn toast-action" onClick={onAction}>
        {action}
      </button>
      <button type="button" class="toast-close" aria-label="Dismiss" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}

/** Where toasts appear; announced politely to screen readers. */
export function ToastRegion({ children }: { children?: ComponentChildren }) {
  return (
    <div class="toast-region" role="status" aria-live="polite">
      {children}
    </div>
  );
}
