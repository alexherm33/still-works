import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Starts the installed Chrome with an empty profile and the built extension. */
/** The 3D applications are off by default; the YouTube tests use them. */
export const EVERYTHING = { disabled: [] };

export async function launch(extension = 'dist/extension', options = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'still-works-test-'));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: !process.env.HEADED, locale: process.env.LOCALE ?? 'en-US', viewport: { width: 1400, height: 1000 }, ...options,
    ignoreDefaultArgs: ['--disable-extensions'], args: ['--enable-unsafe-extension-debugging', '--mute-audio'],
  });
  // Same as pressing "Reject all" on YouTube's cookie question, which would otherwise cover the page.
  await context.addCookies([{ name: 'SOCS', value: 'CAI', domain: '.youtube.com', path: '/' }]);
  context.setDefaultTimeout(8000);
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: path.resolve(extension) });
  const close = async () => { await context.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); };
  /** Changes settings the way the options page does. */
  const configure = async (settings) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/options.html`);
    await page.evaluate((s) => chrome.storage.local.set({ settings: s }), settings);
    await page.close();
  };
  /** The same as a click on the extension's icon while this page is open. */
  const clickIcon = async (page) => {
    await page.bringToFront();
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.find((t) => t.url === page.url());
    await cdp.send('Extensions.triggerAction', { id, targetId: tab.targetId });
  };
  return { context, extensionId: id, close, configure, clickIcon };
}

export const badge = (page) => page.locator('ytd-watch-metadata button.badge');
export const settled = (page, timeout = 30000) => page.locator('ytd-watch-metadata button.badge:not(.busy)').waitFor({ timeout });
