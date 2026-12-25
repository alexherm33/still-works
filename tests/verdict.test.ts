import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import type { Transcript } from '../src/core/types.ts';
import { blender, comment, godot, none, spoken, unity, video } from './helpers.ts';

const run = (o: Parameters<typeof video>[0], transcript: Transcript = none, comments: string[] = [], userVersion = '5.3', pack = blender) =>
  analyze({ pack, video: video(o), userVersion, transcript, comments: comments.map((c) => comment(c)) }).verdict;
const clean = spoken('add a cube', 'scale it up', 'and render');

test('rule 1: no version and no date', () => {
  assert.equal(run({}).kind, 'unknown');
});

test('rule 2: three breaking matches', () => {
  const v = run({ title: 'Blender 3.0 tutorial' }, spoken('auto smooth', 'musgrave', 'turn on bloom'));
  assert.equal(v.kind, 'outdated');
  assert.equal(v.confidence, 'high');
});

test('rule 2: two breaking matches need two different commenters', () => {
  const t = spoken('auto smooth', 'musgrave');
  assert.equal(run({ title: 'Blender 3.0 tutorial' }, t).kind, 'some');
  assert.equal(run({ title: 'Blender 3.0 tutorial' }, t, ["can't find auto smooth", 'in 4.1 musgrave was removed']).kind, 'outdated');
});

test('a big version gap alone never gives "Mostly outdated"', () => {
  assert.equal(run({ title: 'Blender 2.70 tutorial' }).kind, 'some');
  assert.equal(run({ title: 'Blender 2.70 tutorial' }, clean).kind, 'some');
  assert.equal(run({ published: '2014-05-01' }).kind, 'some');
  assert.equal(run({ title: 'Blender 2.80 tutorial' }).kind, 'unknown');
  assert.equal(run({ title: 'Blender 2.70 tutorial' }, none, Array.from({ length: 9 }, () => "doesn't work in 4.0")).kind, 'some', 'nor do comments alone');
});

test('rule 3: one noticeable match, three minor ones, or two commenters', () => {
  const title = 'Blender 3.0 tutorial';
  assert.equal(run({ title }, spoken('turn on auto smooth')).kind, 'some');
  assert.equal(run({ title }, spoken('add a mix rgb', 'click use nodes', 'velvet bsdf')).kind, 'some');
  assert.equal(run({ title }, clean, ["can't find it in 4.1", 'in 4.2 this moved to another menu, it has moved']).kind, 'some');
  assert.equal(run({ title }, clean, ["can't find it in 4.1"]).kind, 'works', 'one person is not enough');
});

test('rule 4: read transcript without matches, or same version', () => {
  const silent = run({ title: 'Blender 3.0 tutorial' }, clean);
  assert.deepEqual([silent.kind, silent.confidence], ['works', 'medium'], 'finding nothing is never high confidence');
  assert.equal(run({ title: 'Blender 3.0 tutorial' }, spoken('click use nodes')).kind, 'works', 'one small rename');
  const same = run({ title: 'Blender 5.3 tutorial' });
  assert.deepEqual([same.kind, same.confidence], ['works', 'medium']);
});

test('rule 5: missing, failed or foreign transcripts', () => {
  for (const state of ['none', 'failed', 'not-english', 'pending'] as const) {
    const v = run({ title: 'Blender 3.0 tutorial' }, { state, segments: [] });
    assert.equal(v.kind, 'unknown', state);
    assert.ok(v.confidenceNotes.length, state);
  }
});

test('an estimated version is always low confidence and says so', () => {
  const v = run({ published: '2022-01-15' }, clean);
  assert.deepEqual([v.kind, v.confidence, v.from], ['works', 'low', '3.0']);
  assert.match(v.reasons.join(' '), /estimated/);
});

test('older than the list: silence proves nothing, matches still count', () => {
  assert.equal(run({ published: '2012-01-01' }, clean, [], '2.79').kind, 'unknown');
  assert.equal(run({ published: '2014-01-15', title: 'Unity tutorial' }, clean, [], '6.7', unity).kind, 'unknown');
  assert.equal(run({ published: '2014-01-15', title: 'Unity tutorial' }, spoken('right click and create a new c# script'), [], '6.7', unity).kind, 'some');
});

test('videos covering several versions', () => {
  const title = 'Blender 2.93, 3.6 and 4.2 tutorial';
  assert.deepEqual([run({ title }, clean, [], '3.6').kind, run({ title }, clean, [], '3.6').from], ['works', '3.6']);
  assert.equal(run({ title }, clean, [], '4.5').from, '4.2', 'closest older version');
  assert.equal(run({ title }, clean, [], '2.80').from, '2.93', 'oldest newer version');
  assert.equal(run({ title }, clean, [], '4.5').confidence, 'medium');
});

test('a tutorial newer than the user version', () => {
  const v = run({ title: 'Godot 4.2 tutorial' }, spoken('add a characterbody2d', 'await', 'create_tween'), [], '3.5', godot);
  assert.deepEqual([v.kind, v.direction], ['some', 'newer']);
  assert.match(v.reasons[0]!, /newer than your 3\.5/);
});

test('every verdict explains itself', () => {
  for (const v of [run({}), run({ title: 'Blender 3.0' }), run({ title: 'Blender 3.0' }, clean), run({ title: 'Blender 2.79' })]) assert.ok(v.reasons.length);
});
