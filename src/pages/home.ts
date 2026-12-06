import { icons } from '../components/icons';
import type { Vod, VodCategory } from '../api';

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface HomeRenderState {
  /** 当前选中的站点名；不传则回退到 siteNames[0]。 */
  activeSiteName?: string;
  /** 当前选中的分类 id；不传则高亮第一个分类。 */
  activeCategoryId?: string | null;
  loading?: boolean;
}

export function renderHome(
  vods: Vod[],
  categories: VodCategory[],
  siteNames: string[],
  state: HomeRenderState = {},
): string {
  const chips = categories.length ? categories : [{ id: '', name: '全部' }];
  const loading = state.loading ?? false;
  // 高亮跟随实际选中的分类，而不是永远第一个。
  const activeCat = state.activeCategoryId ?? chips[0]?.id ?? '';
  const siteName = state.activeSiteName || siteNames[0] || '未导入站点';
  const activeCatName = chips.find((c) => c.id === activeCat)?.name ?? chips[0]?.name ?? '推荐';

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
        <button class="site-pill" data-action="site-manager" title="切换站点 / 管理订阅">
          <span class="dot"></span>${escapeHtml(siteName)}
        </button>
        <button class="site-count" data-action="site-manager" title="切换站点 / 管理订阅">
          ${siteNames.length} 个可用站点
        </button>
      </div>

      <div class="chips">
        ${chips
          .map(
            (c) =>
              `<button class="chip ${c.id === activeCat ? 'is-active' : ''}" data-category="${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>`,
          )
          .join('')}
        <button class="chip chip--filter" data-action="filter">${icons.filter} 筛选</button>
      </div>

      <div class="section-title">${escapeHtml(activeCatName)}${loading ? '<span class="section-loading">加载中…</span>' : ''}</div>
      <div class="poster-grid">
        ${vods
          .map(
            (m) => `
              <button class="poster" data-id="${escapeHtml(m.id)}" data-title="${escapeHtml(m.name)}">
                <div class="poster__cover">
                  ${m.cover ? `<img loading="lazy" src="${escapeHtml(m.cover)}" alt="">` : ''}
                  ${m.remarks ? `<span class="poster__badge">${escapeHtml(m.remarks)}</span>` : ''}
                </div>
                <div class="poster__title">${escapeHtml(m.name)}</div>
                <div class="poster__sub">${escapeHtml(m.source ?? '')} ${escapeHtml(m.year ?? '')}</div>
              </button>`,
          )
          .join('')}
      </div>
      ${
        loading && !vods.length
          ? `<div class="empty home-loading"><span class="home-loading__spinner"></span>正在加载站点，请稍候…</div>`
          : vods.length
            ? ''
            : '<div class="empty">尚未导入站源或暂无数据。请在「设置 → 订阅」中导入你自己的 TVBox JSON。</div>'
      }
    </div>`;
}

export function bindHome(
  root: HTMLElement,
  handlers: {
    openDetail: (id: string, title: string) => void;
    openImport: () => void;
    onCategory: (typeId: string) => void;
    onSiteManager?: () => void;
  },
) {
  root.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-category]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      handlers.onCategory(btn.dataset.category ?? '');
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.openDetail(btn.dataset.id ?? '', btn.dataset.title ?? ''));
  });
  root.querySelector('[data-action="add-source"]')?.addEventListener('click', handlers.openImport);
  root.querySelectorAll('[data-action="site-manager"]').forEach((btn) => {
    btn.addEventListener('click', () => (handlers.onSiteManager ?? handlers.openImport)());
  });
}
