import { PACKS } from '../data.ts';
import { readProject, textOf } from '../core/project.ts';
import { isStale } from '../core/verdict.ts';
import { versionLabel } from '../core/versions.ts';
import { loadSettings, localEndpoint, modelAddress, saveSettings, type Settings, type Site } from '../settings.ts';
import { h } from '../ui/dom.ts';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const enabled = get<HTMLInputElement>('ai-enabled');
const url = get<HTMLInputElement>('ai-url');
const model = get<HTMLInputElement>('ai-model');
const fields = get<HTMLFieldSetElement>('ai-fields');
const status = get('status');

const ORIGINS = ['http://localhost/*', 'http://127.0.0.1/*'];

function say(text: string, bad = false): void {
  status.textContent = text;
  status.classList.toggle('bad', bad);
}

async function init(): Promise<void> {
  let settings: Settings = await loadSettings();
  const save = async (text = 'Saved.') => { await saveSettings(settings); say(text); };
  /** Puts the settings into the controls. */
  const shows: (() => void)[] = [];
  // The options can be open in two tabs. Without this, the second one would undo what was chosen in the first.
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || !changes.settings || JSON.stringify(changes.settings.newValue) === JSON.stringify(settings)) return;
    settings = await loadSettings();
    for (const show of shows) show();
  });

  const names: [Site, string][] = [['youtube', 'YouTube videos'], ['search', 'YouTube search results: shows the version only'], ['stackoverflow', 'Stack Overflow answers'], ['reddit', 'Reddit posts and replies']];
  for (const [site, name] of names) {
    const on = h('input', { type: 'checkbox', id: `site-${site}` });
    shows.push(() => { on.checked = settings.sites[site]; });
    on.addEventListener('change', () => { settings.sites[site] = on.checked; void save(); });
    get('sites').append(h('label', { class: 'check' }, on, name));
  }

  for (const { app } of PACKS) {
    const on = h('input', { type: 'checkbox', id: `on-${app.id}` });
    shows.push(() => { on.checked = !settings.disabled.includes(app.id); });
    if (app.continuous || app.living) {
      on.addEventListener('change', () => {
        settings.disabled = on.checked ? settings.disabled.filter((id) => id !== app.id) : [...settings.disabled, app.id];
        void save();
      });
      get('apps').append(h('tr', {}, h('td', {}, h('label', { class: 'check' }, on, app.name)), h('td', { class: 'soft' }, app.living ? 'No versions' : 'Updates itself')));
      continue;
    }
    const select = h('select', { 'aria-label': `Your ${app.name} version`, id: `version-${app.id}` },
      h('option', { value: '' }, app.rollingLabel ?? `Latest stable (${app.latestStable})`),
      ...app.releases.filter(([v]) => v !== app.rolling).map(([v]) => h('option', { value: v }, versionLabel(app, v))).reverse());
    shows.push(() => {
      select.value = settings.versions[app.id] ?? '';
      // A version that is no longer on the list counts as the latest one, so show that and not an empty box.
      if (select.selectedIndex < 0) select.value = '';
      select.disabled = !on.checked;
    });
    on.addEventListener('change', () => {
      select.disabled = !on.checked;
      settings.disabled = on.checked ? settings.disabled.filter((id) => id !== app.id) : [...settings.disabled, app.id];
      void save();
    });
    select.addEventListener('change', () => {
      if (select.value) settings.versions[app.id] = select.value; else delete settings.versions[app.id];
      void save();
    });
    get('apps').append(h('tr', {}, h('td', {}, h('label', { class: 'check' }, on, app.name)), h('td', {}, select)));
  }

  const day = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const oldest = PACKS.map((p) => p.app.checked).sort()[0]!;
  get('checked').textContent = `The lists of changes were last checked on ${day(oldest)}. They do not update by themselves: a newer version of the extension has newer lists.`;
  get('checked').classList.toggle('bad', isStale(oldest));

  get('project').addEventListener('change', async (event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const found = readProject(textOf(await file.arrayBuffer()), PACKS);
    // Choosing the same file again must work after it was edited.
    input.value = '';
    if (!found?.length) {
      get('project-result').replaceChildren(h('li', { class: 'bad' }, found ? 'This project does not use React, React Router, Next.js, Vue, Tailwind CSS, Bootstrap, TypeScript, Django or pandas. Nothing was changed.' : 'This is not a package.json with dependencies or a requirements.txt. Nothing was changed.'));
      return;
    }
    get('project-result').replaceChildren(...found.map(({ pack: { app }, written, version, problem }) => {
      if (problem) return h('li', { class: 'bad' }, problem === 'unknown' ? `${app.name}: ${written} is not on the list, so this was not changed.` : `${app.name}: the version “${written}” could not be read, so this was not changed.`);
      const select = get<HTMLSelectElement>(`version-${app.id}`);
      const on = get<HTMLInputElement>(`on-${app.id}`);
      if (version) settings.versions[app.id] = version; else delete settings.versions[app.id];
      settings.disabled = settings.disabled.filter((id) => id !== app.id);
      select.value = version;
      select.disabled = false;
      on.checked = true;
      return h('li', {}, `${app.name}: ${version || `latest stable (${app.latestStable})`}, from “${written}”.`);
    }));
    await save();
  });

  shows.push(() => {
    enabled.checked = settings.ai.enabled;
    if (document.activeElement !== url) url.value = settings.ai.url;
    if (document.activeElement !== model) model.value = settings.ai.model;
    fields.disabled = !enabled.checked;
  });
  for (const show of shows) show();

  enabled.addEventListener('change', async () => {
    // Chrome only shows this question from a click, so it has to come first.
    if (enabled.checked && !(await chrome.permissions.request({ origins: ORIGINS }))) {
      enabled.checked = false;
      say('Not switched on: Chrome needs your permission to reach your own computer.', true);
      return;
    }
    if (!enabled.checked) await chrome.permissions.remove({ origins: ORIGINS });
    settings.ai.enabled = enabled.checked;
    fields.disabled = !enabled.checked;
    await save(enabled.checked ? 'Local model switched on.' : 'Local model switched off.');
  });
  const saveAi = async () => {
    if (!localEndpoint(url.value)) { say('The address must start with http://localhost or http://127.0.0.1.', true); return false; }
    if (!model.value.trim()) { say('Fill in the name of the model.', true); return false; }
    settings.ai.url = url.value.trim();
    settings.ai.model = model.value.trim();
    await save();
    return true;
  };
  url.addEventListener('change', () => void saveAi());
  model.addEventListener('change', () => void saveAi());

  get('ai-test').addEventListener('click', async () => {
    if (!(await saveAi())) return;
    say('Testing…');
    try {
      const response = await fetch(modelAddress(localEndpoint(settings.ai.url)!, 'models'), { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (response.status === 403) { say('The server refuses browser extensions. For Ollama, set OLLAMA_ORIGINS=chrome-extension://* and restart it.', true); return; }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const names = ((await response.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
      say(names.includes(settings.ai.model) ? `Connected. ${settings.ai.model} is available.` : `Connected, but “${settings.ai.model}” is not in the list: ${names.slice(0, 6).join(', ') || 'no models'}.`, !names.includes(settings.ai.model));
    } catch { say('No answer at that address. Tutorials are still checked with the normal rules.', true); }
  });
}

get('form').addEventListener('submit', (event) => event.preventDefault());
void init();
