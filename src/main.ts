import './styles.css';
import {
  acceptEula,
  clearSearchHistory,
  exportBackup,
  exportLogs,
  fetchHome,
  importBackup,
  importLive,
  importSubscription,
  recordHistory,
  recordSearch,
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
      // 先渲染加载态：有站点时说明正在并发取数据，无站点时提示去导入。
      if (siteNames.length) {
        host.innerHTML = renderHome([], [], siteNames, true);
      }
      let list: VodList = { list: [], categories: [], page: 1, pageCount: 1 };
      try {
        list = await fetchHome();
      } catch {
        // 预览环境忽略
      }
      host.innerHTML = renderHome(list.list, list.categories, siteNames);
      bindHome(host, {
        openDetail: (id, title) => openDetail(id, title),
        openImport: () => renderImportDialog(() => void renderTab()),
        onCategory: (typeId) => {
          void fetchHome(null, typeId || null, 1)
            .then((next) => {
              host.innerHTML = renderHome(next.list, next.categories, store.state?.sites ?? []);
              bindHome(host, {
                openDetail: (id, title) => openDetail(id, title),
                openImport: () => renderImportDialog(() => void renderTab()),
                onCategory: () => {},
              });
            })
            .catch(() => {});
        },
      });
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
        onOpen: (id, title) => openDetail(id, title),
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

function openDetail(id: string, title: string, vod: Vod | null = null) {
  currentTitle = title;
  currentVod = vod ?? { id, name: title };
  currentEpisodes = parseEpisodes(currentVod);
  void recordHistory(currentVod, 0).then(() => store.init());
  overlay = 'detail';
  void renderTab();
}

function openPlayer(title: string, url = '') {
  currentTitle = title;
  currentPlayUrl = url;
  if (!currentEpisodes.length) currentEpisodes = [];
  overlay = 'player';
  void renderTab();
}

function playEpisode(index: number) {
  const ep = currentEpisodes[index];
  if (!ep) return;
  currentPlayUrl = ep.url;
  currentTitle = ep.name || currentTitle;
  void renderTab();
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
