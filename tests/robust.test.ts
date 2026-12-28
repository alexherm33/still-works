/** Strange input: things that go wrong on real computers and real websites, and must never cost someone the answer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../src/core/analyze.ts';
import { fingerprint, readCache, writeCache, type Store } from '../src/core/cache.ts';
import { aboutText, detectApp } from '../src/core/detect.ts';
import { findChangeIn } from '../src/core/match.ts';
import { newerTutorial } from '../src/core/newer.ts';
import { readProject } from '../src/core/project.ts';
import { excerpt } from '../src/core/text.ts';
import type { TranscriptState, TutorialInfo } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { localEndpoint, modelAddress } from '../src/settings.ts';

const react = packById('react')!;
const info = (over: Partial<TutorialInfo> = {}): TutorialInfo => ({ id: 'x', title: 'React tutorial', description: '', tags: [], channel: '', category: '', published: '2019-06-01', lengthSeconds: 600, ...over });
const base = (state: TranscriptState, text = 'then you call ReactDOM.render and that is it') => analyze({ pack: react, video: info(), userVersion: '19', transcript: { state, segments: [{ start: 3, text }] }, comments: [] });
const print = fingerprint(react, '19', '');

function memory(fail = false) {
  const kept: Record<string, unknown> = {};
  const store: Store = {
    get: async (key) => (key === null ? { ...kept } : key in kept ? { [key]: kept[key] } : {}),
    set: async (items) => { if (fail) throw new Error('Resource::kQuotaBytes quota exceeded'); Object.assign(kept, items); },
    remove: async (keys) => { for (const k of keys) delete kept[k]; },
  };
  return { kept, store };
}

test('a quote stays short in code without spaces and in Chinese', () => {
  const code = `${'a=1;b(2);'.repeat(5000)}ReactDOM.render(x);${'a=1;b(2);'.repeat(5000)}`;
  const found = findChangeIn(react.changes.find((c) => c.id === 'create-root-18')!, code)[0]!;
  const quote = excerpt(code, found.index, found.length);
  assert.ok(quote.length < 260 && quote.includes('ReactDOM.render'), String(quote.length));
  assert.ok(excerpt('教'.repeat(5000), 2000, 4).length < 260);
  assert.equal(excerpt('one two three four five', 8, 5, 3), '… two three four …', 'whole words, as before');
  assert.ok(!/\\ud/i.test(JSON.stringify(excerpt('😀'.repeat(300), 201, 2, 20))), 'no half emoji');
});

test('a full or damaged memory never stops a check', async () => {
  const full = memory(true);
  full.kept['video:old'] = { saved: 1 };
  full.kept.settings = { disabled: [] };
  await writeCache(full.store, 'v', react, print, base('ok'));
  assert.deepEqual(Object.keys(full.kept), ['settings'], 'makes room, and leaves the settings alone');

  const { kept, store } = memory();
  await writeCache(store, 'v', react, print, base('ok'));
  assert.ok(await readCache(store, 'v', react, print));
  const good = kept['video:v'] as object;
  for (const broken of ['text', 7, null, {}, { ...good, matches: undefined }, { ...good, finding: undefined }, { ...good, finding: {} }, { ...good, others: 5 }]) {
    kept['video:v'] = broken;
    assert.equal(await readCache(store, 'v', react, print), null, JSON.stringify(broken)?.slice(0, 60));
  }
});

test('a video without captions is checked again next time, because they often come later', async () => {
  const { kept, store } = memory();
  for (const state of ['none', 'failed', 'pending'] as const) await writeCache(store, 'v', react, print, base(state));
  assert.deepEqual(kept, {});
});

test('package.json: every way to write a range', () => {
  const read = (range: string) => readProject(JSON.stringify({ dependencies: { react: range } }), PACKS)!.map((r) => r.problem ?? (r.version || 'newest'))[0];
  const expected: Record<string, string> = { '>=17 <19': '18', '<19': '18', '<18.0.0': '17', '<=18': '18', '<=17.0.2': '17', '17 - 18': '18', '^18 || ^17': '18', '>=17 || ^16': 'newest', x: 'newest', '*': 'newest', '>=17': 'newest', '>= 17.0.0 < 18.0.0': '17', '18.x': '18', '~17.0.1': '17', 'file:../x': 'unreadable', '^0.14.0': 'unknown', 'workspace:* || ^18': '18' };
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((r) => [r, read(r)])), expected);
});

test('the address of a local model keeps what comes after a question mark', () => {
  const at = (url: string) => modelAddress(localEndpoint(url)!, 'models');
  assert.equal(at('http://localhost:11434/v1'), 'http://localhost:11434/v1/models');
  assert.equal(at('http://localhost:11434/v1/'), 'http://localhost:11434/v1/models');
  assert.equal(at('http://127.0.0.1:1234/v1?key=a'), 'http://127.0.0.1:1234/v1/models?key=a');
});

/** Their old code is recognised by another change, or looks the same as code that is fine. */
const NOT_BY_ITSELF = ['nextjs head-13', 'django path-20'];
test('the example of every change is recognised, and its new code never is', () => {
  for (const pack of PACKS) for (const change of pack.changes) {
    if (!change.example) continue;
    const name = `${pack.app.id} ${change.id}`;
    if (change.example.before && !NOT_BY_ITSELF.includes(name)) assert.ok(findChangeIn(change, change.example.before, false, true).length, `${name}: old code`);
    assert.deepEqual(findChangeIn(change, change.example.after, false, true).map((h) => h.phrase), [], `${name}: new code`);
  }
});

test('random words never cause an error or a broken sentence', () => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const words = [...PACKS.flatMap((p) => [p.app.name, ...p.app.detect.mentions, ...p.app.releases.map(([v]) => v), ...p.changes.flatMap((c) => c.keywords)]), 'the', 'in', '2.8', '1.2.3.4', '(', '[', '$&', '$1', '…', '日本語', '🎉', '\\', '"', 'constructor', '__proto__', '\n', '\t'];
  const text = (n: number) => Array.from({ length: n }, () => pick(words)).join(pick([' ', ' ', '\n', '']));
  for (let i = 0; i < 250; i++) {
    const video = info({ title: text(7), description: text(12), tags: [text(1)], published: pick(['', '2019-06-01', 'garbage', '2999-01-01']), medium: pick(['video', 'page', 'answer', 'post', 'text']) });
    const segments = Array.from({ length: 8 }, (_, start) => ({ start, text: text(6) }));
    const pack = pick(PACKS);
    const analysis = analyze({ pack, video, userVersion: pick(pack.app.releases)[0], transcript: { state: pick(['ok', 'none', 'failed', 'not-english']), segments }, comments: [{ id: '1', author: 'a', text: text(9), url: '' }] });
    const newer = newerTutorial(pack, analysis, [], video, PACKS);
    detectApp(PACKS, video);
    aboutText(PACKS, segments, video.title);
    for (const line of [...analysis.verdict.reasons, ...analysis.verdict.confidenceNotes, newer?.label ?? '']) assert.doesNotMatch(line, /undefined|NaN|\[object|\bnull\b/);
  }
});
