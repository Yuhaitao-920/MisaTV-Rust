import './styles.css';
import {
  acceptEula,
  clearSearchHistory,
  exportBackup,
  exportLogs,
  fetchDetail,
  fetchHome,
  fetchHomeCached,
  importBackup,
  importLive,
  importSubscription,
  recordHistory,
  recordSearch,
  resolvePlay,
  toggleFavorite,
  type AppSettings,
  type Vod,
  type VodList,
} from './api';
import { bindNav, renderNav, type TabKey } from './components/nav';
import { store } from './store';
import { bindHome, renderHome } from './pages/home';
import { bindSearch, renderSearch } from './pages/search';
import { bindLive, renderLive } from './pages/live';
import { bindLibrary, renderLibrary, type LibraryTab } from './pages/library';
import { bindFeatures, renderFeatures } from './pages/features';
import { bindSettings, renderSettings } from './pages/settings';
import { bindDetail, parseEpisodes, renderDetail } from './pages/detail';
import { bindPlayer, renderPlayer } from './pages/player';

const eulaTerms = [
  '本软件是本地播放器与信息聚合客户端，仅用于个人学习、研究与技术交流，不提供、不存储、不分发任何音视频内容。',
  '软件不内置任何影视源、解析接口或直播源。所有订阅源、直播源均由你自行提供，其内容与合法性由你自行负责。',
  '请遵守你所在地区的法律法规及内容服务条款，不得将本软件用于商业用途或任何违法用途。',
  '使用本软件产生的一切后果由你自行承担；开发者不对第三方内容的可用性、合法性或安全性负责。',
  '软件无账号、无遥测，数据只保存在本机。',
];

const app = document.querySelector<HTMLDivElement>('#app')!;
let currentTab: TabKey = 'home';
let overlay: 'none' | 'detail' | 'player' = 'none';
let currentTitle = '';
let currentVod: Vod | null = null;
let currentPlayUrl = '';
let currentEpisodes: Array<{ name: string; url: string }> = [];
/** 当前页面影片列表，供打开详情时取回完整 Vod（含 source）。 */
let listCache: Vod[] = [];
/** 首页渲染代次：后台异步结果只覆盖最新一次渲染，避免旧请求覆盖分类切换。 */
let homeGeneration = 0;
let libraryTab: LibraryTab = 'history';

function shell(): string {
  return `
    <div class="app">
      <main class="page-host" id="page-host"></main>
      <div id="nav-slot"></div>
    </div>`;
}

function renderEula() {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.id = 'eula';
  el.innerHTML = `
    <div class="dialog">
      <h2>用户协议与免责声明</h2>
      <p>欢迎使用 MisaTV。开始使用前，请阅读并同意以下条款：</p>
      ${eulaTerms.map((t, i) => `<p>${i + 1}. ${t}</p>`).join('')}
      <p>点击「同意并继续」即表示你已阅读并同意以上条款。</p>
      <div class="dialog__actions">
        <button class="btn-primary" id="eula-accept">同意并继续</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('#eula-accept')?.addEventListener('click', async () => {
    await acceptEula();
    el.remove();
  });
}

function renderTextImportDialog(
  title: string,
  description: string,
  placeholder: string,
  submit: (text: string) => Promise<number>,
  onDone: (count: number) => void,
) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `
    <div class="dialog">
      <h2>${title}</h2>
      <p>${description}</p>
      <div class="search-bar"><input id="sub-input" placeholder="${placeholder}" /></div>
      <div class="dialog__actions">
        <button class="btn-ghost" data-close>取消</button>
        <button class="btn-primary" data-import>导入</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-close]')?.addEventListener('click', close);
  el.querySelector('[data-import]')?.addEventListener('click', async () => {
    const input = el.querySelector<HTMLInputElement>('#sub-input');
    const text = input?.value.trim() ?? '';
    if (!text) return;
    const btn = el.querySelector<HTMLButtonElement>('[data-import]')!;
    btn.textContent = '导入中…';
    try {
      const count = await submit(text);
      close();
      await store.init();
      onDone(count);
    } catch (e) {
      btn.textContent = '导入';
      showToast(`导入失败：${String(e)}`);
    }
  });
}

/**
 * 站点管理弹窗：点击首页顶部站点名/站点数时打开。
 * 列出已导入站点，可点选只看某个站点；底部提供导入订阅入口。
 */
function renderSiteManager(onSelect: (siteKey: string) => void, onImport: () => void) {
  const el = document.createElement('div');
  el.className = 'overlay';
  const sites = store.state?.siteConfigs ?? [];
  const rows = sites
    .map(
      (s, i) =>
        `<button class="list-row" data-site="${escapeHtml(s.key)}" style="width:100%;text-align:left">
          <span class="list-row__index">${i + 1}</span>
          <span style="flex:1;min-width:0">
            <span class="list-row__title">${escapeHtml(s.name)}</span>
            <small class="list-row__sub">${escapeHtml(s.api)}</small>
          </span>
        </button>`,
    )
    .join('');
  el.innerHTML = `
    <div class="dialog site-manager">
      <h2>站点管理</h2>
      <p>共 ${sites.length} 个站点。点选某个站点可只看它的内容。</p>
      <div class="site-manager__list">${rows || '<p>尚未导入站点。</p>'}</div>
      <div class="dialog__actions">
        <button class="btn-ghost" data-close>关闭</button>
        <button class="btn-primary" data-import-sub>导入订阅</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-close]')?.addEventListener('click', close);
  el.querySelector('[data-import-sub]')?.addEventListener('click', () => {
    close();
    onImport();
  });
  el.querySelectorAll<HTMLButtonElement>('[data-site]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.site ?? '';
      close();
      onSelect(key);
    });
  });
}

function renderImportDialog(onDone: () => void) {
  renderTextImportDialog(
    '导入订阅',
    '粘贴 TVBox JSON 的 URL，或直接粘贴 JSON 内容。本项目不内置任何站源。',
    '订阅 URL 或 JSON',
    importSubscription,
    (count) => {
      onDone();
      showToast(`已导入 ${count} 个站点`);
    },
  );
}

function showToast(message: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function renderBackupDialog(json: string) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `
    <div class="dialog">
      <h2>备份导出</h2>
      <p>复制下方 JSON 并妥善保存。它包含站点、收藏、历史与设置，不含任何影视内容。</p>
      <textarea id="backup-text" readonly style="width:100%;height:220px;background:var(--card-2);color:var(--text);border:1px solid var(--divider);border-radius:14px;padding:12px;font-size:11px;font-family:monospace">${escapeHtml(json)}</textarea>
      <div class="dialog__actions">
        <button class="btn-ghost" data-close>关闭</button>
        <button class="btn-primary" data-copy>复制</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  el.querySelector('[data-copy]')?.addEventListener('click', async () => {
    const text = el.querySelector<HTMLTextAreaElement>('#backup-text')!;
    try {
      await navigator.clipboard.writeText(text.value);
      showToast('已复制到剪贴板');
    } catch {
      text.select();
      showToast('请手动复制选中的文本');
    }
  });
}

function renderAboutDialog() {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `
    <div class="dialog">
      <h2>关于 MisaTV-Rust</h2>
      <p>Rust + Tauri 2 + libmpv 实现的通用播放外壳，GPL-3.0 开源，标注上游 yagami-hue/MisaTV。</p>
      <p>本项目不提供、不存储、不分发任何音视频内容，不内置任何影视源。所有订阅由使用者自行提供，其合法性与后果由使用者自行承担。</p>
      <div class="dialog__actions"><button class="btn-primary" data-close>知道了</button></div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function render() {
  document.documentElement.dataset.theme = store.state?.theme ?? 'dark';
  app.innerHTML = shell();
  void renderTab();
  if (store.state && !store.state.eulaAccepted) renderEula();
}

/** 渲染首页并缓存影片列表，供打开详情时取回完整 Vod。 */
function paintHome(host: HTMLElement, list: VodList) {
  listCache = list.list;
  host.innerHTML = renderHome(list.list, list.categories, store.state?.sites ?? []);
  bindHome(host, homeHandlers(host));
}

/** 首页统一的事件绑定，缓存渲染与实时渲染共用。 */
function homeHandlers(host: HTMLElement) {
  return {
    openDetail: (id: string, title: string) => {
      const vod = listCache.find((v) => v.id === id) ?? { id, name: title };
      openDetail(id, title, vod);
    },
    openImport: () => renderImportDialog(() => void renderTab()),
    onSiteManager: () =>
      renderSiteManager(
        (siteKey) => {
          const gen = ++homeGeneration;
          void fetchHome(siteKey, null, 1)
            .then((next) => {
              if (currentTab !== 'home' || gen !== homeGeneration) return;
              paintHome(host, next);
            })
            .catch(() => {});
        },
        () => renderImportDialog(() => void renderTab()),
      ),
    onCategory: (typeId: string) => {
      const gen = ++homeGeneration; // 使此前的后台刷新失效
      void fetchHome(null, typeId || null, 1)
        .then((next) => {
          if (currentTab !== 'home' || gen !== homeGeneration) return;
          paintHome(host, next);
        })
        .catch(() => {});
    },
  };
}

async function renderTab() {
  const host = app.querySelector<HTMLElement>('#page-host')!;
  const navSlot = app.querySelector<HTMLElement>('#nav-slot')!;

  if (overlay === 'player') {
    host.innerHTML = renderPlayer({
      title: currentTitle,
      url: currentPlayUrl,
      vod: currentVod,
      settings: store.state?.settings,
      episodes: currentEpisodes,
      onBack: () => goBack(),
      onPlayNext: (idx) => playEpisode(idx),
    });
    navSlot.innerHTML = '';
    await bindPlayer(host, {
      title: currentTitle,
      url: currentPlayUrl,
      vod: currentVod,
      settings: store.state?.settings,
      episodes: currentEpisodes,
      onBack: () => goBack(),
      onPlayNext: (idx) => playEpisode(idx),
    });
    return;
  }

  if (overlay === 'detail') {
    host.innerHTML = renderDetail(currentTitle, currentVod);
    navSlot.innerHTML = '';
    bindDetail(
      host,
      (url) => openPlayer(currentTitle, url),
      () => goBack(),
      async () => {
        if (!currentVod) return;
        await toggleFavorite(currentVod);
        await store.init();
        showToast('收藏状态已更新');
      },
    );
    return;
  }

  switch (currentTab) {
    case 'home': {
      const siteNames = store.state?.sites ?? [];
      const generation = ++homeGeneration;
      // 冷启动秒开：先读上次缓存立即显示，再后台静默刷新，避免长时间停在加载态。
      let cached: VodList | null = null;
      try {
        cached = await fetchHomeCached();
      } catch {
        // 预览环境忽略
      }
      if (cached?.list.length) {
        paintHome(host, cached);
        // 后台刷新：不阻塞界面，成功后替换内容。
        void fetchHome()
          .then((fresh) => {
            if (currentTab !== 'home' || overlay !== 'none' || generation !== homeGeneration) return;
            if (!fresh.list.length) return;
            paintHome(host, fresh);
          })
          .catch(() => {});
        break;
      }

      // 无缓存：显示加载态，等待首次并发加载完成。
      if (siteNames.length) {
        host.innerHTML = renderHome([], [], siteNames, true);
      }
      let list: VodList = { list: [], categories: [], page: 1, pageCount: 1 };
      try {
        list = await fetchHome();
      } catch {
        // 预览环境忽略
      }
      paintHome(host, list);
      break;
    }
    case 'search':
      host.innerHTML = renderSearch(store.state?.searchHistory ?? []);
      bindSearch(host, {
        openDetail: (vod) => openDetail(vod.id, vod.name, vod),
        onSearch: async (keyword) => {
          await recordSearch(keyword);
          await store.init();
        },
        onClearHistory: async () => {
          await clearSearchHistory();
          await store.init();
          void renderTab();
        },
      });
      break;
    case 'live':
      host.innerHTML = renderLive(store.state);
      bindLive(host, {
        onImport: () =>
          renderTextImportDialog(
            '导入直播源',
            '粘贴 TXT（名称,URL）或 M3U 内容。本项目不内置任何直播源。',
            '直播订阅内容',
            importLive,
            (count) => {
              void renderTab();
              showToast(`已导入 ${count} 个频道`);
            },
          ),
        onPlay: (title, url) => openPlayer(title, url),
      });
      break;
    case 'library':
      host.innerHTML = renderLibrary(store.state, libraryTab);
      bindLibrary(host, {
        onTab: (tab) => {
          libraryTab = tab;
          void renderTab();
        },
        onOpen: (id, title) => {
          const all = [...(store.state?.history ?? []), ...(store.state?.favorites ?? [])];
          const found = all.find((h) => h.id === id);
          openDetail(id, title, found ? { id, name: title, cover: found.cover } : null);
        },
        onCleared: () => void renderTab(),
      });
      break;
    case 'features':
      host.innerHTML = renderFeatures({ settings: store.state?.settings });
      bindFeatures(host, {
        settings: store.state?.settings,
        onOpenUrl: (url, title) => openPlayer(title, url),
      });
      break;
    case 'settings':
      host.innerHTML = renderSettings(store.state?.settings, store.state?.theme ?? 'dark');
      bindSettings(host, {
        onImport: () => renderImportDialog(() => void renderTab()),
        onTheme: async () => {
          const current = store.state?.theme ?? 'dark';
          await store.patch({ theme: current === 'dark' ? 'light' : 'dark' });
          void renderTab();
        },
        onBackupExport: async () => {
          try {
            const json = await exportBackup();
            renderBackupDialog(json);
          } catch (e) {
            showToast(`导出失败：${String(e)}`);
          }
        },
        onLogExport: async () => {
          try {
            const path = await exportLogs();
            showToast(`日志已导出：${path}`);
          } catch (e) {
            showToast(`导出日志失败：${String(e)}`);
          }
        },
        onBackupImport: () =>
          renderTextImportDialog(
            '导入备份',
            '粘贴此前导出的完整 JSON 备份，将覆盖现有站点、收藏、历史与设置。',
            '备份 JSON',
            async (text) => {
              try {
                return await importBackup(text);
              } catch (e) {
                throw new Error(`导入失败：${String(e)}`);
              }
            },
            async () => {
              await store.init();
              void renderTab();
              showToast('备份已恢复，请重启应用');
            },
          ),
        onSiteCheck: () => showToast('站点体检：请在首页导入订阅后使用'),
        onTombstone: () => showToast('墓碑源管理：在订阅中维护'),
        onAbout: () => renderAboutDialog(),
        onSetting: async (key, value) => {
          if (value === '') {
            // 值类型项：循环切换可选值
            const s = store.state?.settings;
            if (!s) return;
            const next = { ...s } as unknown as Record<string, boolean | string | number>;
            const cur = next[key as string];
            if (key === 'homeColumns') next[key] = ((Number(cur) % 3) + 1) as number;
            else if (key === 'defaultRate') next[key] = Number(cur) >= 2 ? 0.75 : Number(cur) + 0.25;
            else if (key === 'aspectRatio') {
              const opts = ['默认', '16:9', '4:3', '填充', '裁剪'];
              next[key] = opts[(opts.indexOf(String(cur)) + 1) % opts.length];
            } else if (key === 'danmakuSize') next[key] = Number(cur) >= 1.5 ? 0.5 : Number(cur) + 0.25;
            else if (key === 'danmakuOpacity') next[key] = Number(cur) >= 1 ? 0.3 : Number(cur) + 0.1;
            else if (key === 'player') next[key] = 'libmpv';
            await store.patch({ settings: next as unknown as AppSettings });
          } else {
            const s = store.state?.settings ?? ({} as AppSettings);
            await store.patch({ settings: { ...s, [key]: value } });
          }
          void renderTab();
        },
      });
      break;
  }

  navSlot.innerHTML = renderNav(currentTab, (key) => {
    currentTab = key;
    void renderTab();
  });
  bindNav(navSlot, (key) => {
    currentTab = key;
    void renderTab();
  });
}

/** 站点展示名 → 配置 key。Vod.source 是站点名，用它定位蜘蛛实例。 */
function siteKeyOf(source: string | null | undefined): string {
  if (!source) return '';
  const sites = store.state?.siteConfigs ?? [];
  return sites.find((s) => s.name === source)?.key ?? '';
}

function openDetail(id: string, title: string, vod: Vod | null = null) {
  currentTitle = title;
  currentVod = vod ?? { id, name: title };
  currentEpisodes = parseEpisodes(currentVod);
  void recordHistory(currentVod, 0).then(() => store.init());
  overlay = 'detail';
  void renderTab();

  // 蜘蛛站点的首页/搜索结果通常不带选集，异步补一次 detailContent。
  const key = siteKeyOf(currentVod.source);
  if (key && !currentVod.playUrl) {
    void fetchDetail(key, currentVod.id, currentVod)
      .then((full) => {
        if (overlay !== 'detail' || currentVod?.id !== full.id) return;
        currentVod = full;
        currentEpisodes = parseEpisodes(full);
        void renderTab();
      })
      .catch(() => {});
  }
}

/** 判断是否为可直接播放的地址（http(s)/magnet/本地文件）。 */
function isDirectUrl(url: string): boolean {
  return /^(https?:\/\/|magnet:|\/|file:)/i.test(url);
}

/**
 * 进入播放器前解析地址：蜘蛛站点返回的选集地址可能是内部 id，
 * 需要 playerContent 换成真实直链。解析失败时仍用原地址尝试播放。
 */
async function enterPlayer(title: string, url: string) {
  currentTitle = title;
  currentPlayUrl = url;
  if (!currentEpisodes.length) currentEpisodes = [];

  const key = siteKeyOf(currentVod?.source);
  if (url && !isDirectUrl(url) && key) {
    const flag = currentVod?.playFrom?.split('$$$')[0] ?? '';
    try {
      const resolved = await resolvePlay(key, flag, url);
      if (resolved?.url) currentPlayUrl = resolved.url;
    } catch {
      // 解析失败保留原地址
    }
  }
  overlay = 'player';
  void renderTab();
}

function openPlayer(title: string, url = '') {
  void enterPlayer(title, url);
}

function playEpisode(index: number) {
  const ep = currentEpisodes[index];
  if (!ep) return;
  void enterPlayer(ep.name || currentTitle, ep.url);
}

function goBack() {
  const host = app.querySelector<HTMLElement>('#page-host');
  const playerPage = host?.querySelector<HTMLElement>('#page-player') as
    | (HTMLElement & { _cleanup?: () => void })
    | null;
  playerPage?._cleanup?.();
  overlay = 'none';
  document.body.style.background = '';
  void renderTab();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'Backspace') {
    if (overlay !== 'none') goBack();
  }
});

window.history.pushState({ misatv: true }, '');
window.addEventListener('popstate', () => {
  if (overlay !== 'none') {
    window.history.pushState({ misatv: true }, '');
    goBack();
  } else {
    window.history.pushState({ misatv: true }, '');
  }
});

await store.init();
render();
