/** Outlook and Teams, whose names are also ordinary words, New Outlook, and the longer lists of the other office apps. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp } from '../src/core/detect.ts';
import { detectVersion, fullName, versionLabel } from '../src/core/versions.ts';
import type { AppPack, TutorialInfo } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { readPasted, recognize } from '../website/paste.ts';
import { lines, spoken, video } from './helpers.ts';

const app = (id: string) => packById(id) as AppPack;
const page = (o: Partial<TutorialInfo> = {}) => video({ medium: 'page', tags: [], category: '', channel: '', title: '', ...o });
const which = (o: Partial<TutorialInfo>) => detectApp(PACKS, video({ tags: [], category: '', channel: '', ...o }))?.app.id ?? null;
const check = (id: string, o: Partial<TutorialInfo>, text: string[], userVersion = app(id).app.latestStable) =>
  analyze({ pack: app(id), video: page(o), userVersion, transcript: spoken(...text), comments: [] });
const found = (r: ReturnType<typeof check>) => r.matches.map((m) => m.change.id).sort();
const from = (id: string, o: Partial<TutorialInfo>, ...text: string[]) => detectVersion(app(id).app, page(o), lines(...text));
const pasted = (raw: string) => recognize(PACKS, readPasted(raw)).pack?.app.id ?? null;

test('Outlook tutorials are recognised', () => {
  for (const title of ['Outlook tips and tricks', 'Outlook rules tutorial', 'Handtekening instellen in Outlook 365', 'Microsoft Outlook Tutorial for Beginners', 'How to create an email signature in Outlook', 'Outlook 2016 Tutorial', 'Outlook Calendar Tutorial', 'How to recall an email in Outlook', 'Outlook VBA tutorial: send emails automatically', 'The New Outlook for Windows Tutorial']) assert.equal(which({ title }), 'outlook', title);
  assert.equal(which({ medium: 'answer', title: 'Save an attachment', topics: ['vba', 'outlook', 'outlook-vba'] }), 'outlook');
});

test('Teams tutorials are recognised', () => {
  for (const title of ['How to set up breakout rooms in Teams', 'Vergadering plannen in Teams tutorial', 'Microsoft Teams Tutorial for Beginners', 'How to use Microsoft Teams', 'How to schedule a meeting in Microsoft Teams', 'MS Teams tutorial']) assert.equal(which({ title }), 'teams', title);
  assert.equal(which({ title: 'How to record a Teams meeting', description: 'Learn how to record in Microsoft 365' }), 'teams');
});

test('an outlook and a team are often something else', () => {
  for (const title of ['Economic outlook 2025 explained', 'How to change your outlook on life', 'Stock market outlook: tutorial for beginners', 'Weather outlook for the weekend', 'How to build high performing teams', 'Agile teams tutorial', 'Best NBA teams of all time', 'Scrum Tutorial: how teams plan a sprint', 'How to draw football teams logos']) {
    const id = which({ title });
    assert.ok(id !== 'outlook' && id !== 'teams', `${title}: ${id}`);
  }
});

test('a tag says nothing, and code belongs to its own language', () => {
  const tags = ['microsoft teams', 'outlook', 'sharepoint', 'microsoft 365'];
  for (const title of ['SharePoint Tutorial for Beginners', 'OneNote Tutorial', 'Power Automate tutorial: approvals', 'Zoom Tutorial']) assert.equal(which({ title, tags }), null, title);
  assert.equal(which({ title: 'Excel Tutorial for Beginners', tags: ['excel', ...tags] }), 'excel');
  assert.equal(which({ title: 'How to code HTML emails for Outlook', category: 'Education' }), 'html');
  assert.equal(which({ title: 'Build a Microsoft Teams bot with Node.js', category: 'Education' }), 'node');
  assert.equal(which({ title: 'Microsoft Teams app with React tutorial' }), 'react');
});

test('the Outlooks without a list are left out', () => {
  for (const title of ['Outlook.com tutorial: email for beginners', 'Outlook on the web: email tutorial', 'Outlook for Mac tutorial: set up your email', 'How to add an email account in Outlook for Android']) assert.notEqual(which({ title }), 'outlook', title);
});

test('New Outlook is a version with a name', () => {
  const { app: outlook } = app('outlook');
  assert.equal(versionLabel(outlook, 'New'), 'New Outlook');
  assert.equal(fullName(outlook, 'New'), 'New Outlook');
  assert.equal(fullName(outlook, '2016'), 'Outlook 2016');
  for (const title of ['How to use the New Outlook for Windows', 'Email rules in new Outlook', 'New Outlook tutorial 2025']) assert.deepEqual(from('outlook', { title, published: '2025-03-01' }).versions, ['New'], title);
  for (const title of ['New Outlook vs classic Outlook', 'How to go back to the old Outlook from the new Outlook', 'New rules in Outlook']) assert.notDeepEqual(from('outlook', { title, published: '2025-03-01' }).versions, ['New'], title);
  assert.notDeepEqual(from('outlook', { title: 'What is new in the new Outlook', published: '2013-02-01' }).versions, ['New'], 'that was Outlook 2013');
  assert.deepEqual(from('outlook', { title: 'Outlook 2016 Tutorial' }).versions, ['2016']);
  assert.deepEqual(from('outlook', { title: 'Outlook tutorial', published: '2025-03-01' }).versions, ['365'], 'New Outlook is never a guess');
});

test('what is missing in New Outlook only matters to who uses it', () => {
  const macro = ['Press Alt+F11 to open Visual Basic', 'Paste this in ThisOutlookSession', 'Then export your rules to an .rwz file', 'and add voting buttons to the message'];
  const o = { title: 'Outlook 2016 VBA tutorial' };
  assert.deepEqual(found(check('outlook', o, macro)), []);
  assert.equal(check('outlook', o, macro).verdict.kind, 'works');
  const r = check('outlook', o, macro, 'New');
  assert.deepEqual(found(r), ['rules-export-new', 'vba-new', 'voting-new']);
  assert.equal(r.verdict.kind, 'outdated');
  assert.match(r.verdict.reasons.join(' '), /New Outlook/);
  assert.doesNotMatch(r.verdict.reasons.join(' '), /Outlook New/);
});

test('a tutorial for New Outlook, followed in the classic one', () => {
  const o = { title: 'Email tips in the new Outlook for Windows', published: '2025-03-01' };
  const text = ['Right-click and choose Sweep', 'You can snooze an email until tomorrow'];
  const r = check('outlook', o, text);
  assert.deepEqual(found(r), ['snooze-new', 'sweep-new']);
  assert.notEqual(r.verdict.kind, 'works');
  assert.equal(r.verdict.reasons[0], 'It was made for New Outlook and you use Outlook 365.');
  assert.match(r.verdict.reasons.join(' '), /New Outlook/);
  assert.deepEqual(found(check('outlook', o, text, 'New')), []);
});

test('Teams compares months', () => {
  const old = check('teams', { title: 'Microsoft Teams tutorial', published: '2020-04-10' }, ['The recording is saved to Stream', 'Click on the Wiki tab', 'Then turn on Together Mode']);
  assert.deepEqual(found(old), ['recordings', 'together-mode', 'wiki']);
  assert.ok(!found(check('teams', { title: 'Microsoft Teams tutorial', published: '2024-06-10' }, ['Click on the Wiki tab'])).includes('wiki'), 'it was gone by then');
  assert.deepEqual(found(check('teams', { title: 'Microsoft Teams webhooks', published: '2022-01-10' }, ['Add an Incoming Webhook to the channel'])), ['connectors']);
  assert.deepEqual(found(check('teams', { title: 'Microsoft Teams webhooks', published: '2022-01-10' }, ['Use the Workflows app, not an Incoming Webhook'])), []);
});

test('the longer lists of the other office apps', () => {
  const word = (title: string, ...text: string[]) => found(check('word', { title }, text));
  assert.deepEqual(word('Word 2010 Tutorial', 'Click Insert > Clip Art', 'Insert a Microsoft Equation 3.0 object'), ['clip-art-2016', 'equation-editor-2016']);
  assert.deepEqual(word('Word 2016 Tutorial', 'Insert an equation'), []);
  const slides = (title: string, ...text: string[]) => found(check('powerpoint', { title }, text));
  assert.deepEqual(slides('PowerPoint 2016 Tutorial', 'Click Slide Show > Present Online'), ['present-online-365']);
  assert.deepEqual(slides('PowerPoint 2010 Tutorial', 'Choose Save as Web Page'), ['save-html-2013']);
  assert.deepEqual(found(check('excel', { title: 'Excel 2010 charts' }, ['Select the chart', 'Click the Layout tab and choose Axis Titles'])), ['chart-tabs-2013']);
  assert.deepEqual(found(check('excel', { title: 'Excel 2010 printing' }, ['Click the Page Layout tab and choose Margins'])), []);
  assert.deepEqual(found(check('google-docs', { title: 'Google Docs tutorial', published: '2017-05-01' }, ['Click Get shareable link', 'Then Insert > Page break'])), ['breaks', 'share-link']);
  assert.deepEqual(found(check('google-sheets', { title: 'Google Sheets API tutorial', published: '2016-05-01' }, ['https://spreadsheets.google.com/feeds/list/KEY/od6/public/values'])), ['api-v3']);
  assert.deepEqual(found(check('notion', { title: 'Notion API tutorial', published: '2023-05-01' }, ['await notion.pages.update({ page_id, archived: true })'])), ['api-archived']);
});

test('pasted office texts', () => {
  assert.equal(pasted('How to make a signature in Outlook\nOpen Outlook 2016 and click File > Options > Mail. Then click Signatures.'), 'outlook');
  assert.equal(pasted('Getting started with Microsoft Teams\nOpen Microsoft Teams and click on the Teams icon. Click the Wiki tab.'), 'teams');
  assert.equal(pasted('Our sales teams did well this year and the outlook for next year is good.'), null);
});
