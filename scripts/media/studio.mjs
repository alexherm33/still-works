import { launch } from '../../tests/browser/lib.mjs';

/** A Chrome with the extension, and with our own pages at the addresses where the extension works. `sharpness` is how many pixels a photograph has for every pixel of the page. */
export async function studio(viewport, sharpness, run) {
  const chrome = await launch('dist/extension', { viewport, deviceScaleFactor: sharpness, reducedMotion: 'reduce' });
  const { context } = chrome;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The options open by themselves after installing. Wait for that, or they take the place of the first page.
  for (let i = 0; i < 50 && !context.pages().some((p) => /options\.html/.test(p.url())); i++) await new Promise((r) => setTimeout(r, 100));
  for (const p of context.pages()) if (/options\.html/.test(p.url())) await p.close();
  const open = async (url, body) => {
    await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body }));
    const page = await context.newPage();
    await page.goto(url);
    // Only the tab in front can be photographed.
    await page.bringToFront();
    return page;
  };
  try { return await run({ ...chrome, open }); } finally { await chrome.close(); }
}
