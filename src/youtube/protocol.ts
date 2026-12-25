/** Names of the two DOM events between the content script and the script in the page itself. */
export const ASK = 'still-works:ask';
export const ANSWER = 'still-works:answer';

export type Ask = { type: 'video'; id: string } | { type: 'seek'; seconds: number };

/** What page-bridge.ts copies out of YouTube's player. */
export interface PlayerFacts {
  id: string;
  title: string;
  description: string;
  tags: string[];
  channel: string;
  category: string;
  published: string;
  lengthSeconds: number;
  hasCaptions: boolean;
}
