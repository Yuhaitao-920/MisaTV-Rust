import { invoke } from '@tauri-apps/api/core';

export interface SiteConfig {
  key: string;
  name: string;
  api: string;
  searchable: boolean;
  enabled: boolean;
  filterable: boolean;
}

export interface Vod {
  id: string;
  name: string;
  cover?: string | null;
  remarks?: string | null;
  year?: string | null;
  area?: string | null;
  actor?: string | null;
  director?: string | null;
  content?: string | null;
  playFrom?: string | null;
  playUrl?: string | null;
  typeId?: string | null;
  typeName?: string | null;
  source?: string | null;
}

export interface VodCategory {
  id: string;
  name: string;
}

export interface VodList {
  list: Vod[];
  categories: VodCategory[];
  page: number;
  pageCount: number;
}

export interface AppState {
  eulaAccepted: boolean;
  theme: 'light' | 'dark' | 'system';
  seed: string;
  sites: string[];
  siteConfigs?: SiteConfig[];
  history: Array<{ id: string; title: string; cover?: string; progress: number }>;
  favorites: Array<{ id: string; title: string; cover?: string }>;
}

const fallback: AppState = {
  eulaAccepted: false,
  theme: 'dark',
  seed: '#a8d99b',
  sites: [],
  history: [],
  favorites: [],
};

/** 浏览器预览时 Tauri IPC 不存在，这里做静默降级，方便先看界面。 */
export async function getState(): Promise<AppState> {
  try {
    return await invoke<AppState>('get_state');
  } catch {
    return { ...fallback, sites: [...fallback.sites], history: [], favorites: [] };
  }
}

export async function setState(patch: Partial<AppState>): Promise<void> {
  try {
    await invoke('set_state', { patch });
  } catch {
    // 预览环境忽略
  }
}

export async function acceptEula(): Promise<void> {
  await setState({ eulaAccepted: true });
}

export async function openExternal(url: string): Promise<void> {
  try {
    await invoke('open_external', { url });
  } catch {
    window.open(url, '_blank');
  }
}

export async function importSubscription(text: string): Promise<number> {
  return invoke<number>('import_subscription', { text });
}

export async function listSites(): Promise<SiteConfig[]> {
  return invoke<SiteConfig[]>('list_sites');
}

export async function fetchHome(
  siteKey?: string | null,
  typeId?: string | null,
  page?: number | null,
): Promise<VodList> {
  return invoke<VodList>('fetch_home', {
    siteKey: siteKey ?? null,
    typeId: typeId ?? null,
    page: page ?? null,
  });
}

export async function searchVods(keyword: string): Promise<Vod[]> {
  return invoke<Vod[]>('search_vods', { keyword });
}

export interface MpvHandle {
  create(): Promise<void>;
  loadFile(url: string, headers?: Record<string, string>): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(seconds: number): Promise<void>;
  setRate(rate: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
  destroy(): Promise<void>;
}

export const mpv: MpvHandle = {
  create: () => invoke('plugin:mpv|create'),
  loadFile: (url, headers) => invoke('plugin:mpv|load_file', { url, headers: headers ?? {} }),
  play: () => invoke('plugin:mpv|play'),
  pause: () => invoke('plugin:mpv|pause'),
  seek: (seconds) => invoke('plugin:mpv|seek', { seconds }),
  setRate: (rate) => invoke('plugin:mpv|set_rate', { rate }),
  setVolume: (volume) => invoke('plugin:mpv|set_volume', { volume }),
  destroy: () => invoke('plugin:mpv|destroy'),
};
