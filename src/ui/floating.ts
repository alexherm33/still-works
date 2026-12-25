import type { AppConfig } from '../core/types.ts';
import { isDark } from '../sites/piece.ts';
import type { View } from './view.ts';

/** Shows a view in the corner of the page. Escape, the cross and a second click on the icon close it. Returns the closer. */
export function openFloating(view: View, apps: AppConfig[], current: string, onPick: (id: string) => void): () => void {
  const before = document.activeElement;
  // Listens on the whole page and first, because the focus may be anywhere after a choice or a click.
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
  const close = () => {
    document.removeEventListener('keydown', onKey, true);
    view.host.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  };
  view.float(apps, current, onPick, close);
  document.addEventListener('keydown', onKey, true);
  view.host.addEventListener('still-works-close', close);
  view.setDark(isDark(document.body));
  document.documentElement.append(view.host);
  return close;
}

/** Closes the panel in the corner when it is open. */
export function closeFloating(): boolean {
  const open = document.querySelector('[data-still-works][data-float]');
  open?.dispatchEvent(new Event('still-works-close'));
  return Boolean(open);
}
