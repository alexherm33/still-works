import type { Medium } from './types.ts';

/** The same facts, said in the words that fit the place. */
export const WORDS: Record<Medium, { it: string; text: string; dated: string; date: string; comments: string }> = {
  video: { it: 'video', text: 'transcript', dated: 'uploaded', date: 'upload date', comments: 'comments' },
  page: { it: 'page', text: 'text', dated: 'written', date: 'date on the page', comments: 'comments' },
  answer: { it: 'answer', text: 'answer', dated: 'written', date: 'date of the answer', comments: 'comments on this answer' },
  post: { it: 'post', text: 'post', dated: 'posted', date: 'date of the post', comments: 'comments' },
  text: { it: 'text', text: 'text', dated: 'written', date: 'year', comments: 'comments' },
};
