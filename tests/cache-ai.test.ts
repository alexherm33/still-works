import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmSteps, confirmVersion, parseReply, soundsLike } from '../src/ai/extract.ts';
import { analyze } from '../src/core/analyze.ts';
import { fingerprint, readCache, writeCache, type Store } from '../src/core/cache.ts';
import { changesBetween, matchTranscript } from '../src/core/match.ts';
import { decide } from '../src/core/verdict.ts';
import { localEndpoint } from '../src/settings.ts';
import { blender, lines, spoken, video } from './helpers.ts';

function memory(): Store & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: async (k) => structuredClone(k === null ? data : k in data ? { [k]: data[k] } : {}),
    set: async (items) => { Object.assign(data, structuredClone(items)); },
    remove: async (keys) => { for (const k of keys) delete data[k]; },
  };
}
const analysis = analyze({ pack: blender, video: video({ title: 'Blender 3.0 tutorial' }), userVersion: '5.3', transcript: spoken('auto smooth'), comments: [] });

test('cache: same input returns the same result', async () => {
  const store = memory();
  const print = fingerprint(blender, '5.3', '');
  await writeCache(store, 'v1', blender, print, analysis);
  const hit = await readCache(store, 'v1', blender, print);
  assert.deepEqual(hit?.matches, analysis.matches);
  assert.deepEqual(hit?.finding, analysis.finding);
  assert.equal(await readCache(store, 'v2', blender, print), null);
});

test('cache: another version, data file or AI setting makes it invalid', async () => {
  const store = memory();
  await writeCache(store, 'v1', blender, fingerprint(blender, '5.3', ''), analysis);
  const changed = { ...blender, changes: blender.changes.slice(1) };
  for (const print of [fingerprint(blender, '4.2', ''), fingerprint(changed, '5.3', ''), fingerprint(blender, '5.3', 'llama')]) {
    assert.equal(await readCache(store, 'v1', blender, print), null);
  }
});

test('cache: failed transcripts are not kept and old entries are dropped', async () => {
  const store = memory();
  await writeCache(store, 'v1', blender, 'p', { ...analysis, transcript: 'failed' });
  assert.deepEqual(store.data, {});
  for (let i = 0; i < 205; i++) await writeCache(store, `v${i}`, blender, 'p', analysis, i);
  assert.equal(Object.keys(store.data).length, 200);
  assert.ok(!('video:v0' in store.data) && 'video:v204' in store.data);
});

test('AI: malformed replies count as nothing', () => {
  for (const reply of ['', 'sorry', '{"steps":', '[]', '{"steps":"x","versions":[1,null]}']) assert.deepEqual(parseReply(reply), { steps: [], versions: [] });
  assert.equal(parseReply('```json\n{"steps":[{"line":1,"term":"Bloom"}]}\n```').steps.length, 1);
});

test('AI: may repair a misheard name, may not invent one', () => {
  assert.ok(soundsLike('Musgrave Texture', 'add a must grave texture here'));
  assert.ok(!soundsLike('Musgrave Texture', 'scale the cube up a bit'));
  const segments = lines('hello', 'add a must grave texture', 'scale the cube');
  const relevant = changesBetween(blender, '3.0', '5.3');
  const steps = (line: number, term: string) => confirmSteps({ steps: [{ line, term }], versions: [] }, relevant, segments, [], false);
  assert.deepEqual(steps(1, 'Musgrave Texture').map((m) => [m.change.id, m.via, m.hits[0]!.start]), [['musgrave-410', 'ai', 5]]);
  assert.deepEqual(steps(2, 'Auto Smooth'), [], 'not in the captions');
  assert.deepEqual(steps(1, 'The Musgrave menu was deleted in 9.9 xyz'), [], 'not a term that fits the captions');
  assert.deepEqual(steps(99, 'Musgrave Texture'), [], 'line does not exist');
});

test('AI: versions must be in the captions', () => {
  const segments = lines('we are in two point nine three', 'nice');
  assert.equal(confirmVersion(blender, { steps: [], versions: [{ line: 0, version: 'Blender 2.93' }] }, segments, '')?.version, '2.93');
  assert.equal(confirmVersion(blender, { steps: [], versions: [{ line: 0, version: '3.6' }] }, segments, ''), null);
});

test('AI matches alone never give "Mostly outdated"', () => {
  const found = matchTranscript(changesBetween(blender, '3.0', '5.3'), lines('auto smooth', 'musgrave', 'bloom')).map((m) => ({ ...m, via: 'ai' as const }));
  assert.equal(decide({ pack: blender, finding: analysis.finding, userVersion: '5.3', transcript: 'ok', matches: found, comments: [] }).kind, 'some');
});

test('AI: only addresses on this computer are accepted', () => {
  for (const ok of ['http://localhost:11434/v1', 'http://127.0.0.1:1234/v1']) assert.ok(localEndpoint(ok), ok);
  for (const bad of ['https://api.example.com/v1', 'http://localhost.example.com', 'http://192.168.1.5/v1', 'file:///x', 'nonsense']) assert.equal(localEndpoint(bad), null, bad);
});
