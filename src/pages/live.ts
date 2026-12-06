import { icons } from '../components/icons';
import type { AppState } from '../api';
import { escapeHtml } from './home';

export function renderLive(state: AppState | null): string {
  const channels = state?.liveChannels ?? [];
  return `
    <div class="page" id="page-live">
      <div class="topbar">
        <div class="topbar__brand">直播</div>
        <div class="topbar__spacer"></div>
        <button class="icon-btn" data-import-live title="导入直播源">${icons.plus}</button>
      </div>
      ${
        channels.length
          ? channels
              .map(
                (c) => `
                <button class="list-row" data-live-url="${escapeHtml(c.url)}" data-title="${escapeHtml(c.name)}" style="width:100%;text-align:left">
                  <div class="list-row__body">
                    <div class="list-row__title">${escapeHtml(c.name)}</div>
                    <div class="list-row__sub">${escapeHtml(c.group ?? '')}</div>
                  </div>
                  ${icons.play}
                </button>`,
              )
              .join('')
          : '<div class="empty">尚未导入直播订阅。<br/>支持 TXT 与 M3U 格式。</div>'
      }
    </div>`;
}

export function bindLive(
  root: HTMLElement,
  handlers: { onImport: () => void; onPlay: (title: string, url: string) => void },
) {
  root.querySelector('[data-import-live]')?.addEventListener('click', handlers.onImport);
  root.querySelectorAll<HTMLButtonElement>('[data-live-url]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handlers.onPlay(btn.dataset.title ?? '', btn.dataset.liveUrl ?? ''),
    );
  });
}
