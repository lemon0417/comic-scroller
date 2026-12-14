import { cn } from "@utils/cn";
import {
  type FocusEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export type ToastTone = "success" | "error" | "info";

export const TOAST_AUTO_DISMISS_MS = 4000;

/** Errors stay until dismissed; other notices close on their own. */
export function getNoticeAutoDismissMs(tone: ToastTone) {
  return tone === "error" ? undefined : TOAST_AUTO_DISMISS_MS;
}

type ToastRegionProps = {
  children?: ReactNode;
};

/**
 * Fixed, always-mounted live region for toasts, so screen readers announce
 * toasts added later.
 */
export function ToastRegion({ children }: ToastRegionProps) {
  return createPortal(
    <section className="ds-toast-region" aria-label="通知" aria-live="polite">
      {children}
    </section>,
    document.body,
  );
}

type ToastProps = {
  tone?: ToastTone;
  title: ReactNode;
  description?: ReactNode;
  /** Custom actions replace the close button; one of them must dismiss. */
  actions?: ReactNode;
  onDismiss?: () => void;
  /** Close after this many ms unless hovered or focused. */
  autoDismissMs?: number;
  className?: string;
};

export function Toast({
  tone = "info",
  title,
  description,
  actions,
  onDismiss,
  autoDismissMs,
  className,
}: ToastProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  const paused = hovered || focused;

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!autoDismissMs || paused) {
      return undefined;
    }
    const timeoutId = window.setTimeout(() => {
      onDismissRef.current?.();
    }, autoDismissMs);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [autoDismissMs, paused]);

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget;
    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return;
    }
    setFocused(false);
  };

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("ds-toast", `ds-toast-${tone}`, className)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
    >
      <div className="ds-toast__body">
        <p className="ds-toast__title">{title}</p>
        {description ? <p className="ds-toast__desc">{description}</p> : null}
        {actions ? <div className="ds-toast__actions">{actions}</div> : null}
      </div>
      {onDismiss && !actions ? (
        <button
          type="button"
          className="ds-toast__close"
          aria-label="關閉通知"
          onClick={onDismiss}
        />
      ) : null}
    </div>
  );
}
