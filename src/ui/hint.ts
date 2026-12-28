import type { Hint } from '../core/hint.ts';
import { h } from './dom.ts';
import { COLORS } from './styles.ts';

/** One quiet line of text under a search result. Not a button: the result itself is already a link. */
export function hintLine({ text, explanation }: Hint): HTMLElement {
  const host = document.createElement('div');
  host.setAttribute('data-still-works-hint', '');
  host.attachShadow({ mode: 'open' }).append(
    h('style', {}, `${COLORS}:host{all:initial!important;display:block!important;margin:2px 0 0!important;font:400 12px/18px Roboto,Arial,sans-serif!important;color:var(--soft)!important}
span{direction:ltr;display:inline-block;padding-left:8px;border-left:2px solid var(--line);font-variant-numeric:tabular-nums}`),
    h('span', { title: explanation, 'aria-label': `${text}. ${explanation}`, role: 'note' }, text));
  return host;
}
