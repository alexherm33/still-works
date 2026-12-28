import type { AppConfig } from './core/types.ts';
import { PACKS } from './data.ts';

export interface AiSettings { enabled: boolean; url: string; model: string }
export type Site = 'youtube' | 'search' | 'stackoverflow' | 'reddit';
export interface Settings {
  /** Chosen version per application. Missing means: follow the latest stable version in the data file. */
  versions: Record<string, string>;
  /** Applications that are switched off. */
  disabled: string[];
  /** Websites where the extension runs by itself. */
  sites: Record<Site, boolean>;
  ai: AiSettings;
}

export const DEFAULTS: Settings = {
  versions: {},
  disabled: PACKS.filter((p) => p.app.offByDefault).map((p) => p.app.id),
  sites: { youtube: true, search: true, stackoverflow: true, reddit: true },
  ai: { enabled: false, url: 'http://localhost:11434/v1', model: 'llama3.2' },
};

export async function loadSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings') as { settings?: Partial<Settings> };
  // Always new objects, so that changing the result never changes the defaults.
  return { versions: { ...settings?.versions }, disabled: [...(settings?.disabled ?? DEFAULTS.disabled)], sites: { ...DEFAULTS.sites, ...settings?.sites }, ai: { ...DEFAULTS.ai, ...settings?.ai } };
}

export const saveSettings = (settings: Settings): Promise<void> => chrome.storage.local.set({ settings });

export function userVersion(settings: Settings, app: AppConfig): string {
  const chosen = settings.versions[app.id];
  return chosen && app.releases.some(([v]) => v === chosen) ? chosen : app.latestStable;
}

/** Only this computer: the transcript must never be sent anywhere else. */
export function localEndpoint(url: string): URL | null {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) ? u : null;
  } catch { return null; }
}

/** One address of the model's server: "http://localhost:11434/v1" and "models". */
export function modelAddress(endpoint: URL, path: string): string {
  const u = new URL(endpoint);
  u.pathname = `${u.pathname.replace(/\/+$/, '')}/${path}`;
  return u.href;
}
