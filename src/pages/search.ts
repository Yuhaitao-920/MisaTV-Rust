import { icons } from '../components/icons';
import { searchVods, type Vod } from '../api';
import { escapeHtml } from './home';

/** 搜索页渲染：对齐上游 search_page.dart（26px 大标题、搜索框、最近搜索 chip、空态引导）。 */
export function renderSearch(history: string[] = [], siteCount = 0): string {
  return `
    <div class="page" id="page-search">
      <div class="search-head">
        <div class="search-head__title">搜索</div>
        <div class="search-head__hint">${siteCount > 0 ? `同时搜索 ${siteCount} 个站点` : '导入订阅后开始搜索'}</div>
      </div>
      <div class="search-field">
        ${icons.search}
        <input id="search-input" type="search" placeholder="搜索电影、剧集、动漫…" autocomplete="off" />
        <button class="search-field__clear" id="search-clear" title="清空" aria-label="清空">✕</button>
      </div>
      ${
        history.length
          ? `<div class="search-recent">
        <div class="section-title section-title--row"><span>最近搜索</span><button class="link-btn" data-clear-history>清空</button></div>
        <div class="search-recent__chips">
          ${history.slice(0, 12).map((h) => `<button class="chip chip--soft" data-history="${escapeHtml(h)}">${escapeHtml(h)}</button>`).join('')}
        </div>
      </div>`
          : ''
      }
      <div id="search-results">
        <div class="empty empty--guide">
          <div class="empty__icon">${icons.search}</div>
          <div class="empty__title">一次搜索所有站点</div>
          <div class="empty__msg">输入关键词，结果会随着各站点返回实时出现</div>
        </div>
      </div>
    </div>`;
}

export interface SearchHandlers {
  openDetail: (vod: Vod) => void;
  onSearch: (keyword: string) => void;
  onClearHistory: () => void;
}

/** 结果封面卡（对齐上游 PosterCard：封面 + 角标 + 来源）。 */
function resultCard(v: Vod): string {
  const meta = [v.year, v.area].filter(Boolean).map((x) => escapeHtml(String(x))).join(' · ');
  return `
    <button class="poster" data-id="${escapeHtml(v.id)}" data-title="${escapeHtml(v.name)}" style="text-align:left">
      <div class="poster__cover">
        ${v.cover ? `<img src="${escapeHtml(v.cover)}" alt="" loading="lazy">` : '<div class="poster__cover"></div>'}
        <span class="poster__badge">${escapeHtml(v.source ?? (v.remarks || '源'))}</span>
      </div>
      <div class="poster__title">${escapeHtml(v.name)}</div>
      <div class="poster__sub">${meta || escapeHtml(v.remarks ?? '')}</div>
    </button>`;
}

export function bindSearch(root: HTMLElement, handlers: SearchHandlers) {
  const input = root.querySelector<HTMLInputElement>('#search-input');
  const results = root.querySelector<HTMLElement>('#search-results')!;
  const clearBtn = root.querySelector<HTMLElement>('#search-clear');

  const syncClear = () => clearBtn?.classList.toggle('is-visible', !!input?.value);
  input?.addEventListener('input', syncClear);
  syncClear();
  clearBtn?.addEventListener('click', () => {
    if (input) input.value = '';
    syncClear();
    input?.focus();
  });

  const run = async (keyword: string) => {
    if (!keyword) return;
    if (input) input.value = keyword;
    syncClear();
    results.innerHTML = '<div class="empty"><span class="home-loading__spinner"></span>搜索中…</div>';
    try {
      const list = await searchVods(keyword);
      results.innerHTML = list.length
        ? `<div class="section-title">找到 ${list.length} 个结果</div><div class="poster-grid">${list.map(resultCard).join('')}</div>`
        : '<div class="empty empty--guide"><div class="empty__title">没有找到相关内容</div><div class="empty__msg">试试更短的关键词，或检查站点是否可用</div></div>';

      results.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const vod = list.find((v) => v.id === btn.dataset.id);
          if (vod) handlers.openDetail(vod);
        });
      });
    } catch (err) {
      results.innerHTML = `<div class="empty">搜索失败：${escapeHtml(String(err))}</div>`;
    }
  };

  input?.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !input.value.trim()) return;
    const keyword = input.value.trim();
    handlers.onSearch(keyword);
    await run(keyword);
  });

  root.querySelectorAll<HTMLButtonElement>('[data-history]').forEach((btn) => {
    btn.addEventListener('click', () => void run(btn.dataset.history ?? ''));
  });
  root.querySelector('[data-clear-history]')?.addEventListener('click', () => handlers.onClearHistory());
}
