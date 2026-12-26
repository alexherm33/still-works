/** The films on the page: the one that is best in view plays by itself, never two at once, and every one can be stopped. */
import { h } from '../src/ui/dom.ts';
import { verdictMark } from '../src/ui/marks.ts';
import { light } from './light.ts';
import films from './media/films.json';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const saving = Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
const size = matchMedia('(max-width: 600px)').matches ? 'phone' : 'wide';

/** The label in front of the film: the same thing as in the film at that moment, but larger. Only for the answer and the result, so the page stays calm. */
const POPS: { chapter: number; answer: 'outdated' | 'none'; parts: () => (Node | string)[] }[] = [
  { chapter: 1, answer: 'outdated', parts: () => [verdictMark('outdated'), h('strong', {}, 'Mostly outdated'), 'React Router 5 → 8'] },
  { chapter: 4, answer: 'none', parts: () => [h('code', {}, 'useNavigate()'), 'ready to paste'] },
];

/** Which answer can be seen in a film, and from when. The square around it takes the colour of that answer. Look at the films again when they are made again. */
const SHOWS: Record<string, [from: number, answer: string][]> = {
  answers: [[0, 'some'], [9.8, 'works'], [12.9, 'some']],
  article: [[0, 'none'], [4, 'outdated']],
};

interface Clip {
  video: HTMLVideoElement;
  /** Whether it should play while it is in view. By itself that is only for people who did not ask for less motion or less data. */
  wanted: boolean;
  /** How much of it is in view, from 0 to 1. */
  seen: number;
}
const clips: Clip[] = [];
/** The film that someone started goes first, until it is paused or scrolled out of view. */
let asked: Clip | null = null;

const start = (video: HTMLVideoElement) => void video.play().catch(() => { /* the browser does not allow it now; the button is still there */ });
const beside = (a: Clip, b: Clip) => { const [one, two] = [a.video.getBoundingClientRect(), b.video.getBoundingClientRect()]; return Math.abs(one.top - two.top) < one.height / 4; };
function choose(): void {
  const visible = clips.filter((c) => c.wanted && c.seen >= 0.35);
  // The one that already plays stays, unless another one is clearly better in view.
  const score = (c: Clip) => c.seen + (c.video.paused ? 0 : 0.2);
  let best = asked ?? visible.reduce<Clip | null>((a, b) => (a && score(a) >= score(b) ? a : b), null);
  // Of two that stand side by side, the left one starts.
  if (best && best !== asked && best.video.paused) best = clips.find((c) => c.wanted && beside(c, best!)) ?? best;
  for (const { video } of clips) if (video !== best?.video) video.pause();
  if (best?.video.paused) start(best.video);
}

for (const video of document.querySelectorAll<HTMLVideoElement>('video.clip')) {
  video.controls = false;
  video.loop = false;
  const clip: Clip = { video, wanted: !calm.matches && !saving, seen: 0 };
  clips.push(clip);
  const button = h('button', { type: 'button' }, 'Play');
  document.querySelector(`[data-controls="${video.id}"]`)!.prepend(button);
  const label = () => { button.textContent = video.paused ? 'Play' : 'Pause'; button.setAttribute('aria-label', `${button.textContent} the film: ${video.dataset.name}`); };
  /** Someone asked for it: the buttons are below the film, so it can be out of view. */
  const show = () => {
    clip.wanted = true;
    asked = clip;
    video.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    for (const other of clips) if (other !== clip) other.video.pause();
    start(video);
  };
  const toggle = () => { if (video.paused) show(); else { clip.wanted = false; if (asked === clip) asked = null; video.pause(); } };
  button.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  video.addEventListener('play', label);
  video.addEventListener('pause', label);
  label();
  // Films that stand side by side take turns. Without a neighbour in view, or when someone asked for this one, it starts again.
  video.addEventListener('ended', () => start((asked === clip ? undefined : clips.find((c) => c !== clip && c.wanted && c.seen >= 0.35))?.video ?? video));
  // The first picture is only a background, and would show at the edges of the film.
  video.addEventListener('loadeddata', () => { video.style.backgroundImage = 'none'; }, { once: true });
  new IntersectionObserver((entries) => {
    const before = clip.seen;
    clip.seen = entries.at(-1)!.intersectionRatio;
    if (asked === clip && before >= 0.35 && clip.seen < 0.35) asked = null;
    choose();
  }, { threshold: [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95] }).observe(video);

  const square = video.closest<HTMLElement>('.shot');
  if (square) {
    const colour = () => { square.dataset.answer = SHOWS[video.id]!.findLast(([from]) => video.currentTime >= from)![1]; };
    video.addEventListener('timeupdate', () => { if (!video.paused) colour(); });
    video.addEventListener('seeked', colour);
  }

  const list = document.querySelector<HTMLOListElement>(`[data-chapters="${video.id}"]`);
  if (list) { chapters(video, list, show); light(video); }
}

/** The chapters below or beside a film are its timeline: every keyframe can be clicked. */
function chapters(video: HTMLVideoElement, list: HTMLOListElement, play: () => void): void {
  const { chapters: marks, seconds } = films[video.id as 'lesson'][size];
  const items = [...list.children] as HTMLElement[];
  for (const [i, item] of items.entries()) {
    const button = h('button', { type: 'button' }, item.textContent ?? '');
    button.addEventListener('click', () => { video.currentTime = marks[i]!.at + 0.05; play(); });
    item.replaceChildren(button);
  }
  const pop = document.querySelector<HTMLElement>('#pop')!;
  let popped = -1;
  // On wide screens the camera first flies to the laptop, and back at the end. Nothing else moves then.
  const still = size === 'wide' ? films.lesson.desk : { from: 0, to: seconds - 0.8 };
  // Just after the chapter begins, and only for a moment: then the film can be seen again.
  const moments = POPS.map(({ chapter }) => { const from = Math.max(marks[chapter]!.at + 0.3, still.from); return { from, to: Math.min(from + 3, still.to) }; });
  const draw = () => {
    const now = video.currentTime;
    const current = moments.findIndex((m) => now >= m.from && now < m.to);
    if (current !== popped) {
      popped = current;
      pop.classList.toggle('out', current >= 0);
      // The old text stays while it fades away.
      if (current >= 0) { pop.dataset.answer = POPS[current]!.answer; pop.replaceChildren(...POPS[current]!.parts()); }
    }
    for (const [i, item] of items.entries()) {
      const from = marks[i]!.at;
      const done = Math.min(1, Math.max(0, (now - from) / ((marks[i + 1]?.at ?? seconds) - from)));
      item.style.setProperty('--done', String(done));
      item.classList.toggle('reached', now >= from && now > 0);
      if (done > 0 && done < 1) item.querySelector('button')!.setAttribute('aria-current', 'step'); else item.querySelector('button')!.removeAttribute('aria-current');
    }
  };
  const follow = () => { draw(); if (!video.paused) requestAnimationFrame(follow); };
  video.addEventListener('play', follow);
  video.addEventListener('seeked', draw);
}
