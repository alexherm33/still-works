/** Coding and office applications: whole-number versions, subscriptions, applications without versions, and written pages. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp } from '../src/core/detect.ts';
import { detectVersion } from '../src/core/versions.ts';
import type { AppPack, TutorialInfo } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { comment, lines, none, spoken, video } from './helpers.ts';

const app = (id: string) => packById(id) as AppPack;
const page = (o: Partial<TutorialInfo> = {}) => video({ medium: 'page', tags: [], category: '', channel: '', title: '', ...o });
const version = (id: string, o: Partial<TutorialInfo>, ...text: string[]) => detectVersion(app(id).app, page(o), lines(...text));
const check = (id: string, o: Partial<TutorialInfo>, text: string[], userVersion = app(id).app.latestStable, comments: string[] = []) =>
  analyze({ pack: app(id), video: page(o), userVersion, transcript: spoken(...text), comments: comments.map((c) => comment(c)) });
const found = (r: ReturnType<typeof check>) => r.matches.map((m) => m.change.id).sort();
const which = (o: Partial<TutorialInfo>) => detectApp(PACKS, video({ tags: [], ...o }))?.app.id ?? null;

test('finds coding and office tutorials', () => {
  assert.equal(which({ title: 'React Tutorial for Beginners' , tags: ['javascript'] }), 'react');
  assert.equal(which({ title: 'Next.js 14 Full Course' }), 'nextjs');
  assert.equal(which({ title: 'Tailwind CSS Crash Course' }), 'tailwind');
  assert.equal(which({ title: 'Python for Beginners - Learn Coding with Python in 1 Hour' }), 'python');
  assert.equal(which({ title: 'Node.js and Express.js - Full Course' }), 'node');
  assert.equal(which({ title: 'VS Code setup for Python beginners' }), 'vscode');
  assert.equal(which({ title: 'Excel Tutorial for Beginners', tags: ['microsoft excel'] }), 'excel');
  assert.equal(which({ title: 'How to make a table of contents in Word' }), 'word');
  assert.equal(which({ title: 'PowerPoint morph transition tutorial' }), 'powerpoint');
  assert.equal(which({ title: 'Google Sheets Tutorial for Beginners' }), 'google-sheets');
  assert.equal(which({ title: 'How to build a second brain in Notion', tags: ['notion template'] }), 'notion');
});

test('ordinary words are not applications', () => {
  assert.equal(which({ title: 'How to excel at your job', description: 'Learn to excel in life' }), null);
  assert.equal(which({ title: 'How to react to criticism', category: 'Education' }), null);
  assert.equal(which({ title: 'How to feed a ball python', description: 'My snake and its terrarium' }), null);
  assert.equal(which({ title: 'React Tutorial for Beginners', category: '' }), 'react');
  assert.equal(which({ medium: 'page', title: 'Build a small shop with React 17 and Tailwind CSS' }), 'react', 'the one named first');
  assert.equal(which({ title: 'Kids react 10 times faster, explained', category: 'Education' }), null);
  assert.equal(which({ title: 'How parents react: a course', category: 'Education' }), null);
  assert.equal(which({ title: 'The notion of time explained', category: 'Education' }), null);
  assert.equal(which({ title: 'How to learn a new word every day', category: 'Education' }), null);
  assert.equal(which({ title: 'React Native Tutorial for Beginners', tags: ['react native', 'javascript'] }), null, 'React Native has its own versions');
});

test('Stack Overflow tags and subreddits decide, whatever the title says', () => {
  assert.equal(which({ medium: 'answer', title: 'Why is my component not updating?', topics: ['javascript', 'reactjs'] }), 'react');
  assert.equal(which({ medium: 'answer', title: 'How do I list files?', topics: ['python', 'python-3.x'] }), 'python');
  assert.equal(which({ medium: 'post', title: 'My first dashboard', topics: ['excel'] }), 'excel');
  assert.equal(which({ medium: 'answer', title: 'How do I undo a commit?', topics: ['git'] }), null);
});

test('whole-number versions and minor versions that are not in the list', () => {
  assert.deepEqual(version('react', { title: 'React 18 tutorial' }).versions, ['18']);
  assert.deepEqual(version('react', { title: 'React 18.2 tutorial' }).versions, ['18']);
  assert.deepEqual(version('react', { title: 'React 16.13 tutorial' }).versions, ['16.8']);
  assert.deepEqual(version('react', { title: 'React 16.4 tutorial' }).versions, ['16']);
  assert.deepEqual(version('node', { title: 'Node v20.9.0 installation' }).versions, ['20']);
  assert.deepEqual(version('nextjs', { title: 'Next.js 13.4 app router' }).versions, ['13']);
  assert.deepEqual(version('excel', { title: 'Excel 2016 tutorial' }).versions, ['2016']);
  assert.equal(version('excel', { title: 'Excel 2016 tutorial' }).approximate, false);
});

test('Python 3.1 and 3.10 are different versions', () => {
  assert.deepEqual(version('python', { title: 'Python 3.10 tutorial' }).versions, ['3.10']);
  assert.deepEqual(version('python', { title: 'Python 3.10.4 tutorial' }).versions, ['3.10']);
  assert.deepEqual(version('python', { title: 'Python 3 tutorial', published: '2021-03-01' }).versions, ['3.9']);
});

test('versions of other software do not count', () => {
  assert.equal(version('python', { title: 'Python Django 3.2 tutorial', published: '2022-01-01' }).source, 'date');
  assert.equal(version('node', { title: 'Node.js with Express 4.18', published: '2023-06-01' }).source, 'date');
  assert.equal(version('react', { title: '10 React projects', published: '2023-06-01' }).source, 'date');
  assert.equal(version('react', { title: 'React 15 questions for interviews', published: '2023-06-01' }).source, 'date');
});

test('Microsoft 365 means the newest features at that time', () => {
  assert.deepEqual(version('excel', { title: 'Excel 365 tutorial', published: '2020-03-01' }).versions, ['2019']);
  assert.equal(version('excel', { title: 'Excel 365 tutorial', published: '2020-03-01' }).approximate, true);
  assert.deepEqual(version('excel', { title: 'Excel 365 tutorial', published: '2026-03-01' }).versions, ['365']);
});

test('old React code in an article', () => {
  const r = check('react', { title: 'Getting started with React 17' }, ['Run npx create-react-app my-app', "ReactDOM.render(<App />, document.getElementById('root'))", 'Heading.defaultProps = { text: 1 }', 'class A { render() { return this.refs.input } }']);
  assert.equal(r.verdict.kind, 'outdated');
  assert.deepEqual(found(r), ['create-react-app-19', 'create-root-18', 'default-props-19', 'string-refs-19']);
  assert.match(r.verdict.reasons[0]!, /^The text mentions 4 things that changed between 17 and 19/);
});

test('an answer that explains the new way is not outdated, however far apart old and new are', () => {
  const filler = 'This paragraph explains something else. '.repeat(10);
  const r = check('react', { medium: 'answer', title: 'ReactDOM.render is no longer supported', published: '2022-02-01' }, ['ReactDOM.render was replaced.', filler, 'const root = createRoot(container)']);
  assert.deepEqual(found(r), []);
  assert.equal(r.verdict.kind, 'works');
});

test('Python 2 code from years when Python 3 already existed', () => {
  const r = check('python', { title: 'Python tutorial', published: '2013-05-01' }, ['name = raw_input("Name: ")', 'print "Hello", name', 'for i in xrange(10): pass']);
  assert.deepEqual(r.finding.versions, ['2.7']);
  assert.equal(r.finding.sign, 'raw_input');
  assert.equal(r.verdict.kind, 'outdated');
  assert.equal(r.verdict.confidence, 'low');
  assert.deepEqual(version('python', { title: 'Python tutorial', published: '2023-05-01' }, 'the old name was raw_input').versions, ['3.11']);
});

test('print with brackets is not Python 2', () => {
  assert.deepEqual(found(check('python', { title: 'Python 2.7 and 3 basics' }, ['print("Hello")', "print('Hello')"], '3.15')), []);
  const comment = check('python', {}, ["# This will print 'Hello, World!' as the output", 'print ("Hello, World!")']);
  assert.deepEqual([comment.finding.versions, found(comment)], [[], []], 'the word in a sentence');
});

test('a tutorial newer than the user’s Excel', () => {
  const r = check('excel', { title: 'Excel 2024: new functions' }, ['Type =XLOOKUP(A1, B:B, C:C)', 'Then use =TEXTSPLIT(A1, ",")'], '2019');
  assert.deepEqual(found(r), ['text-functions-2024', 'xlookup-2021']);
  assert.equal(r.verdict.kind, 'some');
  assert.equal(r.verdict.direction, 'newer');
});

test('applications without versions are compared by date, and the date is not an estimate', () => {
  const r = check('google-sheets', { title: 'Google Sheets scripts', published: '2020-05-10' }, ['Click Tools and open the script editor']);
  assert.deepEqual(found(r), ['script-editor']);
  assert.equal(r.verdict.kind, 'some');
  assert.equal(r.verdict.confidence, 'high');
  assert.deepEqual(r.verdict.reasons, ['The text mentions 1 thing that changed since May 2020.']);
  assert.equal(check('google-sheets', { title: 'Google Sheets 2020 tutorial', published: '2023-05-10' }, ['open the script editor']).verdict.kind, 'works', 'written after the change');
  assert.equal(check('vscode', { title: 'VS Code 1.40 tips', published: '2019-11-20' }, ['set python.linting']).finding.versions[0], '2019-11');
});

test('an old date alone never means outdated', () => {
  for (const { app: a } of PACKS) {
    const r = analyze({ pack: app(a.id), video: page({ title: a.name, published: '2016-06-01' }), userVersion: a.latestStable, transcript: none, comments: [] });
    assert.notEqual(r.verdict.kind, 'outdated', a.id);
  }
});

test('a page without date or version', () => {
  const old = check('react', { title: 'React course, lesson 4' }, ['ReactDOM.render(<App />, root)', 'this.refs.input', 'React.createFactory("a")', 'findDOMNode(this)']);
  assert.equal(old.verdict.kind, 'some', 'never outdated without knowing how old it is');
  assert.equal(old.verdict.confidence, 'low');
  assert.equal(check('react', { title: 'React course, lesson 4' }, ['Write a component']).verdict.kind, 'unknown');
});

test('a later edit lowers the confidence', () => {
  const fresh = check('google-docs', { title: 'Google Docs', published: '2020-01-01' }, ['open the script editor']);
  const edited = check('google-docs', { title: 'Google Docs', published: '2020-01-01', updated: '2024-01-01' }, ['open the script editor']);
  assert.equal(fresh.verdict.confidence, 'high');
  assert.equal(edited.verdict.confidence, 'medium');
  assert.match(edited.verdict.confidenceNotes.join(' '), /edited later, in 2024/);
});

test('comments under an answer', () => {
  const r = check('react', { medium: 'answer', title: 'How to render', published: '2020-01-01' }, ['Use the render call'], '19', ["This doesn't work in React 19", 'In v18 this was removed', 'Thanks!']);
  assert.equal(r.comments.length, 2);
  assert.equal(r.verdict.kind, 'some');
  const s = check('google-sheets', { published: '2020-05-10' }, ['Click something'], undefined, ["In 2024 I can't find this menu", "In 2019 I couldn't find it"]);
  assert.equal(s.comments.length, 1);
});

test('React Router is judged by its own versions', () => {
  assert.equal(which({ title: 'React Router Tutorial', tags: ['react'] }), 'react-router');
  assert.equal(which({ title: 'Routing in React with React Router v6', description: 'how to use react router' }), 'react-router');
  assert.equal(which({ title: 'React Full Course: Hooks, React Router, Redux', tags: ['react'] }), 'react');
  assert.equal(which({ medium: 'answer', title: 'How to redirect in React?', topics: ['reactjs', 'react-router'] }), 'react-router');
  assert.equal(which({ medium: 'answer', title: 'How to focus an input in React?', topics: ['reactjs'] }), 'react');
  assert.deepEqual(version('react-router', { title: 'React Router v6.4 tutorial' }).versions, ['6']);
  assert.deepEqual(version('react-router', { title: 'Routing' }, 'npm install react-router-dom@5').versions, ['5']);
  assert.deepEqual(version('tailwind', { title: 'Styling a page' }, 'npm install -D tailwindcss@3 postcss').versions.map((v) => v.split('.')[0]), ['3']);
});

test('a version in brackets, and a title that only names a function', () => {
  assert.deepEqual(version('tailwind', { title: 'Get started with Tailwind CSS ( version 3.1.6 )' }).versions, version('tailwind', { title: 'Tailwind CSS 3.1.6' }).versions);
  assert.equal(version('tailwind', { title: 'Get started with Tailwind CSS ( version 3.1.6 )' }).source, 'title');
  assert.equal(which({ title: 'React router with hooks ( useHistory useParam useLocation )', category: 'Science & Technology' }), 'react-router');
});

test('old and current React Router code', () => {
  const old = check('react-router', { title: 'React Router v5 tutorial' }, ['<Switch>', '<Route exact path="/" component={Home} />', 'const history = useHistory()'], '6');
  assert.deepEqual(found(old), ['exact-6', 'route-element-6', 'switch-6', 'use-history-6']);
  assert.equal(old.verdict.kind, 'outdated');
  const both = check('react-router', { title: 'React Router v5 to v6' }, ['Replace <Switch> with <Routes>', 'useHistory becomes useNavigate'], '6');
  assert.deepEqual(found(both), []);
  const v7 = check('react-router', { title: 'React Router 7 tutorial' }, ['npm install react-router-dom', '<Routes>'], '8');
  assert.equal(v7.verdict.kind, 'some');
});

test('a changed name in the title counts, even without a usable transcript', () => {
  const pack = app('react-router');
  const info = video({ title: 'React Router v5: useHistory explained', tags: [], description: '' });
  const run = (transcript = none) => analyze({ pack, video: info, userVersion: '8', transcript, comments: [] });
  assert.equal(run().verdict.kind, 'some');
  assert.match(run().verdict.reasons[0]!, /^The title mentions 1 thing/);
  assert.equal(run(spoken('call use history and push')).matches[0]!.via, 'title');
  assert.equal(run(spoken('first we call the use history hook')).matches.filter((m) => m.change.id === 'use-history-6').length, 1, 'counts once');
  assert.deepEqual(run(spoken('in version 6 this became useNavigate')).matches, [], 'the video explains the new way');
  // The question on Stack Overflow names the old way; the answer below it is what counts.
  assert.deepEqual(found(check('react-router', { medium: 'answer', title: 'useHistory does not work', published: '2020-05-01' }, ['Update your import'])), []);
});

test('"prior to React 16.8" is not the version of the tutorial', () => {
  const v = detectVersion(app('react').app, video({ title: 'React JS Crash Course', published: '2021-01-18', tags: [], description: '' }), lines('now prior to react version 16.8 we had to use class components'));
  assert.deepEqual([v.source, v.versions], ['date', ['17']]);
});
