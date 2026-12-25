import type { AppPack, Segment, Transcript, ReaderComment, TutorialInfo } from '../src/core/types.ts';
import { packById } from '../src/data.ts';

export const blender = packById('blender') as AppPack;
export const unity = packById('unity') as AppPack;
export const unreal = packById('unreal') as AppPack;
export const godot = packById('godot') as AppPack;

export const video = (o: Partial<TutorialInfo> = {}): TutorialInfo => ({
  id: 'abcdefghijk', title: 'Blender Beginner Tutorial', description: '', tags: ['blender', 'tutorial'], channel: 'Someone', category: 'Education', published: '', lengthSeconds: 600, ...o,
});
/** One caption line every five seconds. */
export const lines = (...text: string[]): Segment[] => text.map((t, i) => ({ start: i * 5, text: t }));
export const spoken = (...text: string[]): Transcript => ({ state: 'ok', segments: lines(...text) });
export const none: Transcript = { state: 'none', segments: [] };
let n = 0;
export const comment = (text: string, author = `@user${++n}`): ReaderComment => ({ id: `c${++n}`, author, text, url: '' });
