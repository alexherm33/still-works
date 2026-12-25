import type { ReaderComment, Segment, TutorialInfo } from '../core/types.ts';

/** One thing on a page that gets its own verdict: an article, a Stack Overflow answer, a Reddit post. */
export interface Piece {
  info: TutorialInfo;
  segments: Segment[];
  /** The element behind each segment; `Segment.start` is its position in this list. */
  blocks: Element[];
  comments: ReaderComment[];
  /** Puts the badge in its place. */
  place(host: HTMLElement): void;
  /** Only show a badge when something is wrong, to keep long pages calm. */
  quiet?: boolean;
}

const SKIP = 'script,style,noscript,template,svg,nav,footer,aside,button,select,textarea,input,[hidden],[aria-hidden="true"],[data-still-works]';
/** A menu or a list of other articles: many links and hardly any other text. */
function isMenu(el: Element): boolean {
  if (!/^(UL|OL|DL|DIV|SECTION|TABLE)$/.test(el.tagName)) return false;
  const links = el.getElementsByTagName('a');
  if (links.length < 8) return false;
  let linked = 0;
  for (const a of links) linked += squash(a.textContent).length;
  return linked >= squash(el.textContent).length * 0.8;
}

/** Reader comments on blogs are not part of the article. */
const COMMENTS = '#comments,.comments,.comment-list,.comments-area,#disqus_thread';
const MAX_TEXT_NODES = 20_000;

/**
 * Splits everything readable below `root` into paragraphs, lines of code blocks included.
 * Works by layout and not by tag names, so it also reads sites that build everything out of <div> and <span>.
 */
export function readBlocks(root: Element, skipMenus = false): { segments: Segment[]; blocks: Element[] } {
  const isBlock = new Map<Element, boolean>();
  const block = (el: Element): boolean => {
    let known = isBlock.get(el);
    if (known === undefined) isBlock.set(el, (known = !/^(inline|contents)/.test(getComputedStyle(el).display)));
    return known;
  };
  const home = (node: Node): Element => {
    const pre = node.parentElement!.closest('pre');
    if (pre && root.contains(pre)) return pre;
    let el = node.parentElement!;
    while (el !== root && el.parentElement && !block(el)) el = el.parentElement;
    return el;
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeName === 'BR') return NodeFilter.FILTER_ACCEPT;
    const el = node as Element;
    if (el.matches(SKIP) || el.matches(COMMENTS) || getComputedStyle(el).display === 'none' || (skipMenus && isMenu(el))) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_SKIP;
  });
  const blocks: Element[] = [];
  const texts: string[] = [];
  for (let n = 0; n < MAX_TEXT_NODES && walker.nextNode(); n++) {
    const el = home(walker.currentNode);
    const text = walker.currentNode.nodeValue ?? ' ';
    // Highlighted code often has its spaces in pieces of their own. Between paragraphs they mean nothing.
    if (!text.trim()) { if (blocks.at(-1) === el) texts[texts.length - 1] += ' '; continue; }
    if (blocks.at(-1) !== el) { blocks.push(el); texts.push(''); }
    texts[texts.length - 1] += text;
  }
  return { blocks, segments: texts.map((text, start) => ({ start, text: text.replace(/\s+/g, ' ').trim() })) };
}

/** Scrolls to a paragraph and outlines it for a moment. */
export function showBlock(el: Element | undefined): void {
  if (!(el instanceof HTMLElement)) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  el.animate([{ outline: '2px solid #c98a00', outlineOffset: '4px' }, { outline: '2px solid #c98a00', outlineOffset: '4px', offset: 0.8 }, { outline: '2px solid transparent', outlineOffset: '4px' }], { duration: 2600 });
}

/** Whether the page is dark at this spot. Measured, because every site has its own way of switching. */
export function isDark(at: Element): boolean {
  for (let el: Element | null = at; el; el = el.parentElement) {
    const [r = 0, g = 0, b = 0, a = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    if (a > 0.5) return r * 0.299 + g * 0.587 + b * 0.114 < 110;
  }
  return false;
}

export const squash = (text: string | null | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();
