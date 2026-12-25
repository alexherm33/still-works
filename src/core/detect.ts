import type { AppConfig, AppPack, Medium, Segment, TutorialInfo } from './types.ts';
import { findPhrase, hasPhrase } from './text.ts';

const TUTORIAL = ['tutorial', 'tutorials', 'how to', 'learn', 'beginner', 'beginners', 'guide', 'course', 'step by step', 'for dummies', 'basics', 'explained', 'introduction', 'intro to', 'crash course', 'lesson', 'tips', 'workflow', 'walkthrough', 'getting started', 'masterclass', 'quick tip', 'create a', 'create', 'make a', 'making a', 'modeling a', 'modelling a', 'easy', 'fast way', 'techniques', 'understanding', 'overview', 'enable', 'fix', 'using', 'build', 'building', 'set up', 'setup', 'project', 'projects', 'full course', 'for students', 'visualized', 'visually',
  // Dutch
  'handleiding', 'cursus', 'uitleg', 'legt uit', 'leren', 'leer', 'voor beginners', 'stap voor stap', 'introductie', 'inleiding', 'hoe maak', 'hoe werkt', 'hoe gebruik', 'hoe kun je', 'hoe kan je', 'maken', 'gebruiken', 'instellen', 'invoegen', 'les', 'lessen'];
/** "TypeScript in 100 Seconds", "Excel in 10 minuten" */
const IN_MINUTES = /\bin\s+(?:just\s+|only\s+|under\s+)?(?:\d+\+?|one|an?|één)\s*(?:seconds?|seconden|minutes?|mins?|minuten|minuut|hours?|uur)\b/i;
const NOT_TUTORIAL = ['short film', 'trailer', 'teaser', 'showreel', 'demo reel', 'demoreel', 'news', 'podcast', 'interview', 'reaction', 'gameplay', "what's new", 'whats new', 'new features', 'release', 'open movie', 'timelapse', 'time lapse', 'speed art', 'devlog', 'review', 'music video', 'livestream', 'unboxing'];

const LESSON = ['tutorial', 'course', 'crash course', 'full course', 'basics', 'for beginners', 'project', 'explained', 'cursus', 'handleiding', 'voor beginners', 'uitleg'];

const mediumOf = (video: TutorialInfo): Medium => video.medium ?? 'video';
const count = (text: string, phrases: string[]) => phrases.filter((p) => hasPhrase(text, p)).length;

const isOnTopic = (app: AppConfig, video: TutorialInfo): boolean => (video.topics ?? []).some((t) => app.detect.topics?.includes(t.toLowerCase()));
const isWithFramework = (app: AppConfig, video: TutorialInfo): boolean => Boolean(app.detect.notWith?.some((n) => hasPhrase(`${video.title} | ${(video.topics ?? []).join(' | ')}`, n)));

/** How strongly the video is about the application. 3 or more counts as "about it". */
export function appScore({ app }: AppPack, video: TutorialInfo): number {
  const { names, terms, channels, negative, ambiguous = [] } = app.detect;
  const tags = video.tags.join(' | ');
  const everything = `${video.title}\n${tags}\n${video.description}`;
  const nameIn = (text: string) => names.filter((n) => hasPhrase(text, n));
  const inTitle = nameIn(video.title);
  const inTags = nameIn(tags);
  const support = count(everything, terms);
  const known = channels.includes(video.channel.trim().toLowerCase());

  const onTopic = isOnTopic(app, video);
  // A jQuery or Angular tutorial depends on the version of those, and nearly every web tutorial mentions CSS somewhere.
  if (isWithFramework(app, video) || (app.living && !onTopic && !inTitle.length)) return 0;

  let score = onTopic ? 5 : 0;
  if (inTitle.length) score += 3;
  if (inTags.length) score += 1;
  if (nameIn(video.description).length) score += 1;
  if (known) score += 1;
  score += Math.min(2, support);

  // "Unity" and "react" are ordinary words: the name alone proves nothing, but "React tutorial" and "React 17" are clear.
  const clear = inTitle.some((n) => LESSON.some((l) => hasPhrase(video.title, `${n} ${l}`))
    || findPhrase(video.title, n).some((m) => /^\s+(?:v\d+|\d+(?:\.\d+)+|\d+(?=\s*(?:$|[-–:|,()&+]|and\b|with\b|tutorial|course|app|project)))/i.test(video.title.slice(m.index + m[0].length))));
  const allNames = [...inTitle, ...inTags];
  if (allNames.length && allNames.every((n) => ambiguous.includes(n)) && !support && !known && !onTopic && !clear) score -= 3;
  score -= 3 * count(everything, negative);
  // Descriptions are full of links to other courses, so a name that is only there says nothing about this video.
  if (mediumOf(video) === 'video' && !onTopic && !allNames.length && !count(video.title, terms)) return Math.min(score, 2);
  return score;
}

/** Whether it teaches something, as opposed to a trailer, short film or news video. */
export function tutorialScore(video: TutorialInfo, { app, changes }: AppPack): number {
  let score = Math.min(2, count(video.title, TUTORIAL) + (IN_MINUTES.test(video.title) ? 1 : 0)) * 2;
  // "React Router with hooks (useHistory, useParams)": a title that names one particular part is about using it.
  if (changes.some((c) => [...c.keywords, ...(c.newKeywords ?? [])].some((k) => hasPhrase(video.title, k)))) score += 2;
  // "Realistic Water in Blender"
  if (app.detect.names.some((n) => ['in', 'with', 'for', 'using'].some((word) => hasPhrase(video.title, `${word} ${n}`)))) score += 1;
  if (count(`${video.tags.join(' | ')}\n${video.description}`, ['tutorial', 'tutorials', 'how to', 'course', 'beginner', 'learn'])) score += 1;
  if (['Education', 'Howto & Style'].includes(video.category)) score += 1;
  score -= Math.min(2, count(video.title, NOT_TUTORIAL)) * 2;
  return score;
}

/** Only videos need proof that they teach something: a Stack Overflow answer always does, and a page is checked because the user asked. */
const teaches = (video: TutorialInfo, pack: AppPack): boolean => mediumOf(video) !== 'video' || tutorialScore(video, pack) >= 2;

/** "SQL Tutorial": the title has the shared name of a few applications, but does not say which one it is. */
export function familyOf(packs: AppPack[], video: TutorialInfo): AppPack[] {
  if (packs.some(({ app }) => isOnTopic(app, video) || app.detect.names.some((n) => hasPhrase(video.title, n)))) return [];
  return packs.filter((p) => p.app.family && hasPhrase(video.title, p.app.family.name) && teaches(video, p));
}

/** The one of these applications that the text itself clearly talks about: at least twice, and twice as often as any other. */
export function mostNamed(packs: AppPack[], segments: Segment[]): AppPack | null {
  const text = segments.map((s) => s.text).join(' ');
  const [first, second] = packs.map((pack) => ({ pack, n: pack.app.detect.names.reduce((n, name) => n + findPhrase(text, name).length, 0) })).sort((a, b) => b.n - a.n);
  return first && first.n >= 2 && first.n >= 2 * (second?.n ?? 0) ? first.pack : null;
}

/** Returns the pack the tutorial belongs to, or null when nothing should be shown. */
export function detectApp(packs: AppPack[], video: TutorialInfo): AppPack | null {
  const title = video.title.toLowerCase();
  const position = (p: AppPack) => Math.min(...p.app.detect.names.map((n) => title.indexOf(n)).map((i) => (i < 0 ? Infinity : i)));
  // "React Router" also contains "React". Only a whole course about React is still about React.
  const insists = ({ app }: AppPack, other: AppPack) => app.detect.partOf === other.app.id
    && ((video.topics ?? []).some((t) => app.detect.topics?.includes(t.toLowerCase())) || (app.detect.names.some((n) => hasPhrase(title, n)) && !hasPhrase(title, 'course')));
  // "Build a chat with JavaScript and React" is about React. Only a name in the title or a tag is strong enough for that.
  const leads = ({ app }: AppPack) => !app.living && (isOnTopic(app, video) || app.detect.names.some((n) => hasPhrase(title, n)));
  const family = familyOf(packs, video);
  const ranked = (family.length ? family : packs).map((pack) => ({ pack, score: appScore(pack, video) }))
    .filter((r) => r.score >= 3 && teaches(video, r.pack))
    .sort((a, b) => {
      if (insists(a.pack, b.pack)) return -1;
      if (insists(b.pack, a.pack)) return 1;
      if (a.pack.app.living && leads(b.pack)) return 1;
      if (b.pack.app.living && leads(a.pack)) return -1;
      if (Boolean(a.pack.app.living) !== Boolean(b.pack.app.living)) return a.pack.app.living ? -1 : 1;
      // A clear difference decides; otherwise the one named first: "VS Code setup for Python" is about VS Code.
      const places = position(a.pack) - position(b.pack) || 0;
      return Math.abs(a.score - b.score) >= 3 || !places ? b.score - a.score : places;
    });
  // Choosing between databases that fit equally well would be a guess.
  if (family.length && ranked[1]?.score === ranked[0]?.score) return null;
  return ranked[0]?.pack ?? null;
}

/** Links to other videos and courses say little about this tutorial. */
export const isLinkLine = (line: string): boolean => /https?:\/\/|www\.|playlist|my (?:new )?course/i.test(line);

/** Other applications that are used in the tutorial too: named in the title, tags or description, or at least twice in the text. */
export function detectOthers(packs: AppPack[], main: AppPack, video: TutorialInfo, segments: Segment[]): AppPack[] {
  const { stack } = main.app.detect;
  if (!stack) return [];
  const about = [video.title, ...video.tags, ...video.description.split('\n').filter((line) => !isLinkLine(line))].join('\n');
  const text = segments.map((s) => s.text).join(' ');
  const topics = (video.topics ?? []).map((t) => t.toLowerCase());
  // "Tailwind CSS" is not about CSS itself.
  const longer = packs.filter((p) => !p.app.living).flatMap((p) => p.app.detect.names);
  const alone = (where: string, name: string) => findPhrase(where, name).length - longer.filter((l) => hasPhrase(l, name)).reduce((n, l) => n + findPhrase(where, l).length, 0);
  const uses = (where: string, app: AppConfig) => app.detect.names.reduce((n, name) => n + (app.living ? Math.max(0, alone(where, name)) : findPhrase(where, name).length), 0);
  return packs.filter(({ app }) => app.id !== main.app.id && app.detect.stack === stack && !app.detect.negative.some((n) => hasPhrase(about, n))
    && (topics.some((t) => app.detect.topics?.includes(t)) || uses(about, app) >= 1 || uses(text, app) >= 2));
}
