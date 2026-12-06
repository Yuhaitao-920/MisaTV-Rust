import './styles.css';
import { icons } from './components/icons';
import { bindNav, renderNav, tabs, type TabKey } from './components/nav';
import { acceptEula } from './api';
import { store } from './store';
import { bindHome, renderHome } from './pages/home';
import { bindSearch, renderSearch } from './pages/search';
import { renderLive } from './pages/live';
import { bindLibrary, renderLibrary } from './pages/library';
import { bindFeatures, renderFeatures } from './pages/features';
import { renderSettings } from './pages/settings';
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

function render() {
  app.innerHTML = shell();
  renderTab();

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
    host.innerHTML = renderDetail(currentTitle);
    navSlot.innerHTML = '';
    bindDetail(host, () => openPlayer(currentTitle), () => goBack());
    return;
  }

  switch (currentTab) {
    case 'home':
      host.innerHTML = renderHome();
      bindHome(host, (title) => openDetail(title));
      break;
    case 'search':
      host.innerHTML = renderSearch();
      bindSearch(host);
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
      break;
  }

  navSlot.innerHTML = renderNav(currentTab, (key) => {
    currentTab = key;
    renderTab();
  });
  bindNav(navSlot, (key) => {
    currentTab = key;
    renderTab();
  });
}

function openDetail(title: string) {
  currentTitle = title;
  overlay = 'detail';
  renderTab();
}

function openPlayer(title: string) {
  currentTitle = title;
  overlay = 'player';
  renderTab();
}

function goBack() {
  overlay = 'none';
  document.body.style.background = '';
  renderTab();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'Backspace') {
    if (overlay !== 'none') goBack();
  }
});

// Android 物理返回键在 WebView 中会派发 popstate；这里压一层历史记录接管。
window.history.pushState({ misatv: true }, '');
window.addEventListener('popstate', () => {
  if (overlay !== 'none') {
    window.history.pushState({ misatv: true }, '');
    goBack();
  } else {
    window.history.pushState({ misatv: true }, '');
  }
});

void tabs;
await store.init();
render();
