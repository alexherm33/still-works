/** Reads a text that someone pasted, and finds out what it is about. The rules are those for a page in the extension, and one more for a loose piece of code. */
import { aboutText, detectApp, familyOf, isPartOf, mostNamed } from '../src/core/detect.ts';
import { excludesNew, matchTranscript } from '../src/core/match.ts';
import { findPhrase, hasPhrase, looksEnglish } from '../src/core/text.ts';
import type { AppPack, Segment, Transcript, TutorialInfo } from '../src/core/types.ts';

export interface Pasted { info: TutorialInfo; segments: Segment[] }

/** "2:31" in front of a line, or on a line of its own: a transcript that was copied from YouTube. */
const TIME = /^[[(]?\d{1,2}(?::\d{2}){1,2}[\])]?(?:\s+|$)/;
const CODE = /[{};]\s*$|=>|[\w\]]\(.*\)|<[/!]?[a-z][^>]*>|^(?:import|from|const|let|var|def|class|npm|npx|pip|select|create|alter)\s/i;
/** Longer lines than this are cut into sentences, so that a finding points to one of them. */
const LONG = 400;

export const isLink = (raw: string): boolean => /^\s*(?:https?:\/\/|www\.)\S+\s*$/i.test(raw);

/** `year` is what the visitor says about its age, or ''. */
export function readPasted(raw: string, year = '', now = Date.now()): Pasted {
  let lines = raw.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const timed = lines.filter((l) => TIME.test(l)).length >= 3;
  if (timed) lines = lines.map((l) => l.replace(TIME, '')).filter(Boolean);
  const first = lines[0] ?? '';
  // The title says most about a tutorial, so a sentence, a caption or a line of code must not be taken for one.
  const title = !timed && lines.length > 1 && first.length <= 120 && !/[.;,{}]$/.test(first) && !CODE.test(first) ? first : '';
  const texts = lines.flatMap((l) => (l.length > LONG ? l.split(/(?<=[.!?])\s+(?=[A-Z])/) : [l]));
  return {
    info: {
      id: 'pasted', medium: 'text', title, description: '', tags: [], channel: '', category: '', lengthSeconds: 0,
      // The middle of the year is the best guess, unless that is still to come.
      published: year ? new Date(Math.min(Date.UTC(Number(year), 6, 1), now)).toISOString() : '',
    },
    segments: texts.map((text, start) => ({ start, text })),
  };
}

/** Few words say nothing about a language, and code is the same in all of them. */
export function transcriptOf({ app }: AppPack, segments: Segment[]): Transcript {
  const few = segments.reduce((n, s) => n + s.text.split(' ').length, 0) < 12;
  const readable = few || looksEnglish(segments) || (app.codeNames && segments.some((s) => CODE.test(s.text)));
  return { state: readable ? 'ok' : 'not-english', segments };
}

/** The packages that are installed or imported: "react-router-dom" in `import { Link } from 'react-router-dom'`. */
function packages(segments: Segment[]): Set<string> {
  // Only what is in quotes or after a command: "we bootstrap it from home" installs nothing.
  const words = segments.flatMap(({ text }) => [
    ...[...text.matchAll(/\b(?:from|import|require)\b\s*\(?\s*(["'`])([^"'`]+)\1/g)].map((m) => m[2]!),
    ...[...text.matchAll(/\b(?:(?:npm|pnpm|yarn|bun)\s+(?:install|add|i)|npx)\s+([^"'`(),;]+)/g)].flatMap((m) => m[1]!.split(/\s+/)),
  ]);
  // "bootstrap/dist/css/bootstrap.min.css" and "vue@3" are from bootstrap and vue.
  return new Set(words.map((word) => word.replace(/(?<=.)@.*$/, '').replace(/^(@[^/]+\/[^/]+|[^@/][^/]*)\/.*$/, '$1').replace(/[.:]$/, '')));
}

/** The same for Python: "pandas" in `import pandas as pd`, and "django" in `from django.urls import path` or `pip install django==4.2`. */
function pythonPackages(segments: Segment[]): Set<string> {
  const words = segments.flatMap(({ text }) => [
    ...[/^(?:>>> )?from ([\w.]+) import\b/.exec(text)?.[1] ?? []].flat(),
    ...(/^(?:>>> )?import ([\w.]+(?: as \w+)?(?:, ?[\w.]+(?: as \w+)?)*)(?: ?#.*)?$/.exec(text)?.[1]?.split(',') ?? []),
    ...[...text.matchAll(/\b(?:pip3?|uv|poetry|conda)\s+(?:install|add|pip install)\s+([^"'`();]+)/g)].flatMap((m) => m[1]!.split(/\s+/)),
  ]);
  return new Set(words.map((word) => word.trim().toLowerCase().replace(/[^\w-].*$/, '')));
}

/** For a few lines without a title: the application whose changes, packages or name are in it, when that is clearly one. */
function fromNames(packs: AppPack[], segments: Segment[]): AppPack | null {
  const text = segments.map((s) => s.text).join(' ');
  const used = packages(segments);
  const inPython = pythonPackages(segments);
  const scored = packs.map((pack) => {
    const { app, changes } = pack;
    const { names, ambiguous = [], notWith = [], negative } = app.detect;
    if ([...negative, ...(app.living ? notWith : [])].some((n) => hasPhrase(text, n))) return { pack, score: 0 };
    const own = changes.filter((c) => !c.common);
    const known = new Set([...matchTranscript(own, segments, false, true), ...matchTranscript(own.filter((c) => !excludesNew(c)), segments, true, true)].map((m) => m.change.id)).size;
    const written = app.detect.code?.some((n) => hasPhrase(text, n));
    // "React" is a name, "react" can be an ordinary word.
    const named = names.some((n) => findPhrase(text, n).some((m) => !ambiguous.includes(n) || /^[A-Z]/.test(m[0])));
    return { pack, score: known * 2 + (written ? 2 : 0) + (app.npm?.some((n) => used.has(n)) || app.pip?.some((n) => inPython.has(n)) ? 2 : 0) + (named ? 1 : 0) };
  }).filter((s) => s.score).sort((a, b) => b.score - a.score);
  // Nearly every web page has some HTML, CSS and JavaScript in it.
  const specific = scored.filter((s) => !s.pack.app.living);
  const [first, second] = specific.length ? specific : scored;
  if (!first) return null;
  if (!second || first.score > second.score) return first.pack;
  if (scored.filter((s) => s.score === first.score).length > 2) return null;
  // React Router is always used together with React.
  return [first, second].find((s, i, both) => isPartOf(s.pack.app, both[1 - i]!.pack.app))?.pack ?? null;
}

/** `family` is filled when it is about SQL, but not which database. */
export function recognize(packs: AppPack[], { info, segments }: Pasted): { pack: AppPack | null; family: AppPack[] } {
  const family = familyOf(packs, info);
  const pack = detectApp(packs, info) ?? (family.length ? mostNamed(family, segments) : aboutText(packs, segments, info.title) ?? fromNames(packs, segments));
  return { pack, family };
}
