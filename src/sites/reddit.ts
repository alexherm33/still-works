/**
 * Everything that depends on how Reddit is built.
 * Reddit shows automated browsers a "prove your humanity" page, so these selectors are tested on a copy of its structure, not on the live site.
 */
import type { ReaderComment } from '../core/types.ts';
import { readBlocks, squash, type Piece } from './piece.ts';

const SELECT = { post: 'shreddit-post', body: '[slot="text-body"]', comment: 'shreddit-comment', commentBody: '[slot="comment"]' } as const;
/** Shorter posts are questions or links, not instructions. */
const MIN_TEXT = 200;

const isPost = (): boolean => /^\/r\/[^/]+\/comments\//.test(location.pathname);

const date = (value: string | null | undefined): string => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : '');

export const whyUnread = (): string => (isPost()
  ? 'No text was found in this post or its replies. If you do see text, Reddit has changed its page and the extension needs an update.'
  : 'Open a post to check it.');

export function read(): Piece[] {
  if (!isPost()) return [];
  const post = document.querySelector(SELECT.post);
  if (!post) return [];
  const title = squash(post.getAttribute('post-title')) || document.title;
  const topics = [(post.getAttribute('subreddit-name') ?? location.pathname.split('/')[2] ?? '').toLowerCase()];
  const info = { medium: 'post' as const, title, topics, description: '', tags: [], channel: '', category: '', lengthSeconds: 0 };
  const answers = [...document.querySelectorAll(SELECT.comment)];
  const textOf = (c: Element) => c.querySelector(`:scope > ${SELECT.commentBody}`);
  const comments = answers.map((c): ReaderComment => ({
    id: c.getAttribute('thingid') ?? '', author: `u/${c.getAttribute('author') ?? 'unknown'}`, text: squash(textOf(c)?.textContent), url: new URL(c.getAttribute('permalink') ?? '', location.origin).href,
  })).filter((c) => c.text);

  const pieces: Piece[] = [];
  const body = post.querySelector(SELECT.body);
  if (body && squash(body.textContent).length >= MIN_TEXT) {
    pieces.push({ info: { ...info, id: post.id, published: date(post.getAttribute('created-timestamp')) }, ...readBlocks(body), comments, place: (host) => body.prepend(host) });
  }
  // The useful instructions are often in the replies. Those only get a badge when something in them has changed.
  for (const c of answers) {
    const text = textOf(c);
    if (c.getAttribute('depth') !== '0' || !text) continue;
    const published = date(c.getAttribute('created') ?? c.querySelector('time[datetime]')?.getAttribute('datetime') ?? post.getAttribute('created-timestamp'));
    pieces.push({ info: { ...info, medium: 'answer', id: c.getAttribute('thingid') ?? '', published }, ...readBlocks(text), comments: [], place: (host) => text.prepend(host), quiet: true });
  }
  return pieces;
}
