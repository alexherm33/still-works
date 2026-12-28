/** Shared types. Nothing in src/core may know about YouTube or about one particular application. */

export type Severity = 'breaking' | 'moved' | 'minor';

export interface Change {
  id: string;
  /** First release that has the change. */
  version: string;
  area: string;
  change: string;
  old: string;
  new: string;
  /** Phrases a tutorial made BEFORE the change would use. "…" stands for anything within the same brackets: "resample(…how=". */
  keywords: string[];
  /** How automatic captions write a name: "cell padding" for cellpadding. In a text those are ordinary words, so there they are not used. */
  spoken?: string[];
  /** Phrases a tutorial made AFTER the change would use (for tutorials newer than the user's version). */
  newKeywords?: string[];
  /** At least one of these words must be near the keyword. */
  requires?: string[];
  /** None of these words may be near the keyword. */
  excludes?: string[];
  /** Other applications use these names too, such as Tailwind CSS with "ml-4". So they do not tell what a loose piece of code is about. */
  common?: boolean;
  /** Affects every tutorial from before this version, whatever it is about. */
  baseline?: boolean;
  severity: Severity;
  source: string;
  /** Sentence from the source page; `npm run check-sources` confirms it. */
  quote: string;
  also?: { url: string; quote: string };
  /** Code copied from the official page (`url`, or else `source`). `npm run check-sources` confirms it. */
  example?: { before?: string; after: string; url?: string };
}

export interface AppConfig {
  id: string;
  name: string;
  latestStable: string;
  /** Day on which the releases and changes were last compared with the official pages. */
  checked: string;
  releasesSource: string;
  /** The change list has names from code, which are the same in every language. */
  codeNames?: boolean;
  /** Names in package.json. */
  npm?: string[];
  /** Names in requirements.txt. */
  pip?: string[];
  /** Addresses that have the version right after them, such as "docs.djangoproject.com/en/". New projects have those in their code. */
  versionLinks?: string[];
  /** [version, ISO date], oldest first. Order in this list defines which version is newer. */
  releases: [string, string][];
  /** Switched off until the user turns it on. */
  offByDefault?: boolean;
  /** Updates itself and has no version people talk about. Months take the place of versions ("2021-10"); src/data.ts fills `releases`. */
  continuous?: { since: string; checked: string };
  /** A language without versions to choose, such as CSS. Everything outdated on its list counts, whatever the date of the tutorial. */
  living?: boolean;
  /** Part of something larger that people name instead: MySQL is one kind of SQL. */
  family?: { name: string; topics: string[]; /** Members without a list here. */ others?: string[] };
  /** Minor versions that are not in the list count as the closest listed one: React 18.2 is 18. */
  floor?: boolean;
  /** Subscription edition that always has the newest features. In an older tutorial it means "the newest at that time". */
  rolling?: string;
  rollingLabel?: string;
  /**
   * A version with a name instead of a number: New Outlook. It counts for a tutorial when its title has one of the phrases, but none of `unless`.
   * `label` is the full name, which is shown without the name of the application before it.
   */
  editions?: { version: string; label: string; phrases: string[]; unless?: string[] }[];
  /**
   * Old versions that stayed in use next to newer ones, oldest first. Each has signs: code that no longer works after that version.
   * When a tutorial names no version, a sign says more than its date. `unless` has names that only newer texts use.
   */
  legacy?: { version: string; /** From this day the signs no longer count. */ until?: string; source: string; signs: string[]; unless?: string[] }[];
  aliases: Record<string, string>;
  /** Extra "whole series" notations, such as Blender's 2.7 for 2.70-2.79. */
  seriesPrefixes?: string[];
  detect: {
    names: string[];
    /** Words that may stand directly before a version number. */
    mentions: string[];
    /** Names that are also ordinary words and need supporting evidence. */
    ambiguous?: string[];
    /** The name is written in small letters, so a capital does not tell it from the ordinary word: pandas. */
    lowercase?: boolean;
    /** The applications this one is used inside. A title or tag that names both is about this one: "Routing in React with React Router". */
    partOf?: string | string[];
    /** People follow whole courses about this one: "Python Django Course" is about Django, while "React Course with React Router" is about React. */
    subject?: boolean;
    /** Applications with the same word here are often used together, so one tutorial can be about several of them. */
    stack?: string | string[];
    /** Applications that do the same job. Tags often name them all, but a tutorial is about one of them. */
    rivals?: string[];
    /** Names in code that only this application has, to recognise a loose piece of code. */
    code?: string[];
    /** Frameworks with versions of their own and no list here. A title or tag that names one is not about the bare language. */
    notWith?: string[];
    /** Stack Overflow tags and subreddits that are only about this application. */
    topics?: string[];
    /** Accept "Beginner Tutorial 2.8" in a title, without the name right before the number. */
    bareVersions?: boolean;
    terms: string[];
    channels: string[];
    negative: string[];
  };
}

export interface AppPack { app: AppConfig; changes: Change[] }

/** A caption line with its second, or a paragraph with its position on the page. */
export interface Segment { start: number; text: string }

export type TranscriptState = 'ok' | 'none' | /** Captions, but nobody speaks. */ 'silent' | 'failed' | 'not-english' | 'pending';

export interface Transcript { state: TranscriptState; segments: Segment[] }

/** Where the tutorial was found. Decides the wording: a video has a transcript, a page has text. `text` is pasted on the website. */
export type Medium = 'video' | 'page' | 'answer' | 'post' | 'text';

export interface TutorialInfo {
  /** Words from the address of a page, the most specific part first. Only used to recognise the application. */
  address?: string;
  id: string;
  /** Default: video. */
  medium?: Medium;
  title: string;
  description: string;
  tags: string[];
  channel: string;
  category: string;
  /** ISO date, or '' when unknown. */
  published: string;
  /** Date of the last edit, when the page mentions one. */
  updated?: string;
  /** Stack Overflow tags or the subreddit. */
  topics?: string[];
  lengthSeconds: number;
}

export interface ReaderComment { id: string; author: string; text: string; url: string }

export type VersionSource = 'title' | 'description' | 'transcript' | 'tag' | 'date' | 'none';

export interface VersionFinding {
  source: VersionSource;
  /** All versions covered, oldest first. */
  versions: string[];
  /** The version that is named, when it came out after the list was made. `versions` then has the newest one on the list. */
  unlisted?: string;
  /** True when only a series was named ("Godot 4") and the exact release was derived from the upload date. */
  approximate: boolean;
  /** Uploaded before the first release in the data file, so the real version is older than `versions` says. */
  beforeList?: boolean;
  /** Old code that gave the version away, such as raw_input for Python 2. */
  sign?: string;
  /** Text that contained the version. */
  snippet: string;
  start?: number;
}

export interface ChangeMatch {
  change: Change;
  hits: { start: number; text: string; phrase: string }[];
  /** `title` matches have no hits: there is no moment to jump to. */
  via: 'transcript' | 'title' | 'ai';
}

export interface CommentEvidence { comment: ReaderComment; kind: 'problem' | 'confirms'; excerpt: string }

export type VerdictKind = 'works' | 'some' | 'outdated' | 'unknown';
export type Confidence = 'high' | 'medium' | 'low';

export interface Verdict {
  kind: VerdictKind;
  confidence: Confidence;
  /** Tutorial version used for the comparison, '' when unknown. */
  from: string;
  to: string;
  direction: 'older' | 'same' | 'newer' | 'unknown';
  reasons: string[];
  confidenceNotes: string[];
  baseline: Change[];
}
