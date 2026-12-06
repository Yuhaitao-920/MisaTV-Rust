import { icons } from '../components/icons';
import { searchVods, type Vod } from '../api';
import { escapeHtml } from './home';

export function renderSearch(): string {
  return `
    <div class="page" id="page-search">
      <div class="topbar"><div class="topbar__brand">搜索</div></div>
      <div class="search-bar">
        ${icons.search}
        <input id="search-input" type="search" placeholder="输入片名，多源并发搜索" autocomplete="off" />
      </div>
      <div id="search-results">
        <div class="empty">输入关键词开始聚合搜索。<br/>搜索结果会按名称与年份去重并标注来源。</div>
      </div>
    </div>`;
}

export function bindSearch(root: HTMLElement, openDetail: (vod: Vod) => void) {
  const input = root.querySelector<HTMLInputElement>('#search-input');
  const results = root.querySelector<HTMLElement>('#search-results')!;

  input?.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !input.value.trim()) return;
    results.innerHTML = '<div class="empty">搜索中…</div>';
    try {
      const list = await searchVods(input.value.trim());
      results.innerHTML = list.length
        ? list
            .map(
              (v) => `
              <button class="list-row" data-id="${escapeHtml(v.id)}" data-title="${escapeHtml(v.name)}" style="width:100%;text-align:left">
                ${v.cover ? `<img class="list-row__thumb" src="${escapeHtml(v.cover)}" alt="">` : '<div class="list-row__thumb"></div>'}
                <div class="list-row__body">
                  <div class="list-row__title">${escapeHtml(v.name)}</div>
                  <div class="list-row__sub">${escapeHtml(v.source ?? '')} ${escapeHtml(v.year ?? '')} ${escapeHtml(v.remarks ?? '')}</div>
                </div>
              </button>`,
            )
            .join('')
        : '<div class="empty">没有找到匹配结果</div>';

      results.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const vod = list.find((v) => v.id === btn.dataset.id);
          if (vod) openDetail(vod);
        });
      });
    } catch (err) {
      results.innerHTML = `<div class="empty">搜索失败：${escapeHtml(String(err))}</div>`;
    }
  });
}
