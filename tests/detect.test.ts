import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectApp } from '../src/core/detect.ts';
import { PACKS } from '../src/data.ts';
import { video } from './helpers.ts';

const which = (o: Parameters<typeof video>[0]) => detectApp(PACKS, video({ tags: [], ...o }))?.app.id ?? null;

test('finds the right application', () => {
  assert.equal(which({ title: 'Blender 3.0 Beginner Tutorial - Part 1' }), 'blender');
  assert.equal(which({ title: 'How to make a platformer in Unity', tags: ['unity', 'game development'] }), 'unity');
  assert.equal(which({ title: 'UE5 Lumen lighting tutorial' }), 'unreal');
  assert.equal(which({ title: 'Godot 4 beginner tutorial', tags: ['gdscript'] }), 'godot');
});

test('a tutorial about two applications goes to the first one named', () => {
  assert.equal(which({ title: 'Blender to Unreal Engine workflow tutorial' }), 'blender');
});

test('kitchen blenders, theatre and national unity show nothing', () => {
  assert.equal(which({ title: 'How to make a smoothie in a blender', tags: ['blender', 'recipe'], category: 'Howto & Style' }), null);
  assert.equal(which({ title: 'How to clean a Vitamix blender' }), null);
  assert.equal(which({ title: 'Waiting for Godot explained', category: 'Education' }), null);
  assert.equal(which({ title: 'How to build unity in your church' }), null);
  assert.equal(which({ title: 'How to make unreal chocolate cake', category: 'Howto & Style' }), null);
});

test('Blender videos that teach nothing show nothing', () => {
  assert.equal(which({ title: 'Sprite Fright - Blender Open Movie', category: 'Film & Animation', tags: ['blender'] }), null);
  assert.equal(which({ title: 'My Blender showreel', category: 'Film & Animation' }), null);
  assert.equal(which({ title: 'Never Gonna Give You Up', category: 'Music' }), null);
});

test('instructive titles without the word tutorial', () => {
  assert.equal(which({ title: 'Understanding View and Render Layers in Blender' }), 'blender');
  assert.equal(which({ title: 'Realistic water in Blender', category: 'Education' }), 'blender');
  assert.equal(which({ title: 'My short film made in Blender', category: 'Film & Animation' }), null);
});

test('a tutorial that only names Blender in tags and description', () => {
  assert.equal(which({ title: 'Create a realistic donut', tags: ['blender', 'b3d', 'eevee'], description: 'Learn Blender with cycles' }), 'blender');
});
