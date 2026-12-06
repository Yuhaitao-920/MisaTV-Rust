import { invoke } from '@tauri-apps/api/core';

export interface SiteConfig {
  key: string;
  name: string;
  api: string;
  searchable: boolean;
  enabled: boolean;
  filterable: boolean;
  siteType?: number;
  ext?: string;
  indexs?: boolean;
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

export interface LiveChannel {
  name: string;
  url: string;
  group?: string | null;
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

export interface AppSettings {
  progressMemory: boolean;
  autoPlay: boolean;
  immersiveMode: boolean;
  danmakuEnabled: boolean;
  danmakuSize: number;
  danmakuOpacity: number;
  player: string;
  aspectRatio: string;
  defaultRate: number;
  homeColumns: number;
}

export interface AppState {
  eulaAccepted: boolean;
  theme: 'light' | 'dark' | 'system';
  seed: string;
  sites: string[];
  siteConfigs?: SiteConfig[];
  liveChannels?: LiveChannel[];
  history: Array<{ id: string; title: string; cover?: string; progress: number }>;
  favorites: Array<{ id: string; title: string; cover?: string }>;
  searchHistory?: string[];
  settings?: AppSettings;
  netdisks?: NetdiskAccount[];
  spiderUrl?: string;
}

export interface NetdiskAccount {
  provider: string;
  session?: string;
  cookie?: string;
  token?: string;
  nickname?: string;
  avatar?: string;
}

export const defaultSettings: AppSettings = {
  progressMemory: true,
  autoPlay: true,
  immersiveMode: false,
  danmakuEnabled: true,
  danmakuSize: 1,
  danmakuOpacity: 1,
  player: 'libmpv',
  aspectRatio: '默认',
  defaultRate: 1,
  homeColumns: 3,
};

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

/** 冷启动读首页缓存，命中则立即返回，供界面秒开。 */
export async function fetchHomeCached(): Promise<VodList | null> {
  return invoke<VodList | null>('fetch_home_cached');
}

/** 首页缓存年龄（秒）；缓存很新时跳过后台刷新，避免重复抓全部站点。 */
export async function homeCacheAge(): Promise<number | null> {
  return invoke<number | null>('home_cache_age');
}

/** 通过蜘蛛 detailContent 获取详情与选集；普通站点回退传入的 Vod。 */
export async function fetchDetail(siteKey: string, id: string, fallback: Vod): Promise<Vod> {
  return invoke<Vod>('fetch_detail', { siteKey, id, fallback });
}

/** 通过蜘蛛 playerContent 解析真实播放地址。 */
export async function resolvePlay(siteKey: string, flag: string, id: string): Promise<{ url: string; flag?: string; header?: string }> {
  return invoke<{ url: string; flag?: string; header?: string }>('resolve_play', { siteKey, flag, id });
}

export async function searchVods(keyword: string): Promise<Vod[]> {
  return invoke<Vod[]>('search_vods', { keyword });
}

export async function importLive(text: string): Promise<number> {
  return invoke<number>('import_live', { text });
}

export async function toggleFavorite(vod: Vod): Promise<boolean> {
  return invoke<boolean>('toggle_favorite', { vod });
}

export async function recordHistory(vod: Vod, progress = 0): Promise<void> {
  await invoke('record_history', { vod, progress });
}

export async function clearHistory(): Promise<void> {
  await invoke('clear_history');
}

export async function recordSearch(keyword: string): Promise<void> {
  await invoke('record_search', { keyword }).catch(() => {});
}

export async function clearSearchHistory(): Promise<void> {
  await invoke('clear_search_history').catch(() => {});
}

export async function exportBackup(): Promise<string> {
  return invoke<string>('export_backup');
}

export async function importBackup(json: string): Promise<number> {
  return invoke<number>('import_backup', { json });
}

/** 导出最近 7 天的运行日志到可访问目录，返回目标路径。 */
export async function exportLogs(): Promise<string> {
  return invoke<string>('export_logs');
}

export interface PlaybackState {
  timePos: number;
  duration: number;
  paused: boolean;
  eofReached: boolean;
  path: string;
}

export interface TrackInfo {
  id: number;
  kind: string;
  title: string;
  lang: string;
  selected: boolean;
  external: boolean;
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
  getState(): Promise<PlaybackState>;
  getProperty(key: string): Promise<string>;
  setProperty(key: string, value: string): Promise<void>;
  tracks(): Promise<TrackInfo[]>;
  selectTrack(key: string, id: number): Promise<void>;
  addSubtitle(url: string, title?: string, lang?: string): Promise<void>;
  screenshot(): Promise<string>;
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
  getState: () => invoke<PlaybackState>('plugin:mpv|get_state'),
  getProperty: (key) => invoke<{ value: string }>('plugin:mpv|get_property', { key }).then((r) => r.value),
  setProperty: (key, value) => invoke('plugin:mpv|set_property', { key, value }),
  tracks: () => invoke<{ tracks: TrackInfo[] }>('plugin:mpv|tracks').then((r) => r.tracks ?? []),
  selectTrack: (key, id) => invoke('plugin:mpv|select_track', { key, value: String(id) }),
  addSubtitle: (url, title = '', lang = '') => invoke('plugin:mpv|add_subtitle', { url, title, lang }),
  screenshot: () => invoke<{ path: string }>('plugin:mpv|screenshot').then((r) => r.path),
};

// ---------- 阶段5：网盘 / WebDAV / BT ----------
export interface NetdiskConfig { provider: string; qrEndpoint?: string; pollEndpoint?: string; userAgent?: string; }
export interface QrSession { provider: string; qrUrl: string; qrDataUrl: string; state: string; expiresIn: number; loginKind?: string; tip?: string; }
export interface NetdiskProvider { id: string; name: string; loginUrl: string; loginKind: string; direct: boolean; note: string; }
export interface ShareFile { name: string; fid: string; size: number; isDir: boolean; downloadUrl: string; }
export interface WebDavConfig { url: string; username?: string; password?: string; }
export interface WebDavEntry { name: string; href: string; isDir: boolean; size: number; modified: string; }
export interface BtInfo { isMagnet: boolean; infoHash?: string; displayName?: string; trackers: string[]; }
export interface BtStream { url: string; proxy?: string; supportsRange: boolean; }

export async function netdiskQr(config: NetdiskConfig): Promise<QrSession> {
  return invoke<QrSession>('netdisk_qr', { config });
}
export async function netdiskPoll(config: NetdiskConfig, state: string): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>('netdisk_poll', { config, state });
}
export async function netdiskProviders(): Promise<NetdiskProvider[]> {
  return invoke<NetdiskProvider[]>('netdisk_providers');
}
export async function saveNetdisk(account: NetdiskAccount): Promise<void> {
  return invoke<void>('save_netdisk', { account });
}
export async function netdiskResolve(provider: string, shareUrl: string, cookie: string): Promise<ShareFile[]> {
  return invoke<ShareFile[]>('netdisk_resolve', { provider, shareUrl, cookie });
}
export async function webdavList(config: WebDavConfig, path?: string): Promise<WebDavEntry[]> {
  return invoke<WebDavEntry[]>('webdav_list', { config, path: path ?? null });
}
export async function parseMagnet(uri: string): Promise<BtInfo> {
  return invoke<BtInfo>('parse_magnet', { uri });
}
export async function probeRange(url: string): Promise<BtStream> {
  return invoke<BtStream>('probe_range', { url });
}

// ---------- 阶段6：蜘蛛运行时 / Syncplay / EPG ----------
export interface RuntimeInfo { kind: string; name: string; available: boolean; path: string; note: string; }
export interface ShellInfo { present: boolean; path: string; size: number; mainClass: string; }
export interface SpiderConfig { kind: string; script: string; engine?: string; action: string; params: unknown; }
export interface Programme { channel: string; title: string; start: string; stop: string; desc: string; category: string; }
export interface SyncRoom { id: string; name: string; media: string; members: string[]; playing: boolean; position: number; updatedAt: number; }

export async function spiderRuntimes(): Promise<RuntimeInfo[]> { return invoke<RuntimeInfo[]>('spider_runtimes'); }
export async function spiderShellInfo(): Promise<ShellInfo> { return invoke<ShellInfo>('spider_shell_info'); }
export async function spiderExecute(config: SpiderConfig): Promise<unknown> { return invoke<unknown>('spider_execute', { config }); }
export async function epgFetch(url: string, channel?: string): Promise<Programme[]> { return invoke<Programme[]>('epg_fetch', { url, channel: channel ?? null }); }
export async function epgParse(xml: string, channel?: string): Promise<Programme[]> { return invoke<Programme[]>('epg_parse', { xml, channel: channel ?? null }); }
export async function syncCreate(name: string, media: string, user: string): Promise<SyncRoom> { return invoke<SyncRoom>('sync_create', { name, media, user }); }
export async function syncJoin(id: string, user: string): Promise<SyncRoom> { return invoke<SyncRoom>('sync_join', { id, user }); }
export async function syncCommand(room: string, action: string, position = 0, user = ''): Promise<SyncRoom> {
  return invoke<SyncRoom>('sync_command', { cmd: { room, action, position, user } });
}
export async function syncList(): Promise<SyncRoom[]> { return invoke<SyncRoom[]>('sync_list'); }
export async function syncPosition(id: string): Promise<number | null> { return invoke<number | null>('sync_position', { id }); }
