/**
 * Everything that depends on how Stack Overflow is built. Selectors were last checked on 25 December 2026.
 * Each one has a second choice, based on the descriptions for search engines (itemprop), for when the layout changes.
 */
import type { ReaderComment } from '../core/types.ts';
import { readBlocks, squash, type Piece } from './piece.ts';

const SELECT = {
  title: ['#question-header h1', 'main h1', 'h1'],
  tag: ['.question .post-tag', '#question a[href*="/questions/tagged/"]', '[itemtype$="/Question"] a[rel="tag"]', 'main a[rel="tag"]'],
  answer: ['.answer[data-answerid]', '[itemprop="acceptedAnswer"],[itemprop="suggestedAnswer"]', '[id^="answer-"]'],
  body: ['.js-post-body', '[itemprop="text"]', '.s-prose'],
  time: ['.user-action-time .relativetime', 'time[datetime],[itemprop="dateCreated"]'],
  comment: '.js-comment', commentText: '.comment-copy', commentAuthor: '.comment-user', commentLink: '.comment-link',
} as const;

/** The elements of the first selector that finds any. */
function all(root: ParentNode, selectors: readonly string[]): Element[] {
  for (const selector of selectors) {
    const found = [...root.querySelectorAll(selector)];
    if (found.length) return found;
  }
  return [];
}

const onQuestion = (): boolean => /^\/questions\/\d+/.test(location.pathname);
const answers = (): Element[] => { const found = all(document, SELECT.answer); return found.filter((a) => !found.some((b) => b !== a && b.contains(a))); };

/** "2022-03-29 20:29:10Z", or a normal ISO date. */
const date = (el: Element | undefined): string => {
  const written = el?.getAttribute('datetime') ?? el?.getAttribute('title') ?? '';
  const t = Date.parse(written.slice(0, 20).replace(' ', 'T'));
  return Number.isNaN(t) ? '' : new Date(t).toISOString();
};

export const whyUnread = (): string => (onQuestion()
  ? 'No answers were found on this page. If you do see answers, Stack Overflow has changed its page and the extension needs an update.'
  : 'Open a question to check its answers.');

/** Every answer is judged on its own, by its own date. */
export function read(): Piece[] {
  if (!onQuestion()) return [];
  const title = squash(all(document, SELECT.title)[0]?.textContent);
  // The window title starts with the main tag: "python - What does yield do?"
  const main = /^(\S+) - /.exec(document.title)?.[1];
  const topics = [...new Set([...all(document, SELECT.tag).map((t) => squash(t.textContent).toLowerCase()), ...(main ? [main.toLowerCase()] : [])])];
  return answers().flatMap((answer): Piece[] => {
    const body = all(answer, SELECT.body)[0];
    if (!body) return [];
    const times = all(answer, SELECT.time).filter((t) => !t.closest(SELECT.comment));
    const edited = times.find((t) => t.closest('a[href*="/revisions"]'));
    const { blocks, segments } = readBlocks(body);
    const comments = [...answer.querySelectorAll(SELECT.comment)].map((c): ReaderComment => ({
      id: c.id, author: squash(c.querySelector(SELECT.commentAuthor)?.textContent) || 'Someone', text: squash(c.querySelector(SELECT.commentText)?.textContent),
      url: new URL(c.querySelector(SELECT.commentLink)?.getAttribute('href') ?? `#${c.id}`, location.href).href,
    })).filter((c) => c.text);
    return [{
      info: { id: `answer-${answer.getAttribute('data-answerid') ?? answer.id}`, medium: 'answer', title, topics, description: '', tags: [], channel: '', category: '', published: date(times.find((t) => t !== edited)), updated: date(edited), lengthSeconds: 0 },
      segments, blocks, comments, place: (host) => body.before(host),
    }];
  });
}
