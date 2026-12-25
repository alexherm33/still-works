/** Reads a written tutorial on any website. Only runs after a click on the extension's icon. */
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

const valid = (...dates: string[]): string => {
  const date = dates.find((d) => d && !Number.isNaN(Date.parse(d)) && Date.parse(d) <= Date.now());
  return date ? new Date(date).toISOString() : '';
};

/** The part of the page with the tutorial itself: the fullest <article>, else the main part, else everything. */
function mainPart(): Element {
  const size = (el: Element) => squash(el.textContent).length;
  const articles = [...document.querySelectorAll('article,[itemprop="articleBody"]')].sort((a, b) => size(b) - size(a));
  const candidates = [articles[0], document.querySelector('main,[role="main"]')].filter((el): el is Element => Boolean(el) && size(el!) > 800);
  return candidates[0] ?? document.body;
}

export function readArticle(): Piece {
  const root = mainPart();
  const { blocks, segments } = readBlocks(root);
  const data = linkedData();
  const time = root.querySelector('time[datetime]')?.getAttribute('datetime') ?? '';
  const heading = squash(document.querySelector('h1')?.textContent);
  return {
    info: {
      id: location.href, medium: 'page', title: heading || meta('og:title') || document.title,
      description: `${document.title}\n${meta('description', 'og:description')}`, tags: [meta('keywords', 'article:tag')], channel: meta('author'), category: '',
      published: valid(data.published, meta('article:published_time', 'datePublished', 'date'), time),
      updated: valid(data.updated, meta('article:modified_time', 'og:updated_time', 'dateModified')), lengthSeconds: 0,
    },
    segments, blocks, comments: [],
    place: (host) => document.documentElement.append(host),
  };
}
