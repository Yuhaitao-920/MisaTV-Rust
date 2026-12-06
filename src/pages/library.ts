import { icons } from '../components/icons';
import { clearHistory, type AppState } from '../api';
import { escapeHtml } from './home';
import { store } from '../store';

export type LibraryTab = 'history' | 'favorites';

export function renderLibrary(state: AppState | null, tab: LibraryTab = 'history'): string {
  const items =
    tab === 'history'
      ? (state?.history ?? []).map((h) => ({
          id: h.id,
          title: h.title,
          cover: h.cover,
          sub: `观看至 ${formatTime(h.progress)}`,
        }))
      : (state?.favorites ?? []).map((f) => ({
          id: f.id,
          title: f.title,
          cover: f.cover,
          sub: '已收藏',
        }));

  return `
    <div class="page" id="page-library">
      <div class="topbar"><div class="topbar__brand">追片</div></div>
      <div class="chips">
        <button class="chip ${tab === 'history' ? 'is-active' : ''}" data-lib="history">观看历史</button>
        <button class="chip ${tab === 'favorites' ? 'is-active' : ''}" data-lib="favorites">我的收藏</button>
      </div>
      ${
        items.length
          ? items
              .map(
                (item) => `
                <button class="list-row" data-open="${escapeHtml(item.id)}" data-title="${escapeHtml(item.title)}" style="width:100%;text-align:left">
                  ${item.cover ? `<img class="list-row__thumb" src="${escapeHtml(item.cover)}" alt="">` : '<div class="list-row__thumb"></div>'}
                  <div class="list-row__body">
                    <div class="list-row__title">${escapeHtml(item.title)}</div>
                    <div class="list-row__sub">${escapeHtml(item.sub)}</div>
                  </div>
                  ${icons.play}
                </button>`,
              )
              .join('')
          : `<div class="empty">${tab === 'history' ? '暂无观看记录' : '暂无收藏'}</div>`
      }
      ${tab === 'history' && items.length ? '<button class="btn-ghost" data-clear-history style="margin-top:12px">清空历史</button>' : ''}
    </div>`;
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
  root.querySelectorAll<HTMLButtonElement>('[data-title]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onOpen(btn.dataset.open ?? '', btn.dataset.title ?? ''));
  });
  root.querySelector('[data-clear-history]')?.addEventListener('click', async () => {
    await clearHistory();
    await store.init();
    handlers.onCleared();
  });
}
