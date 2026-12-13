export type ShareInviteResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export function canUseWebShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text) return false;

  // 1. Modern Clipboard API (HTTPS / localhost)
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (non-HTTPS LAN IPs, WebViews, permission denied)
    }
  }

  // 2. Hidden <textarea> execCommand('copy') fallback (LAN HTTP & iOS Safari safe)
  if (typeof document === 'undefined' || !document.body) return false;
  const previousActive = document.activeElement as HTMLElement | null;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);

  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
    previousActive?.focus?.({ preventScroll: true });
  }
}

export async function shareRoomInvite(opts: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareInviteResult> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const shareData = { title: opts.title, text: opts.text, url: opts.url };
    try {
      const canShare = typeof navigator.canShare !== 'function' || navigator.canShare(shareData);
      if (canShare) {
        await navigator.share(shareData);
        return 'shared';
      }
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name === 'AbortError') {
        return 'cancelled';
      }
      // Other errors (NotAllowedError, TypeError from canShare/share): fall through to clipboard copy
    }
  }

  const ok = await copyTextWithFallback(opts.url);
  return ok ? 'copied' : 'failed';
}
