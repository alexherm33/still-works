/** Handles the icon and the options page and, only when the user switched it on, talks to a model on this computer. Runs nothing on its own. */
import { LINES_PER_REQUEST, MAX_REQUESTS, parseReply, prompt, type Extracted } from './ai/extract.ts';
import type { Segment } from './core/types.ts';
import { loadSettings, localEndpoint, modelAddress } from './settings.ts';

export type Message = { type: 'open-options' } | { type: 'icon-clicked' } | { type: 'ai-extract'; appName: string; segments: Segment[] };

/** On YouTube, Stack Overflow and Reddit the extension is already there. Anywhere else the click itself gives access to that one tab. */
chrome.action.onClicked.addListener(async ({ id }) => {
  if (id === undefined) return;
  const shown = await chrome.tabs.sendMessage(id, { type: 'icon-clicked' } satisfies Message).catch(() => null) as boolean | null;
  if (shown) return;
  try {
    // `false` means: one of our own sites, but nothing on it to check.
    if (shown === false) throw new Error('nothing to check');
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ['page.js'] });
  } catch { await chrome.runtime.openOptionsPage(); }
});

chrome.runtime.onInstalled.addListener(({ reason }) => { if (reason === 'install') void chrome.runtime.openOptionsPage(); });

/** The question that each tab is waiting for. The next video in a tab replaces it, so that the model is not kept busy with the previous one. */
const asking = new Map<number | undefined, AbortController>();

chrome.runtime.onMessage.addListener((message: Message, sender, reply) => {
  if (message.type === 'open-options') { void chrome.runtime.openOptionsPage(); return false; }
  if (message.type === 'ai-extract') {
    // Any problem means "no extra information": the normal rules already gave a verdict.
    asking.get(sender.tab?.id)?.abort();
    const stop = new AbortController();
    asking.set(sender.tab?.id, stop);
    extract(message.appName, message.segments, stop.signal).then(reply, () => reply(null)).finally(() => { if (asking.get(sender.tab?.id) === stop) asking.delete(sender.tab?.id); });
    return true;
  }
  return false;
});

async function extract(appName: string, segments: Segment[], stop: AbortSignal): Promise<Extracted | null> {
  const { ai } = await loadSettings();
  const endpoint = ai.enabled ? localEndpoint(ai.url) : null;
  if (!endpoint) return null;
  const total: Extracted = { steps: [], versions: [] };
  // Chrome stops an idle service worker after 30 seconds; a small local model can take longer.
  const awake = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  try {
    for (let i = 0; i < MAX_REQUESTS && i * LINES_PER_REQUEST < segments.length; i++) {
      const offset = i * LINES_PER_REQUEST;
      const part = parseReply(await ask(endpoint, ai.model, prompt(appName, segments.slice(offset, offset + LINES_PER_REQUEST), offset), stop));
      total.steps.push(...part.steps);
      total.versions.push(...part.versions);
    }
  } finally { clearInterval(awake); }
  return total;
}

/** Streams the answer, so Chrome sees activity while the model is still working. */
async function ask(endpoint: URL, model: string, messages: unknown, stop: AbortSignal): Promise<string> {
  const response = await fetch(modelAddress(endpoint, 'chat/completions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true, temperature: 0 }),
    credentials: 'omit',
    // The transcript only goes to this computer, also when the server there points to another address.
    redirect: 'error',
    signal: AbortSignal.any([stop, AbortSignal.timeout(120_000)]),
  });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let answer = '';
  const take = (line: string) => {
    const data = line.replace(/^data:\s*/, '').trim();
    if (line.startsWith('data:') && data && data !== '[DONE]') answer += JSON.parse(data).choices?.[0]?.delta?.content ?? '';
  };
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    buffer += chunk.value;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    lines.forEach(take);
  }
  // Not every server ends its last line.
  take(buffer);
  return answer;
}
