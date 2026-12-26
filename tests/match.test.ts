import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changesBetween, matchTranscript } from '../src/core/match.ts';
import { readComments } from '../src/core/comments.ts';
import { PACKS } from '../src/data.ts';
import { blender, comment, godot, lines, unreal } from './helpers.ts';

const ids = (from: string, to: string, ...text: string[]) => matchTranscript(changesBetween(blender, from, to), lines(...text)).map((m) => m.change.id);

test('only changes after the tutorial version, up to the user version', () => {
  assert.deepEqual(ids('3.0', '5.3', 'turn on auto smooth and add a musgrave texture').sort(), ['auto-smooth-410', 'musgrave-410']);
  assert.deepEqual(ids('3.0', '4.0', 'turn on auto smooth'), []);
  assert.deepEqual(ids('4.1', '5.3', 'turn on auto smooth'), []);
});

test('phrases across caption lines get the time of the first line', () => {
  const [m] = matchTranscript(changesBetween(blender, '2.80', '5.3'), lines('hello', 'now click auto', 'smooth over here'));
  assert.equal(m?.change.id, 'auto-smooth-410');
  assert.equal(m?.hits[0]?.start, 5);
});

test('whole words only, and capitals do not matter', () => {
  assert.deepEqual(ids('3.0', '4.2', 'the flowers are blooming'), []);
  assert.deepEqual(ids('3.0', '4.2', 'Enable Bloom in the settings'), ['bloom-420']);
});

test('context words', () => {
  assert.deepEqual(ids('3.0', '4.2', 'use the glare node for the bloom'), [], 'already the new way');
  assert.deepEqual(ids('3.0', '4.2', 'change the blend mode of the mix node to multiply'), [], 'another blend mode');
  assert.deepEqual(ids('3.0', '4.2', 'in the material settings change blend mode'), ['render-method-420']);
  const cascade = (t: string) => matchTranscript(changesBetween(unreal, '4.27', '5.3'), lines(t)).length;
  assert.equal(cascade('cascaded shadow maps, cascade shadow distance'), 0);
  assert.equal(cascade('open the particle system in cascade'), 1);
});

test('repeated mentions are one change with several timestamps', () => {
  const m = matchTranscript(changesBetween(blender, '3.0', '4.1'), lines('auto smooth', 'more', 'auto smooth again'));
  assert.equal(m.length, 1);
  assert.deepEqual(m[0]!.hits.map((h) => h.start), [0, 10]);
});

test('newer tutorials are matched on the new names', () => {
  const m = matchTranscript(changesBetween(godot, '3.5', '4.2'), lines('add a characterbody2d and call instantiate'), true);
  assert.deepEqual(m.map((x) => x.change.id).sort(), ['instance-40', 'kinematic-40']);
});

test('the new names in a newer tutorial are found, although they mean "up to date" in an older one', () => {
  const found = (id: string, from: string, to: string, reverse: boolean, ...text: string[]) => matchTranscript(changesBetween(PACKS.find((p) => p.app.id === id)!, from, to), lines(...text), reverse, true).map((m) => m.change.id);
  assert.deepEqual(found('react-router', '5', '6', true, 'const navigate = useNavigate();'), ['use-history-6']);
  assert.deepEqual(found('react-router', '5', '6', false, 'useHistory is now called useNavigate'), []);
  assert.deepEqual(found('nextjs', '12', '13', true, "import { useRouter } from 'next/navigation'"), ['router-13']);
  // Words that keep another meaning out still do that.
  assert.deepEqual(matchTranscript(changesBetween(unreal, '4.27', '5.3'), lines('niagara and its shadow'), true), []);
});

test('comments need a problem and something specific', () => {
  const options = { app: blender.app, changes: changesBetween(blender, '3.0', '5.3'), from: '3.0', to: '5.3' };
  const kinds = (...t: string[]) => readComments(t.map((x) => comment(x)), options).map((e) => e.kind);
  assert.deepEqual(kinds("I can't find auto smooth"), ['problem']);
  assert.deepEqual(kinds('In 4.1 that button was removed'), ['problem']);
  assert.deepEqual(kinds("doesn't work anymore in Blender 4.2"), ['problem']);
  assert.deepEqual(kinds('For anyone in 4.x: it moved to the modifiers'), ['problem']);
  assert.deepEqual(kinds('This still works perfectly in 5.0!'), ['confirms']);
  assert.deepEqual(kinds("I can't find my cat", 'this moved me to tears', 'great video', 'where is the donut'), []);
  assert.deepEqual(kinds('In 2.79 this was missing'), [], 'an older version says nothing about newer ones');
});

test('comments about versions after the user version do not count', () => {
  const options = { app: blender.app, changes: changesBetween(blender, '3.0', '3.6'), from: '3.0', to: '3.6' };
  assert.equal(readComments([comment('In 4.1 that button was removed')], options).length, 0);
});

test('data files are complete and point to official sites', () => {
  const official = /^https:\/\/(developer\.blender\.org|docs\.unity3d\.com|docs\.unity\.com|dev\.epicgames\.com|docs\.godotengine\.org|godotengine\.org|react\.dev|reactrouter\.com|legacy\.reactjs\.org|nextjs\.org|(?:v[23]\.)?tailwindcss\.com|docs\.python\.org|pandas\.pydata\.org|docs\.djangoproject\.com|nodejs\.org|code\.visualstudio\.com|support\.microsoft\.com|techcommunity\.microsoft\.com|learn\.microsoft\.com|microsoft\.design|workspaceupdates\.googleblog\.com|developers\.google\.com|www\.notion\.com|developers\.notion\.com|www\.typescriptlang\.org|devblogs\.microsoft\.com\/typescript|developer\.mozilla\.org|developer\.chrome\.com|v8\.dev|html\.spec\.whatwg\.org|www\.w3\.org|docs\.oracle\.com|www\.postgresql\.org|getbootstrap\.com|(?:(?:v3-migration|v2|blog|router|vuex|cli)\.)?vuejs\.org)\//;
  for (const { app, changes } of PACKS) {
    const releases = app.releases.map(([v]) => v);
    assert.ok(releases.includes(app.latestStable), app.id);
    for (const target of Object.values(app.aliases)) assert.ok(releases.includes(target), `${app.id} alias ${target}`);
    assert.equal(new Set(changes.map((c) => c.id)).size, changes.length, 'unique ids');
    for (const c of changes) {
      assert.ok(releases.includes(c.version), `${c.id} version`);
      assert.match(c.source, official, c.id);
      for (const key of ['area', 'change', 'old', 'new', 'quote'] as const) assert.ok(c[key], `${c.id} ${key}`);
      assert.ok(c.keywords.length || c.newKeywords?.length || c.baseline, `${c.id} keywords`);
      assert.ok(['breaking', 'moved', 'minor'].includes(c.severity), c.id);
    }
  }
  assert.ok(blender.changes.length >= 25 && blender.changes.length <= 40);
});
