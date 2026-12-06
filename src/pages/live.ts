import { icons } from '../components/icons';
import type { AppState, LiveChannel } from '../api';
import { escapeHtml } from './home';

/** 按分组归类频道，保持首次出现顺序。 */
function groupChannels(channels: LiveChannel[]): Array<{ name: string; items: LiveChannel[] }> {
  const groups: Array<{ name: string; items: LiveChannel[] }> = [];
  const index = new Map<string, number>();
  for (const c of channels) {
    const name = (c.group || '默认').trim() || '默认';
    let i = index.get(name);
    if (i === undefined) {
      i = groups.length;
      index.set(name, i);
      groups.push({ name, items: [] });
    }
    groups[i].items.push(c);
  }
  return groups;
}

function tileHtml(c: LiveChannel): string {
  return `
    <button class="live-tile" data-live-url="${escapeHtml(c.url)}" data-title="${escapeHtml(c.name)}">
      <span class="live-tile__name">${escapeHtml(c.name)}</span>
      <span class="live-tile__sub">${escapeHtml(c.group || '直播')}</span>
      <span class="live-tile__play">${icons.play}</span>
    </button>`;
}

/** 直播页渲染：对齐上游 live_page.dart（分组胶囊 + 频道网格，手机竖屏 2 列）。 */
export function renderLive(state: AppState | null): string {
  const channels = state?.liveChannels ?? [];
  const groups = groupChannels(channels);
  return `
    <div class="page" id="page-live">
      <div class="topbar">
        <div class="topbar__brand">直播</div>
        <div class="topbar__spacer"></div>
        <button class="icon-btn" data-import-live title="导入直播源">${icons.plus}</button>
      </div>
      ${
        channels.length
          ? `<div class="live-groups" id="live-groups">
        ${groups
          .map(
            (g, i) =>
              `<button class="chip ${i === 0 ? 'is-active' : ''}" data-group="${i}">${escapeHtml(g.name)} <span class="live-group__count">${g.items.length}</span></button>`,
          )
          .join('')}
      </div>
      <div class="live-grid-wrap">
        ${groups
          .map(
            (g, i) =>
              `<div class="live-grid" data-grid="${i}" style="display:${i === 0 ? 'grid' : 'none'}">${g.items.map(tileHtml).join('')}</div>`,
          )
          .join('')}
      </div>`
          : `<div class="empty empty--guide">
        <div class="empty__icon">${icons.live}</div>
        <div class="empty__title">这份配置没有直播源</div>
        <div class="empty__msg">可以导入带直播线路的配置，或换一份订阅试试。支持 TXT 与 M3U。</div>
      </div>`
      }
    </div>`;
}

export function bindLive(
  root: HTMLElement,
  handlers: { onImport: () => void; onPlay: (title: string, url: string) => void },
) {
  root.querySelector('[data-import-live]')?.addEventListener('click', handlers.onImport);

  // 分组切换：显示对应频道网格，其余隐藏。
  root.querySelectorAll<HTMLButtonElement>('[data-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.group;
      root.querySelectorAll('[data-group]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      root.querySelectorAll<HTMLElement>('[data-grid]').forEach((grid) => {
        grid.style.display = grid.dataset.grid === g ? 'grid' : 'none';
      });
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-live-url]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handlers.onPlay(btn.dataset.title ?? '', btn.dataset.liveUrl ?? ''),
    );
  });
}
