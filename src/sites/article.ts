/** Reads a written tutorial on any website. Only runs after a click on the extension's icon. */
import { readDate, visibleDates } from '../core/dates.ts';
import { readBlocks, squash, type Piece } from './piece.ts';

const meta = (...names: string[]): string => {
  for (const name of names) {
    const value = document.querySelector(`meta[property="${name}"],meta[name="${name}"],meta[itemprop="${name}"]`)?.getAttribute('content');
    if (value) return squash(value);
  }
  return '';
};

/** Dates from the page's own description for search engines (JSON-LD), which most blogs have. */
function linkedData(): { published: string; updated: string } {
  const found = { published: '', updated: '' };
  const visit = (value: unknown, depth: number): void => {
    if (!value || typeof value !== 'object' || depth > 5) return;
    if (Array.isArray(value)) { for (const v of value) visit(v, depth + 1); return; }
    const item = value as Record<string, unknown>;
    if (/Article|Posting|HowTo|Course|WebPage|LearningResource/.test(String(item['@type']))) {
      if (!found.published && typeof item.datePublished === 'string') found.published = item.datePublished;
      if (!found.updated && typeof item.dateModified === 'string') found.updated = item.dateModified;
    }
    for (const v of Object.values(item)) visit(v, depth + 1);
  };
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(script.textContent ?? ''), 0); } catch { /* broken data on the page */ }
  }
  return found;
}

/** Some websites fill in "0001-01-01" or 1970 when they do not know the date. There were no tutorials on the web then. */
const EARLIEST = Date.UTC(1995, 0);

const valid = (...dates: string[]): string => {
  const date = dates.find((d) => /(?:19|20)\d\d/.test(d) && Date.parse(d) >= EARLIEST && Date.parse(d) <= Date.now());
  return date ? new Date(date).toISOString() : '';
};

/** Enough to be an article, and not just a teaser. */
const ENOUGH = 800;

/** The part of the page with the tutorial itself: the fullest <article>, else the main part, else everything. */
function readMain() {
  const size = (el: Element) => (el instanceof HTMLElement ? el.innerText.length : 0);
  const articles = [...document.querySelectorAll('article,[itemprop="articleBody"]')].map((el) => ({ el, n: size(el) })).sort((x, y) => y.n - x.n);
  let best = { root: document.body as Element, ...readBlocks(document.createElement('div')), length: -1 };
  for (const root of [articles[0]?.el, document.querySelector('main,[role="main"]'), document.body]) {
    if (!root) continue;
    const read = readBlocks(root, true);
    const length = read.segments.reduce((n, s) => n + s.text.length, 0);
    if (length > best.length) best = { root, ...read, length };
    if (length > ENOUGH) break;
  }
  return best;
}

/** "react dev/learn/react-hooks.html" becomes "react hooks | learn | react dev". */
function addressWords(): string {
  let path = location.pathname;
  try { path = decodeURIComponent(path); } catch { /* keep it as it is */ }
  const parts = [location.hostname.replace(/^www\./, ''), ...path.replace(/\.(html?|php|aspx?|jsp|md)$/i, '').split('/')];
  return parts.map((p) => squash(p.replace(/[-_.+]+/g, ' '))).filter(Boolean).reverse().join(' | ');
}

export function readArticle(): Piece {
  const { root, blocks, segments } = readMain();
  const data = linkedData();
  const time = root.querySelector('time[datetime]')?.getAttribute('datetime') ?? '';
  // Many blogs only show their date as text near the title, or have it in their address.
  const lines = visibleDates(segments.slice(0, 15).map((s) => s.text));
  const inAddress = readDate(location.pathname.replace(/\/(20\d\d)\/(\d{1,2})(?=\/|$)(?!\/\d{1,2}(?:\/|$))/, '/$1/$2/1'));
  const updated = valid(data.updated, meta('article:modified_time', 'og:updated_time', 'dateModified', 'last-modified'), lines.updated);
  const published = valid(data.published, meta('article:published_time', 'article:published', 'datePublished', 'publish_date', 'pubdate', 'dc.date.issued', 'dc.date', 'parsely-pub-date', 'date'), time, lines.published, inAddress);
  // The first heading of a page is often only the name of the website. The title of the tab says more.
  const heading = squash((root.querySelector('h1') ?? document.querySelector('h1'))?.textContent);
  const tab = squash(document.title) || meta('og:title');
  const title = tab.toLowerCase().includes(heading.toLowerCase()) ? tab : tab ? `${heading} | ${tab}` : heading;
  return {
    info: {
      id: location.href, medium: 'page', title, address: addressWords(),
      description: meta('description', 'og:description'), tags: [meta('keywords', 'article:tag')], channel: meta('author'), category: '',
      // Documentation often only says when it was last edited. That is the best date there is, then.
      published: published || updated, updated, lengthSeconds: 0,
    },
    segments, blocks, comments: [],
    place: (host) => document.documentElement.append(host),
  };
}
