import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, detectVersion, findMentions, resolveVersion, versionAtDate } from '../src/core/versions.ts';
import { blender, godot, lines, unity, unreal, video } from './helpers.ts';

const B = blender.app;
const find = (o: Parameters<typeof video>[0], ...spokenLines: string[]) => detectVersion(B, video(o), lines(...spokenLines));

test('"2.8" and "2.80" are the same release', () => {
  assert.equal(resolveVersion(B, '2.8')?.version, '2.80');
  assert.equal(resolveVersion(B, '2.80')?.version, '2.80');
  assert.equal(resolveVersion(B, '2.8x')?.version, '2.80');
  assert.equal(resolveVersion(B, '2.81')?.version, '2.81');
  assert.equal(resolveVersion(B, '2.9')?.version, '2.90');
});

test('patch releases and letter suffixes count as their release', () => {
  assert.equal(resolveVersion(B, '3.4.1')?.version, '3.4');
  assert.equal(resolveVersion(B, 'v2.79b')?.version, '2.79');
});

test('versions that do not exist are rejected', () => {
  for (const v of ['2.5', '3.9', '7.1', '1080']) assert.equal(resolveVersion(B, v), null, v);
});

test('a whole series resolves to the newest member at the upload date', () => {
  assert.deepEqual(resolveVersion(godot.app, '4', '2024-01-10'), { version: '4.2', approximate: true });
  assert.deepEqual(resolveVersion(B, '2.7', '2016-01-01'), { version: '2.76', approximate: true });
});

test('explicit title versions', () => {
  const title = (t: string, published = '2024-01-01') => { const f = find({ title: t, published }); return [f.source, ...f.versions]; };
  assert.deepEqual(title('Blender 3.0 Beginner Tutorial - Part 1'), ['title', '3.0']);
  assert.deepEqual(title('Blender 2.8 Tutorial'), ['title', '2.80']);
  assert.deepEqual(title('Blender 2.80 Tutorial'), ['title', '2.80']);
  assert.deepEqual(title('Blender Beginner Tutorial 2.8'), ['title', '2.80']);
  assert.deepEqual(title('[4.0] Sculpting in Blender'), ['title', '4.0']);
  assert.deepEqual(title('Blender 3D v3.6 LTS rigging'), ['title', '3.6']);
  assert.deepEqual(title('Low Poly Frog. Blender version 3.4.1'), ['title', '3.4']);
});

test('numbers that are not versions', () => {
  for (const t of ['Blender Tutorial Part 3', 'Blender in 4.5 minutes', '10 Blender Tips', 'Blender 5 tips for beginners', 'Blender 3 ways to bevel', 'Make a $4.2 model in Blender', 'Blender 3D in 2024', 'Blender 2.8 million downloads tutorial', 'Blender tutorial 1080p', 'Blender lesson 4:20']) {
    assert.equal(find({ title: t }).source, 'none', t);
  }
  assert.equal(find({ title: 'Blender 4 Beginners', published: '2021-03-01' }).source, 'date', 'a pun, not version 4');
});

test('scale values in the transcript are not versions', () => {
  assert.equal(find({}, 'in blender set the scale to 2.8', 'and the radius to 3.5 meters', 'type 4.2 here').source, 'none');
});

test('several versions and ranges', () => {
  assert.deepEqual(find({ title: 'Blender 2.8, 2.9 and 3.0 basics' }).versions, ['2.80', '2.90', '3.0']);
  assert.deepEqual(find({ title: 'Blender 2.92 to 3.1 tutorial' }).versions, ['2.92', '2.93', '3.0', '3.1']);
  assert.deepEqual(find({ title: 'Blender 2.79/2.80 comparison tutorial' }).versions, ['2.79', '2.80']);
});

test('title beats description beats transcript beats date', () => {
  const published = '2023-12-01';
  assert.equal(find({ title: 'Blender 3.6 tutorial', description: 'Made in Blender 4.0', published }, 'blender 3.5').source, 'title');
  assert.equal(find({ description: 'Made in Blender 4.0', published }, 'in blender 3.5').source, 'description');
  assert.deepEqual(find({ published }, 'today we are using blender 3.5').versions, ['3.5']);
  const f = find({ published });
  assert.deepEqual([f.source, ...f.versions], ['date', '4.0']);
});

test('links to newer courses do not set the version', () => {
  const f = find({ description: 'My new course: https://x.example Blender 4.2\nBlender 4.2 playlist', published: '2020-01-01' });
  assert.deepEqual([f.source, ...f.versions], ['date', '2.81']);
});

test('a version that came out years after the upload is ignored in the description', () => {
  assert.equal(find({ description: 'Updated for Blender 4.2', published: '2020-01-01' }).source, 'date');
});

test('comparisons with older versions are not the version in use', () => {
  const f = find({ published: '2019-09-01' }, 'if you used an older version like blender 2.79', 'forget it because', 'we are using blender 2.8', 'unlike blender 2.79 it is pretty');
  assert.deepEqual(f.versions, ['2.80']);
});

test('a version split over two caption lines, or spelled out', () => {
  assert.deepEqual(find({}, 'hello this is blender', '2.9 and today').versions, ['2.90']);
  assert.deepEqual(find({}, 'we are using blender two point nine three').versions, ['2.93']);
});

test('"Godot 4" is refined by an exact version in the description', () => {
  const f = detectVersion(godot.app, video({ title: 'Godot 4 platformer tutorial', description: 'Godot 4.2 was used', published: '2025-06-01' }), []);
  assert.deepEqual(f.versions, ['4.2']);
  assert.equal(f.approximate, false);
});

test('Unity: year versions, Unity 6 and 6000.x', () => {
  const v = (t: string, published = '2025-01-10') => detectVersion(unity.app, video({ title: t, published }), []).versions;
  assert.deepEqual(v('Unity 2022.3 LTS tutorial'), ['2022.3']);
  assert.deepEqual(v('Unity 6 tutorial'), ['6.0']);
  assert.deepEqual(v('Unity 6000.1 tutorial', '2025-06-01'), ['6.1']);
  assert.deepEqual(v('Unity 2021 tutorial', '2021-06-01'), ['2021.1']);
  assert.ok(compareVersions(unity.app, '2023.2', '6.0') < 0, '2023.2 is older than 6.0');
});

test('Unreal: UE5, UE 4.27 and Unreal Engine 5.3', () => {
  const v = (t: string, published = '2024-01-10') => detectVersion(unreal.app, video({ title: t, published }), []).versions;
  assert.deepEqual(v('UE5 landscape tutorial'), ['5.3']);
  assert.deepEqual(v('UE5 tips and tricks'), ['5.3']);
  assert.deepEqual(v('UE 4.27 tutorial'), ['4.27']);
  assert.deepEqual(v('Unreal Engine 5.1 tutorial'), ['5.1']);
});

test('date estimate', () => {
  assert.equal(versionAtDate(B, '2022-01-15'), '3.0');
  assert.equal(versionAtDate(B, '2010-01-15'), '2.70', 'older than the list: first release');
  assert.equal(versionAtDate(godot.app, '2024-10-01'), '3.6', 'parallel series: takes the latest release by date');
});

test('videos from before the first release in the list', () => {
  const f = find({ published: '2010-01-15' });
  assert.deepEqual([f.source, f.beforeList, ...f.versions], ['date', true, '2.70']);
  assert.deepEqual(detectVersion(unreal.app, video({ title: 'Landscape material (Unreal Engine 4) tutorial', published: '2015-05-01' }), []).versions, ['4.20']);
});

test('mentions need the name of the application', () => {
  assert.equal(findMentions(B, 'Unreal Engine 5.3 and Photoshop 2.8').length, 0);
});
