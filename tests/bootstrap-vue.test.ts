/** Bootstrap and Vue: old versions that stayed in use for years, versions in links and tags, and names that other applications have too. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp, detectOthers } from '../src/core/detect.ts';
import { detectVersion } from '../src/core/versions.ts';
import type { AppPack, TutorialInfo } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { readPasted, recognize } from '../website/paste.ts';
import { lines, spoken, video } from './helpers.ts';

const app = (id: string) => packById(id) as AppPack;
const page = (o: Partial<TutorialInfo> = {}) => video({ medium: 'page', tags: [], category: '', channel: '', title: '', ...o });
const which = (o: Partial<TutorialInfo>) => detectApp(PACKS, video({ tags: [], category: '', ...o }))?.app.id ?? null;
const check = (id: string, o: Partial<TutorialInfo>, text: string[], userVersion = app(id).app.latestStable) =>
  analyze({ pack: app(id), video: page(o), userVersion, transcript: spoken(...text), comments: [] });
const found = (r: ReturnType<typeof check>) => r.matches.map((m) => m.change.id).sort();
const from = (id: string, o: Partial<TutorialInfo>, ...text: string[]) => detectVersion(app(id).app, page(o), lines(...text));
const pasted = (raw: string) => recognize(PACKS, readPasted(raw)).pack?.app.id ?? null;

const CARD_4 = ['<button class="btn btn-primary btn-block" data-toggle="modal" data-target="#order">', '<ul class="navbar-nav ml-auto">', '<div class="input-group-append">', '<span class="badge badge-primary">'];
const CARD_5 = ['<button class="btn btn-primary w-100" data-bs-toggle="modal" data-bs-target="#order">', '<ul class="navbar-nav ms-auto">', '<span class="badge text-bg-primary">'];
const MAIN_2 = ["import Vue from 'vue'", "import VueRouter from 'vue-router'", 'Vue.use(VueRouter)', "new Vue({ render: h => h(App) }).$mount('#app')"];
const MAIN_3 = ["import { createApp } from 'vue'", "import { createRouter, createWebHistory } from 'vue-router'", "createApp(App).use(router).mount('#app')"];

test('Bootstrap and Vue tutorials are recognised', () => {
  for (const title of ['Bootstrap 5 Crash Course', 'Learn Bootstrap 4 by building a website', 'Bootstrap Tutorial for Beginners', 'How to make a responsive navbar with Bootstrap', 'HTML, CSS and Bootstrap Full Course']) assert.equal(which({ title }), 'bootstrap', title);
  for (const title of ['Vue 3 Tutorial', 'Vue.js Crash Course', 'VueJS for Beginners', 'Vue JS 2 Tutorial #1', 'Build a todo app with Vue 3 and Tailwind CSS']) assert.equal(which({ title }), 'vue', title);
  assert.equal(which({ medium: 'answer', title: 'Close a dialog', topics: ['javascript', 'jquery', 'bootstrap-4'] }), 'bootstrap');
  assert.equal(which({ medium: 'answer', title: 'Update the parent', topics: ['javascript', 'vue.js', 'vuejs2'] }), 'vue');
});

test('the same words with another meaning are not', () => {
  for (const title of ['How to bootstrap a company without money', 'Bootstrap your startup: a guide for founders', 'Apprendre à dessiner une vue en perspective', 'La plus belle vue de Paris, tutoriel photo']) assert.equal(which({ title }), null, title);
  assert.equal(which({ title: 'Bootstrap tutorial in R', description: 'Resampling and confidence intervals in statistics', category: 'Education' }), null);
  // These have versions of their own.
  for (const title of ['Nuxt 3 Crash Course', 'Vuetify 3 Tutorial for Beginners']) assert.equal(which({ title, tags: ['vue', 'vue js', 'javascript'] }), null, title);
  assert.equal(which({ title: 'React Bootstrap Tutorial', tags: ['bootstrap', 'react', 'javascript'] }), 'react');
});

test('versions: main ones, in-between ones and series', () => {
  assert.deepEqual(from('bootstrap', { title: 'Bootstrap 4 Tutorial' }).versions, ['4']);
  assert.deepEqual(from('bootstrap', { title: 'Get started · Bootstrap v5.2' }).versions, ['5']);
  assert.deepEqual(from('bootstrap', { title: 'Bootstrap 5.3.3 dark mode' }).versions, ['5.3']);
  assert.deepEqual(from('vue', { title: 'Vue 2.7 is here' }).versions, ['2']);
  assert.deepEqual(from('vue', { title: 'Vue 3.3 generics' }).versions, ['3.2']);
  assert.deepEqual(from('vue', { title: 'Vue JS 3 Tutorial' }).versions, ['3']);
  assert.deepEqual(from('vue', { published: '2022-08-01' }).versions, ['3.2'], 'Vue 2.7 came out in between, but is not newer');
});

test('an old version in a tutorial from after the next release is recognised by its code', () => {
  const four = check('bootstrap', { published: '2022-03-01' }, CARD_4);
  assert.equal(four.verdict.from, '4');
  assert.equal(four.finding.sign, 'data-toggle');
  assert.equal(four.verdict.kind, 'outdated');
  assert.deepEqual(from('bootstrap', { published: '2019-05-01' }, '<div class="panel panel-default">', '<a data-toggle="tab">').versions, ['3'], 'the oldest sign says most');
  const two = check('vue', { published: '2021-11-01' }, MAIN_2);
  assert.equal(two.verdict.from, '2');
  assert.equal(two.verdict.kind, 'outdated');
});

test('but not when the date is from before that version, or when the text knows the new way', () => {
  assert.deepEqual(from('bootstrap', { published: '2014-05-01' }, '<a data-toggle="tab">').versions, ['3'], 'Bootstrap 3 had it too');
  assert.deepEqual(from('bootstrap', { published: '2022-05-01' }, 'data-toggle is now called data-bs-toggle').versions, ['5']);
  assert.deepEqual(from('vue', { published: '2022-05-01' }, 'Instead of new Vue() you now write createApp()').versions, ['3.2']);
  assert.equal(check('vue', { published: '2022-05-01' }, ['Instead of new Vue() you now write createApp()', 'createApp(App)']).verdict.kind, 'works');
});

test('current code still works', () => {
  for (const published of ['2024-02-01', '2026-02-01']) {
    assert.equal(check('bootstrap', { published }, CARD_5).verdict.kind, 'works');
    assert.equal(check('vue', { published }, [...MAIN_3, '<li v-for="todo in todos" :key="todo.id" @click="remove(todo)">', '<template #header>']).verdict.kind, 'works');
  }
  const soft = check('bootstrap', { title: 'Bootstrap 5 navbar' }, ['<nav class="navbar navbar-dark bg-dark">', '<p class="text-muted">']);
  assert.equal(soft.verdict.kind, 'works', 'on its way out, but not gone');
  assert.deepEqual(found(soft), ['dark-components-53', 'text-muted-53']);
});

test('the version in a link or in package.json is used', () => {
  const link = (address: string) => from('bootstrap', { published: '2025-01-01' }, `<link rel="stylesheet" href="${address}">`);
  assert.deepEqual(link('https://cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/css/bootstrap.min.css').versions, ['4']);
  assert.deepEqual(link('https://maxcdn.bootstrapcdn.com/bootstrap/3.3.7/css/bootstrap.min.css').versions, ['3']);
  assert.deepEqual(link('https://cdnjs.cloudflare.com/ajax/libs/twitter-bootstrap/4.5.0/css/bootstrap.min.css').versions, ['4']);
  assert.equal(link('https://cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/css/bootstrap.min.css').source, 'transcript');
  assert.equal(link('https://cdn.jsdelivr.net/npm/react-bootstrap@2.0.0/dist/react-bootstrap.min.js').source, 'date', 'another package');
  assert.deepEqual(from('vue', { published: '2025-01-01' }, '"dependencies": { "vue": "^2.6.11", "vue-router": "^3.2.0" }').versions, ['2']);
  assert.deepEqual(from('vue', { published: '2025-01-01' }, '<script src="https://unpkg.com/vue@3/dist/vue.global.js">').versions, ['3']);
  assert.equal(from('bootstrap', { published: '2025-01-01' }, 'npm/bootstrap@4.6.2/dist', 'npm/bootstrap@5.0.2/dist').source, 'date', 'two versions say nothing');
});

test('a tag with a version is used, after the text itself', () => {
  const tagged = from('bootstrap', { medium: 'answer', published: '2023-06-10', topics: ['html', 'bootstrap-4'] }, 'Add ml-3 to the card.');
  assert.deepEqual([tagged.source, tagged.versions], ['tag', ['4']]);
  assert.deepEqual(from('vue', { medium: 'answer', published: '2023-06-10', topics: ['vue.js', 'vuejs2'] }).versions, ['2']);
  assert.deepEqual(from('bootstrap', { medium: 'answer', published: '2023-06-10', topics: ['twitter-bootstrap-3'] }, 'In Bootstrap 5 you use ms-3 for this.').versions, ['5']);
  assert.equal(from('python', { medium: 'answer', published: '2023-06-10', topics: ['python', 'python-3.x'] }).source, 'date', 'a series says no more than the date');
});

test('new names in a tutorial for a newer version than yours', () => {
  const r = check('bootstrap', { title: 'Bootstrap 5 modal' }, CARD_5, '4');
  assert.equal(r.verdict.direction, 'newer');
  assert.ok(found(r).includes('data-bs-5') && found(r).includes('margin-start-5'));
  assert.ok(found(check('vue', { title: 'Vue 3 tutorial' }, MAIN_3, '2')).includes('create-app-3'));
});

test('names that look alike are not mixed up', () => {
  assert.deepEqual(found(check('bootstrap', { title: 'Bootstrap 3 menu' }, ['<button class="navbar-toggler">', '<div class="navbar-expand-lg">'])), []);
  assert.deepEqual(found(check('vue', { title: 'Vue 2 animation' }, ['.fade-enter-active { transition: opacity .5s }'])), [], 'this class still has the same name');
  assert.deepEqual(found(check('vue', { title: 'Vue 2 slots' }, ['<card v-slot="{ item }">'])), []);
  assert.deepEqual(found(check('bootstrap', { title: 'Bootstrap 4 html' }, ['the xml-1 and html-2 files'])), []);
});

test('a loose piece of code', () => {
  assert.equal(pasted('<button data-toggle="modal" data-target="#order">Order</button>'), 'bootstrap');
  assert.equal(pasted('<div class="col-md-6 mb-3">Left</div>\n<div class="col-md-6 mb-3">Right</div>'), 'bootstrap');
  assert.equal(pasted("new Vue({\n  el: '#app',\n  data: { message: 'Hello' }\n})"), 'vue');
  assert.equal(pasted('<li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>'), 'vue');
  const file = (head: string) => `<!doctype html>\n<html lang="en">\n<head>\n<title>My page</title>\n${head}\n</head>\n<body>\n<h1>Hello</h1>\n</body>\n</html>`;
  assert.equal(pasted(file('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/css/bootstrap.min.css">')), 'bootstrap', 'a whole page');
  assert.equal(pasted("import 'bootstrap/dist/css/bootstrap.min.css';"), 'bootstrap');
  assert.equal(pasted('npm install vue@3'), 'vue');
  assert.equal(pasted('How we bootstrap our company\nWe bootstrap everything ourselves and pay from sales.'), null);
  // Tailwind CSS, AngularJS and ordinary CSS use some of the same names.
  for (const text of ['<div class="ml-4 pl-2 float-left text-right sr-only">Menu</div>', "$scope.$on('saved', load); $scope.$broadcast('x');", '<div class="form-group"><span class="close">x</span></div>']) assert.ok(!['bootstrap', 'vue'].includes(pasted(text) ?? ''), text);
});

test('applications that do the same job are not checked next to each other', () => {
  const others = (id: string, o: Partial<TutorialInfo>, ...text: string[]) => detectOthers(PACKS, app(id), video({ tags: [], ...o }), lines(...text)).map((p) => p.app.id);
  assert.deepEqual(others('react', { title: 'React Tutorial', tags: ['react', 'vue', 'angular'] }), []);
  assert.deepEqual(others('tailwind', { title: 'Tailwind CSS or Bootstrap?' }), []);
  assert.deepEqual(others('vue', { title: 'Vue 3 with Tailwind CSS' }), ['tailwind']);
  assert.deepEqual(others('react', { title: 'React with Bootstrap 5' }), ['bootstrap']);
});
