import type { AppConfig } from '../core/types.ts';
import { isDark } from '../sites/piece.ts';
import type { View } from './view.ts';

/** Shows a view in the corner of the page. Escape, the cross and a second click on the icon close it. Returns the closer. */
export function openFloating(view: View, apps: AppConfig[], current: string, onPick: (id: string) => void): () => void {
  const before = document.activeElement;
  // Listens on the whole page and first, because the focus may be anywhere after a choice or a click.
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
  let closed = false;
  const close = () => {
    closed = true;
    removed.disconnect();
    document.removeEventListener('keydown', onKey, true);
    view.host.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  };
  view.float(apps, current, onPick, close);
  document.addEventListener('keydown', onKey, true);
  view.host.addEventListener('still-works-close', close);
  view.setDark(isDark(document.body));
  const show = () => {
    // While a website has a real dialog open, such as a cookie window, only what is inside it can be clicked.
    const dialog = [...document.querySelectorAll('dialog:modal')].at(-1);
    (dialog ?? document.documentElement).append(view.host);
    // The top layer of the browser: above everything else, whatever number the website gave it.
    try { view.host.popover = 'manual'; view.host.showPopover(); } catch { /* it is still shown, only not above everything */ }
    dialog?.addEventListener('close', () => { if (view.host.isConnected) show(); }, { once: true });
  };
  show();
  // Some websites build their whole page again just after it loaded, and throw away what they do not know. Put the panel back then, but do not keep fighting.
  let again = 3;
  const removed = new MutationObserver(() => { if (!closed && !view.host.isConnected && again-- > 0) show(); });
  removed.observe(document, { childList: true, subtree: true });
  return close;
}

/** Closes the panel in the corner when it is open. */
export function closeFloating(): boolean {
  const open = document.querySelector('[data-still-works][data-float]');
  open?.dispatchEvent(new Event('still-works-close'));
  return Boolean(open);
}
