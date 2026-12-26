import type { AppConfig, AppPack, Medium, Segment, TutorialInfo } from './types.ts';
import { findPhrase, hasPhrase } from './text.ts';

const TUTORIAL = ['tutorial', 'tutorials', 'how to', 'learn', 'beginner', 'beginners', 'guide', 'course', 'step by step', 'for dummies', 'basics', 'explained', 'introduction', 'intro to', 'crash course', 'lesson', 'tips', 'workflow', 'walkthrough', 'getting started', 'masterclass', 'quick tip', 'create a', 'create', 'make a', 'making a', 'modeling a', 'modelling a', 'easy', 'fast way', 'techniques', 'understanding', 'overview', 'enable', 'fix', 'using', 'build', 'building', 'set up', 'setup', 'project', 'projects', 'full course', 'for students', 'visualized', 'visually',
  // Dutch
  'handleiding', 'cursus', 'uitleg', 'legt uit', 'leren', 'leer', 'voor beginners', 'stap voor stap', 'introductie', 'inleiding', 'hoe maak', 'hoe werkt', 'hoe gebruik', 'hoe kun je', 'hoe kan je', 'maken', 'gebruiken', 'instellen', 'invoegen', 'les', 'lessen'];
/** "TypeScript in 100 Seconds", "Excel in 10 minuten" */
const IN_MINUTES = /\bin\s+(?:just\s+|only\s+|under\s+)?(?:\d+\+?|one|an?|één)\s*(?:seconds?|seconden|minutes?|mins?|minuten|minuut|hours?|uur)\b/i;
const NOT_TUTORIAL = ['short film', 'trailer', 'teaser', 'showreel', 'demo reel', 'demoreel', 'news', 'podcast', 'interview', 'reaction', 'gameplay', "what's new", 'whats new', 'new features', 'release', 'open movie', 'timelapse', 'time lapse', 'speed art', 'devlog', 'review', 'music video', 'livestream', 'unboxing'];

const LESSON = ['tutorial', 'course', 'crash course', 'full course', 'basics', 'for beginners', 'project', 'explained', 'cursus', 'handleiding', 'voor beginners', 'uitleg'];

/** The title, and for a page its address too: "Installation" on tailwindcss.com is about Tailwind CSS. */
const titleOf = (video: TutorialInfo): string => (video.address ? `${video.title} | ${video.address}` : video.title);

const mediumOf = (video: TutorialInfo): Medium => video.medium ?? 'video';
export const isPartOf = (app: AppConfig, other: AppConfig): boolean => [app.detect.partOf ?? []].flat().includes(other.id);
const stacksOf = (app: AppConfig): string[] => [app.detect.stack ?? []].flat();
const count = (text: string, phrases: string[]) => phrases.filter((p) => hasPhrase(text, p)).length;

/**
 * Whether the title has a name from code that only this application has: "useHistory and Redirect hooks in React" is about React Router.
 * The name of another application says more, unless this one is used inside it: "Next.js useRouter vs useNavigate" is about Next.js.
 */
const hasCode = (app: AppConfig, title: string, packs: AppPack[]): boolean => Boolean(app.detect.code?.some((c) => hasPhrase(title, c)))
  && !packs.some(({ app: other }) => other.id !== app.id && !other.living && !isPartOf(app, other) && other.detect.names.some((n) => hasPhrase(title, n)));

const isOnTopic = (app: AppConfig, video: TutorialInfo): boolean => (video.topics ?? []).some((t) => app.detect.topics?.includes(t.toLowerCase()));
const isWithFramework = (app: AppConfig, video: TutorialInfo): boolean => Boolean(app.detect.notWith?.some((n) => hasPhrase(`${titleOf(video)} | ${(video.topics ?? []).join(' | ')}`, n)));

/** How strongly the video is about the application. 3 or more counts as "about it". */
export function appScore({ app }: AppPack, video: TutorialInfo, packs: AppPack[] = []): number {
  const { names, terms, channels, negative, ambiguous = [] } = app.detect;
  const tags = video.tags.join(' | ');
  const title = titleOf(video);
  const everything = `${title}\n${tags}\n${video.description}`;
  const nameIn = (text: string) => names.filter((n) => hasPhrase(text, n));
  const inTitle = nameIn(title);
  const named = inTitle.length > 0 || hasCode(app, title, packs);
  const inTags = nameIn(tags);
  const support = count(everything, terms);
  const known = channels.includes(video.channel.trim().toLowerCase());

  const onTopic = isOnTopic(app, video);
  // A jQuery or Angular tutorial depends on the version of those, and nearly every web tutorial mentions CSS somewhere.
  if (isWithFramework(app, video) || (app.living && !onTopic && !named)) return 0;

  let score = onTopic ? 5 : 0;
  if (named) score += 3;
  if (inTags.length) score += 1;
  if (nameIn(video.description).length) score += 1;
  if (known) score += 1;
  score += Math.min(2, support);

  // "Unity" and "react" are ordinary words: the name alone proves nothing, but "React tutorial" and "React 17" are clear.
  const clear = inTitle.some((n) => LESSON.some((l) => hasPhrase(title, `${n} ${l}`))
    || findPhrase(title, n).some((m) => /^\s+(?:v\d+|\d+(?:\.\d+)+|\d+(?=\s*(?:$|[-–:|,()&+]|and\b|with\b|tutorial|course|(?:crash|full) course|for beginners|app|project)))/i.test(title.slice(m.index + m[0].length))));
  const allNames = [...inTitle, ...inTags];
  if (allNames.length && allNames.every((n) => ambiguous.includes(n)) && !support && !known && !onTopic && !clear) score -= 3;
  score -= 3 * count(everything, negative);
  // Descriptions are full of links to other courses, so a name that is only there says nothing about this video.
  // Nor does a tag with a package: nearly every video about Python is tagged with pandas and Django.
  if (mediumOf(video) === 'video' && !onTopic && !named && (app.detect.subject || (!allNames.length && !count(video.title, terms)))) return Math.min(score, 2);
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
  if (packs.some(({ app }) => isOnTopic(app, video) || app.detect.names.some((n) => hasPhrase(titleOf(video), n)))) return [];
  return packs.filter((p) => p.app.family && hasPhrase(titleOf(video), p.app.family.name) && teaches(video, p));
}

/** The one of these applications that the text itself clearly talks about: at least twice, and twice as often as all others together. */
export function mostNamed(packs: AppPack[], segments: Segment[]): AppPack | null {
  const text = segments.map((s) => s.text).join(' ');
  const times = (names: string[]) => names.reduce((n, name) => n + findPhrase(text, name).length, 0);
  const [first, ...rest] = packs.map((pack) => ({ pack, n: times(pack.app.detect.names) })).sort((a, b) => b.n - a.n);
  const others = rest.reduce((n, r) => n + r.n, times(packs[0]?.app.family?.others ?? []));
  return first && first.n >= 2 && first.n >= 2 * others ? first.pack : null;
}

/** Things people write tutorials about that have no list here. A page about one of these is not about CSS because it mentions CSS. */
const WITHOUT_LIST = ['php', 'ruby', 'rails', 'java', 'kotlin', 'swift', 'golang', 'go', 'rust', 'c++', 'c#', '.net', 'docker', 'kubernetes', 'git', 'linux', 'jquery', 'angular', 'svelte', 'sass', 'wordpress', 'laravel', 'flask', 'mongodb', 'oracle', 'sqlite', 'mariadb'];

/**
 * For a page that the user asked to check, when its title and address name nothing: the application that the text itself is about.
 * It must be named often for the length of the text, clearly more than any other, and between words that belong to it.
 */
export function aboutText(packs: AppPack[], segments: Segment[], title = ''): AppPack | null {
  const text = segments.map((s) => s.text).join(' ');
  const enough = Math.max(5, (text.split(/\s+/).length / 1000) * 2);
  const times = (phrases: string[]) => phrases.reduce((sum, p) => sum + findPhrase(text, p).length, 0);
  // "How jQuery works" is not about HTML, but "Virtualenv (Windows & Linux)" can still be about Python.
  const rivals = WITHOUT_LIST.filter((t) => hasPhrase(title, t));
  // "BACKUP LOG WITH NO_LOG": a title with a name from one of the lists says it all, if the text agrees.
  const byCode = title ? packs.filter((p) => p.changes.some((c) => !c.common && c.keywords.some((k) => /[^a-z ]/i.test(k) && hasPhrase(title, k))) && times(p.app.detect.names)) : [];
  if (byCode.length === 1) return byCode[0]!;
  const counted = packs.map((pack) => {
    const { names, ambiguous = [], lowercase, terms, negative } = pack.app.detect;
    // "React Router" is not a mention of React itself.
    const longer = packs.filter((p) => isPartOf(p.app, pack.app)).flatMap((p) => p.app.detect.names).filter((l) => names.some((name) => l !== name && hasPhrase(l, name)));
    const taken = longer.flatMap((l) => findPhrase(text, l).map((m) => [m.index, m.index + m[0].length] as const));
    // "React" is a name, "react" can be an ordinary word.
    const n = names.reduce((sum, name) => sum + findPhrase(text, name).filter((m) => (lowercase || !ambiguous.includes(name) || /^[A-Z]/.test(m[0])) && !taken.some(([a, b]) => m.index >= a && m.index < b)).length, 0);
    const known = count(text, terms);
    // Snakes and Monty Python are full of the word too.
    const other = count(text, negative) >= 3 || times(negative) * 5 > n;
    return { pack, n: n >= enough && (known >= 2 || (known === 1 && n >= 2 * enough)) && !other ? n : 0 };
  }).filter((c) => c.n).sort((a, b) => b.n - a.n);
  // Every web page is full of CSS and JavaScript, so those only count when nothing more specific does.
  const specific = counted.filter((c) => !c.pack.app.living);
  let [first, second] = specific.length ? specific : counted;
  // A text about React Router names React all the time too.
  const part = first && specific.find((c) => isPartOf(c.pack.app, first!.pack.app) && c.n * 2 >= first!.n);
  if (part) [first, second] = [part, first];
  if (first && rivals.length && (first.pack.app.living || first.n < 2 * times(rivals))) return null;
  const related = second && (isPartOf(second.pack.app, first!.pack.app) || isPartOf(first!.pack.app, second.pack.app));
  return first && (!second || related || first.n >= 1.5 * second.n) ? first.pack : null;
}

/** Returns the pack the tutorial belongs to, or null when nothing should be shown. */
export function detectApp(packs: AppPack[], video: TutorialInfo): AppPack | null {
  const title = titleOf(video).toLowerCase();
  const position = (p: AppPack) => Math.min(...p.app.detect.names.map((n) => title.indexOf(n)).map((i) => (i < 0 ? Infinity : i)));
  // "React Router" also contains "React". Only a whole course about React is still about React.
  const isCourse = (app: AppConfig, other: AppConfig) => (app.detect.subject
    ? other.detect.names.some((n) => ['course', 'full course', 'crash course', 'complete course', 'programming course', 'bootcamp'].some((c) => hasPhrase(title, `${n} ${c}`)))
    : hasPhrase(title, 'course'));
  const insists = ({ app }: AppPack, other: AppPack) => isPartOf(app, other.app)
    && ((video.topics ?? []).some((t) => app.detect.topics?.includes(t.toLowerCase())) || ((app.detect.names.some((n) => hasPhrase(title, n)) || hasCode(app, title, packs)) && !isCourse(app, other.app)));
  // "Build a chat with JavaScript and React" is about React. Only a name in the title or a tag is strong enough for that.
  const leads = ({ app }: AppPack) => !app.living && (isOnTopic(app, video) || app.detect.names.some((n) => hasPhrase(title, n)));
  const family = familyOf(packs, video);
  const ranked = (family.length ? family : packs).map((pack) => ({ pack, score: appScore(pack, video, packs) }))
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
  const stacks = stacksOf(main.app);
  if (!stacks.length) return [];
  const about = [video.title, ...video.tags, ...video.description.split('\n').filter((line) => !isLinkLine(line))].join('\n');
  const text = segments.map((s) => s.text).join(' ');
  const topics = (video.topics ?? []).map((t) => t.toLowerCase());
  // "Tailwind CSS" is not about CSS itself.
  const longer = packs.filter((p) => !p.app.living).flatMap((p) => p.app.detect.names);
  const alone = (where: string, name: string) => findPhrase(where, name).length - longer.filter((l) => hasPhrase(l, name)).reduce((n, l) => n + findPhrase(where, l).length, 0);
  const uses = (where: string, app: AppConfig) => app.detect.names.reduce((n, name) => n + (app.living ? Math.max(0, alone(where, name)) : findPhrase(where, name).length), 0);
  const rivals = ({ app: a }: AppPack, { app: b }: AppPack) => a.detect.rivals?.includes(b.id) || b.detect.rivals?.includes(a.id);
  return packs.filter((p) => !rivals(p, main)).filter(({ app }) => app.id !== main.app.id && stacksOf(app).some((s) => stacks.includes(s)) && !app.detect.negative.some((n) => hasPhrase(about, n))
    && (topics.some((t) => app.detect.topics?.includes(t)) || uses(about, app) >= 1 || uses(text, app) >= 2));
}
