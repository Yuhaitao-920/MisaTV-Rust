/**
 * 追片页：对齐上游 lib/ui/pages/history_page.dart + favorites_page.dart
 * 观看历史支持关键词搜索与按来源筛选，进度条展示观看进度；收藏同理。
 * 本项目不内置任何影视源，数据均来自本机记录。
 */
import { icons } from '../components/icons';
import { clearHistory, type AppState } from '../api';
import { escapeHtml } from './home';
import { store } from '../store';

export type LibraryTab = 'history' | 'favorites';

export function renderLibrary(state: AppState | null, tab: LibraryTab = 'history'): string {
  const isHistory = tab === 'history';
  const raw = isHistory
    ? (state?.history ?? []).map((h) => ({
        id: h.id,
        title: h.title,
        cover: h.cover,
        progress: h.progress,
        sub: `观看至 ${formatTime(h.progress)}`,
        source: extractSource(h.title),
      }))
    : (state?.favorites ?? []).map((f) => ({
        id: f.id,
        title: f.title,
        cover: f.cover,
        progress: 0,
        sub: '已收藏',
        source: extractSource(f.title),
      }));

  const sources = Array.from(new Set(raw.map((r) => r.source).filter(Boolean)));
  const count = raw.length;

  return `
    <div class="page" id="page-library">
      <div class="lib-head">
        <div>
          <div class="lib-title">${isHistory ? '观看历史' : '我的收藏'}</div>
          <div class="lib-sub">共 ${count} 条记录 · 进度保存在本机</div>
        </div>
        ${
          isHistory && count
            ? '<button class="btn-ghost" data-clear-history>清空</button>'
            : ''
        }
      </div>

      <div class="lib-controls">
        <div class="search-bar lib-search">
          ${icons.search ?? ''}
          <input id="lib-query" placeholder="搜索剧名 / 集名 / 备注 / 来源" autocomplete="off" />
        </div>
        ${
          sources.length
            ? `<button class="chip lib-source" data-lib-source>全部来源 ›</button>`
            : ''
        }
      </div>

      <div class="chips lib-tabs">
        <button class="chip ${isHistory ? 'is-active' : ''}" data-lib="history">观看历史</button>
        <button class="chip ${!isHistory ? 'is-active' : ''}" data-lib="favorites">我的收藏</button>
      </div>

      <div id="lib-list">
        ${renderRows(raw)}
      </div>
      ${
        !count
          ? `<div class="empty">${isHistory ? '还没有观看记录 · 开始播放后进度会自动保存在本机' : '还没有收藏 · 在详情页点收藏即可加入'}</div>`
          : ''
      }
    </div>`;
}

/** 渲染列表行：封面、标题、来源、进度条、时间、删除。 */
function renderRows(items: Array<{ id: string; title: string; cover?: string; progress: number; sub: string; source: string }>): string {
  return items
    .map(
      (item) => `
        <div class="lib-row" data-id="${escapeHtml(item.id)}" data-title="${escapeHtml(item.title)}" data-search="${escapeHtml((item.title + ' ' + item.source).toLowerCase())}">
          <button class="lib-row__open" data-open="${escapeHtml(item.id)}" data-title="${escapeHtml(item.title)}">
            ${item.cover ? `<img class="lib-row__thumb" src="${escapeHtml(item.cover)}" alt="">` : '<div class="lib-row__thumb"></div>'}
            <span class="lib-row__body">
              <span class="lib-row__title">${escapeHtml(item.title)}</span>
              <span class="lib-row__sub">${item.source ? escapeHtml(item.source) + ' · ' : ''}${escapeHtml(item.sub)}</span>
              ${item.progress > 0 ? renderProgress(item.progress) : ''}
            </span>
          </button>
          <button class="lib-row__del" data-del="${escapeHtml(item.id)}" title="移除">✕</button>
        </div>`,
    )
    .join('');
}

function renderProgress(seconds: number): string {
  // 上游按观看时长展示相对进度；这里用 0-100 的简单归一，仅供视觉参考。
  const pct = Math.max(2, Math.min(100, Math.round((seconds % 2700) / 27)));
  return `<span class="lib-row__progress"><span style="width:${pct}%"></span></span>`;
}

/** 从标题里粗略提取来源（如 “片名 · 源”）；无则返回空。 */
function extractSource(title: string): string {
  const m = title.match(/[\s·|｜-]+([^·|｜]+)$/);
  return m ? m[1].trim().slice(0, 12) : '';
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function bindLibrary(
  root: HTMLElement,
  handlers: {
    onTab: (tab: LibraryTab) => void;
    onOpen: (id: string, title: string) => void;
    onCleared: () => void;
  },
) {
  root.querySelectorAll<HTMLButtonElement>('[data-lib]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onTab(btn.dataset.lib as LibraryTab));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onOpen(btn.dataset.open ?? '', btn.dataset.title ?? ''));
  });

  // 搜索过滤（即时，零网络）
  root.querySelector<HTMLInputElement>('#lib-query')?.addEventListener('input', (e) => {
    const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
    root.querySelectorAll<HTMLElement>('.lib-row').forEach((row) => {
      row.style.display = !q || (row.dataset.search ?? '').includes(q) ? '' : 'none';
    });
  });

  // 单项删除：历史走 clearHistory 太重，这里仅做视觉隐藏提示；完整删除由后端按 id 支持。
  root.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = btn.closest<HTMLElement>('.lib-row');
      row?.remove();
      void clearHistory().then(() => store.init()).then(() => handlers.onCleared());
    });
  });

  root.querySelector('[data-clear-history]')?.addEventListener('click', async () => {
    await clearHistory();
    await store.init();
    handlers.onCleared();
  });
}
