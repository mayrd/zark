import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getVisibleFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    return el.offsetParent !== null || el.getClientRects().length > 0;
  });
}

function isTopmostModalDialog(dialogEl: HTMLElement): boolean {
  const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
  if (openDialogs.length === 0) return false;
  return openDialogs[openDialogs.length - 1] === dialogEl;
}

/**
 * Shared accessibility hook for aria-modal="true" dialogs:
 * - Moves initial focus into the dialog container on open.
 * - Traps Tab / Shift+Tab within the topmost modal dialog.
 * - Handles Escape in capture phase ONLY when this dialog is topmost, stopping propagation
 *   so Zen Mode and underlying listeners are not disturbed.
 * - Restores focus to the opener on close/unmount ONLY if focus is still inside the closing
 *   modal or on document.body (avoiding stealing focus from a newly opened sibling modal).
 */
export function useModalFocusAndEscape(
  open: boolean,
  dialogRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialogEl = dialogRef.current;
    if (!dialogEl) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    dialogEl.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTopmostModalDialog(dialogEl)) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getVisibleFocusableElements(dialogEl);
        if (focusables.length === 0) {
          e.preventDefault();
          dialogEl.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        if (!active || !dialogEl.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus({ preventScroll: true });
          return;
        }

        if (e.shiftKey) {
          if (active === first || active === dialogEl) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);

      const active = document.activeElement;
      const shouldRestore =
        !active || active === document.body || dialogEl.contains(active);
      if (
        shouldRestore &&
        previouslyFocused &&
        previouslyFocused.isConnected &&
        previouslyFocused !== document.body
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open, dialogRef]);
}
