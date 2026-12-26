/** pandas and Django: packages that belong to Python, versions in requirements.txt, and names that are also an animal and a film. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp, detectOthers } from '../src/core/detect.ts';
import { readProject, textOf } from '../src/core/project.ts';
import { hasPhrase } from '../src/core/text.ts';
import { detectVersion } from '../src/core/versions.ts';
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
const project = (...text: string[]) => readProject(text.join('\n'), PACKS)?.map((r) => [r.pack.app.id, r.problem ?? r.version]);

const BLOG_1 = ["from django.conf.urls import url, include", "url(r'^admin/', include(admin.site.urls)),", 'from django.core.urlresolvers import reverse', 'author = models.ForeignKey(User)', '{% load staticfiles %}'];
const BLOG_6 = ['from django.urls import include, path', "path('admin/', admin.site.urls),", 'from django.urls import reverse', 'author = models.ForeignKey(User, on_delete=models.CASCADE)', '{% load static %}'];
const TITANIC = ['import pandas as pd', "df = pd.read_csv('train.csv', error_bad_lines=False)", 'df = df.append(extra, ignore_index=True)', "df['Age'].fillna(df['Age'].mean(), inplace=True)", 'for name, column in df.iteritems():'];

test('pandas and Django tutorials are recognised', () => {
  for (const title of ['Pandas Tutorial for Beginners', 'Python Pandas Tutorial (Part 1): Getting Started with Data Analysis', 'Complete Python Pandas Data Science Tutorial!', 'How to merge DataFrames in pandas']) assert.equal(which({ title }), 'pandas', title);
  for (const title of ['Read an Excel file with Python pandas', 'pandas groupby explained', 'Load a PostgreSQL table with pandas']) assert.equal(which({ title, category: 'Education' }), 'pandas', title);
  for (const title of ['Django Tutorial for Beginners', 'Python Django Course', 'Python Django Web Framework - Full Course for Beginners', 'Python Django Tutorial: Full-Featured Web App Part 1', 'Django REST Framework Tutorial', 'How to connect Django to PostgreSQL']) assert.equal(which({ title }), 'django', title);
  assert.equal(which({ medium: 'answer', title: 'Rename a column', topics: ['python', 'pandas', 'dataframe'] }), 'pandas');
  assert.equal(which({ medium: 'answer', title: 'Redirect after login', topics: ['python', 'django', 'django-views'] }), 'django');
});

test('a course about Python that also covers them is about Python', () => {
  for (const title of ['Python Full Course: NumPy, pandas and Django', 'Python Course for Beginners with Django project', 'Python Tutorial for Beginners', 'Python Tutorial: OOP', 'NumPy Tutorial for Beginners']) assert.equal(which({ title, tags: ['python', 'numpy', 'pandas', 'django'] }), 'python', title);
  assert.equal(which({ title: 'Matplotlib Tutorial', tags: ['python', 'matplotlib', 'pandas'], category: 'Education' }), null, 'a tag alone');
  assert.equal(which({ title: 'VS Code setup for Django tutorial' }), 'vscode');
  assert.equal(which({ title: 'Excel Tutorial for Beginners', tags: ['excel', 'pandas'] }), 'excel');
});

test('animals, a film and a guitarist are not', () => {
  for (const title of ['Giant pandas eating bamboo', 'How to draw a panda', 'Baby pandas playing in the snow', 'Django Unchained explained', 'Django Reinhardt guitar tutorial', 'How to play Django by Rocky Roberts']) assert.equal(which({ title }), null, title);
  assert.equal(which({ title: 'Pandas: facts for kids', description: 'Red pandas live in the mountains and pandas eat bamboo', category: 'Education' }), null);
  // These have versions of their own.
  for (const title of ['Wagtail Tutorial for Beginners', 'PySpark Tutorial', 'Polars vs pandas']) assert.equal(which({ title, tags: ['python', 'django', 'pandas'] }) === 'django' || which({ title, tags: ['python', 'django', 'pandas'] }) === 'pandas', false, title);
});

test('versions: in the title, in commands, in links and in tags', () => {
  assert.deepEqual(from('django', { title: 'Django 4.2 Tutorial' }).versions, ['4.2']);
  assert.deepEqual(from('django', { title: 'Python Django 3.2.5 tutorial' }).versions, ['3.2']);
  assert.deepEqual(from('django', { title: 'Django 1.11 Tutorial' }).versions, ['1.11']);
  assert.deepEqual(from('pandas', { title: 'What is new in pandas 2.2.1' }).versions, ['2.2']);
  assert.deepEqual(from('pandas', { title: 'pandas 0.14 basics' }).versions, ['0.16']);
  assert.deepEqual(from('django', {}, 'pip install django==3.2.13').versions, ['3.2']);
  assert.deepEqual(from('django', {}, 'pip install "Django~=4.2.0"').versions, ['4.2']);
  assert.deepEqual(from('pandas', {}, 'numpy==1.24.0', 'pandas==1.5.3').versions, ['1.5']);
  assert.deepEqual(from('django', {}, '# https://docs.djangoproject.com/en/3.0/ref/settings/').versions, ['3.0']);
  const docs = from('django', { id: 'https://docs.djangoproject.com/en/2.2/topics/http/urls/' }, 'Changed in Django 2.1: the old way was removed.');
  assert.deepEqual([docs.versions, docs.snippet], [['2.2'], 'docs.djangoproject.com/en/2.2/topics/http/urls/'], 'its own documentation');
  assert.deepEqual(from('django', { id: 'https://docs.djangoproject.com/en/stable/topics/http/urls/' }).versions, []);
  assert.deepEqual(from('django', { medium: 'answer', topics: ['python', 'django', 'django-1.8'] }).versions, ['1.8']);
  assert.equal(from('django', { published: '2023-01-10' }, 'pip install django-crispy-forms==1.14.0').source, 'date', 'another package');
  assert.equal(from('pandas', { published: '2023-05-01' }, 'pip install geopandas==0.13').source, 'date', 'another package');
});

test('old code in a later tutorial is recognised', () => {
  const blog = check('django', { published: '2018-06-01' }, BLOG_1);
  assert.equal(blog.verdict.from, '1.11');
  assert.equal(blog.verdict.kind, 'outdated');
  assert.deepEqual(found(blog), ['admin-include-20', 'load-staticfiles-30', 'on-delete-20', 'url-40', 'urlresolvers-20']);
  assert.deepEqual(found(check('django', { title: 'Django 1.11 blog' }, BLOG_6)), []);
  assert.deepEqual(from('django', { published: '2023-06-01' }, "url(r'^about/$', views.about)").versions, ['3.2']);
  assert.equal(from('django', { published: '2023-06-01' }, "url(r'^about/$', views.about)", 'Now it is re_path or path').source, 'date');
  assert.equal(from('django', { published: '2023-06-01' }, "url(r'^about/$', views.about)", 'Now it is re_path or path').sign, undefined);
});

test('old pandas code, step by step', () => {
  const r = check('pandas', { title: 'Titanic with pandas 1.3' }, TITANIC);
  assert.equal(r.verdict.kind, 'outdated');
  assert.deepEqual(found(r), ['append-20', 'bad-lines-20', 'chained-inplace-30', 'iteritems-20']);
  assert.equal(check('pandas', { title: 'Titanic with pandas 1.3' }, TITANIC, '1.5').verdict.kind, 'works', 'nothing is gone in 1.5');
  assert.deepEqual(found(check('pandas', { title: 'pandas 1.3' }, ['result.append(row)', 'names.append("x")', 'for k, v in d.iteritems():', 'df = pd.concat([df1, df2])'])), [], 'lists and dictionaries have these too');
});

test('"…" stays within the same brackets', () => {
  assert.ok(hasPhrase("df.resample('D', how='sum')", 'resample(…how='));
  assert.ok(hasPhrase("df.resample(rule('D'), how='sum')", 'resample(…how='));
  assert.ok(!hasPhrase("df.resample('D').join(other, how='left')", 'resample(…how='));
  assert.ok(!hasPhrase("df.resample('D', how=='x')", 'resample(…how='));
  assert.ok(hasPhrase("df.drop(['a', 'b'], 1)", '.drop([…], 1)'));
  assert.ok(!hasPhrase("df.drop(['a', 'b'], axis=1)", '.drop([…], 1)'));
  const slow = `${'df.fillna((('.repeat(3000)} method`;
  const start = performance.now();
  hasPhrase(slow, '.fillna(…method=');
  assert.ok(performance.now() - start < 500, 'open brackets without an end do not slow it down');
});

test('small differences that decide', () => {
  const pd = (...text: string[]) => found(check('pandas', { title: 'pandas 1.0' }, text));
  assert.deepEqual(pd("df.drop('a', 1)"), ['drop-axis-20']);
  assert.deepEqual(pd("df.drop('a', axis=1)"), []);
  assert.deepEqual(pd("df['a'].fillna(0, inplace=True)"), ['chained-inplace-30']);
  assert.deepEqual(pd('df.fillna(0, inplace=True)'), [], 'this one still works');
  assert.deepEqual(pd('df.dropna(inplace=True)'), ['inplace-31']);
  assert.deepEqual(pd("df.resample('M').sum()"), ['month-alias-30']);
  assert.deepEqual(pd("df.resample('MS').sum()", "df['date'].dt.to_period('M')"), [], 'the start of the month, and periods, keep their names');
  assert.deepEqual(pd('df.corr()'), ['numeric-only-20']);
  assert.deepEqual(pd('df.corr(numeric_only=True)'), []);
  const dj = (...text: string[]) => found(check('django', { title: 'Django 1.11' }, text));
  assert.deepEqual(dj("STATICFILES_STORAGE = 'whitenoise.storage.CompressedStaticFilesStorage'"), ['storages-51']);
  assert.deepEqual(dj('from django.contrib.staticfiles.storage import staticfiles_storage'), []);
  assert.deepEqual(dj("'DIRS': [os.path.join(BASE_DIR, 'templates')]"), ['pathlib-31']);
  assert.deepEqual(dj('import os', "'DIRS': [os.path.join(BASE_DIR, 'templates')]"), []);
  assert.deepEqual(dj('if request.user.is_authenticated():'), ['is-authenticated-20']);
  assert.deepEqual(dj('if request.user.is_authenticated:'), []);
  assert.deepEqual(dj("path('login/', auth_views.LoginView.as_view())"), []);
  assert.deepEqual(dj("url(r'^login/$', auth_views.login)"), ['auth-views-21', 'url-40']);
});

test('new names in a tutorial that is newer than your version', () => {
  assert.deepEqual(found(check('django', { title: 'Django 6.0 background tasks' }, ['from django.tasks import task', "path('x/', x)", 'from django.urls import path'], '4.2')), ['tasks-60']);
  assert.deepEqual(found(check('pandas', { title: 'pandas 3.0' }, ["df.assign(c=pd.col('a') + 1)"], '2.2')), ['pd-col-30']);
});

test('requirements.txt sets the versions', () => {
  assert.deepEqual(project('Django==4.2.7', 'pandas==2.1.3', 'numpy==1.26.2'), [['pandas', '2.1'], ['django', '4.2']]);
  assert.deepEqual(project('# web', '-r base.txt', 'Django>=4.2,<5.0  # long-term', 'psycopg2-binary>=2.9 ; python_version >= "3.8"', 'pandas[excel]~=2.0', '', 'git+https://github.com/a/b.git'), [['pandas', '2.3'], ['django', '4.2']]);
  assert.deepEqual(project('django~=4.1.3'), [['django', '4.1']]);
  assert.deepEqual(project('django==3.*'), [['django', '3.2']]);
  assert.deepEqual(project('django<4.2.7'), [['django', '4.2']]);
  assert.deepEqual(project('django (>=3.2, <4)'), [['django', '3.2']]);
  assert.deepEqual(project('django'), [['django', '']]);
  assert.deepEqual(project('django>=4.2'), [['django', '']], 'pip takes the newest');
  assert.deepEqual(project('django==6.1.4', 'pandas!=2.0.0'), [['pandas', ''], ['django', '']]);
  assert.deepEqual(project('django==0.96', 'pandas==99.0'), [['pandas', 'unknown'], ['django', 'unknown']]);
  assert.deepEqual(project('pandas @ file:///croot/pandas_1692289311655/work'), [['pandas', 'unreadable']]);
  assert.deepEqual(project('numpy=1.26.0=py311h9b08913_0', 'pandas=1.5.3=py311heda8569_0'), [['pandas', '1.5']], 'a list from conda');
  assert.deepEqual(project('Django==4.2.7 \\', '    --hash=sha256:8e0f1c2b5e5a'), [['django', '4.2']]);
  assert.deepEqual(project('djangorestframework==3.14.0', 'django-filter==23.5'), [], 'other packages');
  for (const text of ['<b>no</b>', 'This is a letter to my aunt.', 'name: env\ndependencies:\n  - pandas']) assert.equal(project(text), undefined, text);
});

test('a requirements.txt from PowerShell', () => {
  const text = 'Django==4.2.7\r\npandas==2.1.3\r\n';
  const wide = new Uint8Array([0xff, 0xfe, ...[...text].flatMap((c) => [c.charCodeAt(0), 0])]);
  assert.deepEqual(project(textOf(wide.buffer)), [['pandas', '2.1'], ['django', '4.2']]);
  assert.deepEqual(project(textOf(new TextEncoder().encode(`\uFEFF${text}`).buffer as ArrayBuffer)), [['pandas', '2.1'], ['django', '4.2']]);
});

test('Python, pandas and Django are checked together, and Django with Bootstrap', () => {
  const others = (id: string, o: Partial<TutorialInfo>, ...text: string[]) => detectOthers(PACKS, app(id), page(o), lines(...text)).map((p) => p.app.id).sort();
  assert.deepEqual(others('django', { title: 'Django blog with Bootstrap 4' }), ['bootstrap']);
  assert.deepEqual(others('pandas', { title: 'pandas', tags: ['python'] }), ['python']);
  assert.ok(!others('pandas', { title: 'pandas', tags: ['python'] }, 'React is a library', 'React').includes('react'));
});

test('a loose piece of Python', () => {
  assert.equal(pasted(TITANIC.join('\n')), 'pandas');
  assert.equal(pasted("import pandas as pd\nimport numpy as np\n\ndf = pd.DataFrame({'a': [1, 2]})\nprint(df)"), 'pandas');
  assert.equal(pasted(BLOG_1.join('\n')), 'django');
  assert.equal(pasted('from django.db import models\n\nclass Post(models.Model):\n    title = models.CharField(max_length=100)'), 'django');
  assert.equal(pasted("{% extends 'base.html' %}\n{% load static %}\n<form method=\"post\">{% csrf_token %}{{ form }}</form>"), 'django');
  assert.equal(pasted("pip install django==4.2\ndjango-admin startproject mysite"), 'django');
  assert.equal(pasted("name = raw_input('Name: ')\nprint 'Hello', name"), 'python');
  assert.notEqual(pasted("import requests\nfrom flask import Flask\napp = Flask(__name__)"), 'django');
});
