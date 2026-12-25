/** After an update or a reload of the extension, pages that were already open keep an old copy of it that no longer works. */
import type { View } from './view.ts';

/** False in such an old copy. */
export const alive = (): boolean => Boolean(chrome.runtime?.id);

/** Reloading by itself could throw away something the user is typing, so this only asks. */
export function askReload(view: View): void {
  view.message('Still Works? was installed or updated after this page was opened. Reload the page to use it here.', { label: 'Reload page', run: () => location.reload() });
}
