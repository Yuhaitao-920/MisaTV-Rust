import { icons } from '../components/icons';

const categories = ['推荐', '电影', '电视剧', '综艺', '动漫'];

// 仅用于界面占位，不代表任何真实影视资源或站点。
const demo = [
  { title: '示例影片 01', badge: '(39全)' },
  { title: '示例影片 02', badge: '' },
  { title: '示例影片 03', badge: '(10/30)' },
  { title: '示例影片 04', badge: '' },
  { title: '示例影片 05', badge: '(33/40)' },
  { title: '示例影片 06', badge: '' },
];

export function renderHome(): string {
  return `
    <div class="page" id="page-home">
      <div class="topbar">
        <div class="topbar__brand">MisaTV</div>
        <div class="topbar__spacer"></div>
        <button class="icon-btn" data-action="add-source" title="添加订阅">${icons.plus}</button>
      </div>

      <div class="hero-quote">
        轻量、本地优先的 TVBox 客户端
        <small>导入你自备的站源与直播源，全部数据只保存在本机</small>
      </div>

      <div class="site-row">
        <span class="site-pill"><span class="dot"></span>未导入站点</span>
        <span class="site-count">0 个可用站点</span>
      </div>

      <div class="chips">
        ${categories.map((c, i) => `<button class="chip ${i === 0 ? 'is-active' : ''}" data-category="${c}">${c}</button>`).join('')}
        <button class="chip chip--filter" data-action="filter">${icons.filter} 筛选</button>
      </div>

      <div class="section-title">推荐</div>
      <div class="poster-grid">
        ${demo
          .map(
            (m) => `
            <button class="poster" data-title="${m.title}">
              <div class="poster__cover">
                ${m.badge ? `<span class="poster__badge">${m.badge}</span>` : ''}
              </div>
              <div class="poster__title">${m.title}</div>
              <div class="poster__sub">界面占位数据</div>
            </button>`,
          )
          .join('')}
      </div>
      <div class="empty">尚未导入站源。请在「设置 → 订阅」中导入你自己的 TVBox JSON。</div>
    </div>`;
}

export function bindHome(root: HTMLElement, openDetail: (title: string) => void) {
  root.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-category]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((btn) => {
    btn.addEventListener('click', () => openDetail(btn.dataset.title!));
  });
}
