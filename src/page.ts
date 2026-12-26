/** Put into a page by a click on the extension's icon. Checks the tutorial on it, whatever the website is. */
import { aboutText, detectApp, familyOf, mostNamed } from './core/detect.ts';
import { newerTutorial } from './core/newer.ts';
import { PACKS } from './data.ts';
import { loadSettings } from './settings.ts';
import { readArticle } from './sites/article.ts';
import { enabledPacks, judge, newView } from './sites/check.ts';
import type { Piece } from './sites/piece.ts';
import { closeFloating, openFloating } from './ui/floating.ts';
import { askReload } from './ui/stale.ts';

/** YouTube, Stack Overflow and Reddit have their own part of the extension. That it did not answer means that this page is older than the extension. */
const hasOwnPart = () => chrome.runtime.getManifest().content_scripts?.some((s) => s.matches?.some((m) => location.href.startsWith(m.replace('*', ''))));

const lengthOf = (piece: Piece): number => piece.segments.reduce((n, s) => n + s.text.length, 0);

async function main(): Promise<void> {
  // A second click closes it again.
  if (closeFloating()) return;

  if (hasOwnPart()) {
    const view = newView();
    openFloating(view, [], '', () => {});
    if (document.readyState === 'complete') askReload(view);
    else view.message('This page is still loading. Click the icon again in a moment.');
    view.focus();
    return;
  }

  const settings = await loadSettings();
  const packs = enabledPacks(settings);
  let piece = readArticle();
  // Some websites put the text on the page a moment later.
  for (let i = 0; i < 4 && lengthOf(piece) < 100; i++) { await new Promise((done) => setTimeout(done, 500)); piece = readArticle(); }
  const view = newView(piece);
  const family = familyOf(packs, piece.info);
  const found = detectApp(packs, piece.info) ?? (family.length ? mostNamed(family, piece.segments) : aboutText(packs, piece.segments, piece.info.title));
  const show = (id: string) => {
    const pack = packs.find((p) => p.app.id === id);
    if (!pack) return;
    const { analysis, others } = judge(piece, pack, settings);
    view.render(pack, analysis, others, newerTutorial(pack, analysis, others, piece.info, PACKS));
    view.toggle(true);
  };
  openFloating(view, packs.map((p) => p.app), found?.app.id ?? '', show);

  if (lengthOf(piece) < 100) view.message('There is no readable text on this page. On a course site, open the transcript first and click the icon again.');
  else if (found) show(found.app.id);
  else if (family.length) view.message(`This is about ${family[0]!.app.family!.name}, which is different in every database. Choose the one you use: ${family.map((p) => p.app.name).join(', ')}.`);
  else view.message('It is not clear which application this page is about. Choose one to check it.');
  view.focus();
}

void main();
