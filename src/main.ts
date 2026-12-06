import './styles.css';
import { acceptEula, fetchHome, importSubscription, type Vod, type VodList } from './api';
import { bindNav, renderNav, type TabKey } from './components/nav';
import { store } from './store';
import { bindHome, renderHome } from './pages/home';
import { bindSearch, renderSearch } from './pages/search';
import { renderLive } from './pages/live';
import { bindLibrary, renderLibrary } from './pages/library';
import { bindFeatures, renderFeatures } from './pages/features';
import { bindSettings, renderSettings } from './pages/settings';
import { bindDetail, renderDetail } from './pages/detail';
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

function renderImportDialog(onDone: () => void) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `
    <div class="dialog">
      <h2>导入订阅</h2>
      <p>粘贴 TVBox JSON 的 URL，或直接粘贴 JSON 内容。本项目不内置任何站源。</p>
      <div class="search-bar"><input id="sub-input" placeholder="订阅 URL 或 JSON" /></div>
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
      const count = await importSubscription(text);
      close();
      await store.init();
      onDone();
      showToast(`已导入 ${count} 个站点`);
    } catch (e) {
      btn.textContent = '导入';
      showToast(`导入失败：${String(e)}`);
    }
  });
}

function showToast(message: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function render() {
  app.innerHTML = shell();
  void renderTab();
  if (store.state && !store.state.eulaAccepted) renderEula();
}

async function renderTab() {
  const host = app.querySelector<HTMLElement>('#page-host')!;
  const navSlot = app.querySelector<HTMLElement>('#nav-slot')!;

  if (overlay === 'player') {
    host.innerHTML = renderPlayer(currentTitle);
    navSlot.innerHTML = '';
    await bindPlayer(host, () => goBack());
    return;
  }

  if (overlay === 'detail') {
    host.innerHTML = renderDetail(currentTitle, currentVod);
    navSlot.innerHTML = '';
    bindDetail(host, () => openPlayer(currentTitle), () => goBack());
    return;
  }

  switch (currentTab) {
    case 'home': {
      let list: VodList = { list: [], categories: [], page: 1, pageCount: 1 };
      try {
        list = await fetchHome();
      } catch {
        // 预览环境忽略
      }
      host.innerHTML = renderHome(list.list, list.categories, store.state?.sites ?? []);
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
      host.innerHTML = renderSearch();
      bindSearch(host, (vod) => openDetail(vod.id, vod.name, vod));
      break;
    case 'live':
      host.innerHTML = renderLive();
      break;
    case 'library':
      host.innerHTML = renderLibrary();
      bindLibrary(host);
      break;
    case 'features':
      host.innerHTML = renderFeatures();
      bindFeatures(host);
      break;
    case 'settings':
      host.innerHTML = renderSettings();
      bindSettings(host, () => renderImportDialog(() => void renderTab()));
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
  overlay = 'detail';
  void renderTab();
}

function openPlayer(title: string) {
  currentTitle = title;
  overlay = 'player';
  void renderTab();
}

function goBack() {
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
