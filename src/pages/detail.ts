import { icons } from '../components/icons';
import type { Vod } from '../api';

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function parseEpisodes(vod: Vod | null): Array<{ name: string; url: string }> {
  if (!vod?.playUrl) return [];
  return vod.playUrl
    .split('#')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split('$');
      return { name: parts[0] || '播放', url: parts[1] ?? '' };
    });
}

export function renderDetail(title: string, vod: Vod | null): string {
  const episodes = parseEpisodes(vod);
  const cover = vod?.cover ?? '';
  return `
    <div class="page" id="page-detail">
      <div class="detail-hero">
        <div class="detail-hero__bg" style="${cover ? `background-image:url('${escapeHtml(cover)}')` : ''}"></div>
        <button class="icon-btn" data-detail-back style="position:absolute;top:8px;left:12px;z-index:2;background:rgba(0,0,0,.35)">${icons.back}</button>
        <div class="detail-hero__inner">
          ${cover ? `<img class="detail-hero__poster" src="${escapeHtml(cover)}" alt="">` : '<div class="detail-hero__poster"></div>'}
          <div style="flex:1;min-width:0">
            <div class="detail-hero__title">${escapeHtml(title)}</div>
            <div>
              ${vod?.year ? `<span class="detail-tag">${escapeHtml(vod.year)}</span>` : ''}
              ${vod?.area ? `<span class="detail-tag">${escapeHtml(vod.area)}</span>` : ''}
              <span class="detail-tag detail-tag--score">${escapeHtml(vod?.source ?? '本地')}</span>
            </div>
            <div class="detail-desc">${escapeHtml(vod?.content ?? '详情信息由站源与豆瓣元数据补全后显示。')}</div>
            <div class="detail-actions">
              <button class="btn-primary" data-play>${icons.play} 播放</button>
              <button class="icon-btn" data-fav>${icons.heart}</button>
              <button class="icon-btn">${icons.share}</button>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__title">选集</div>
        <div class="episode-grid">
          ${
            episodes.length
              ? episodes
                  .map(
                    (ep, i) =>
                      `<button class="episode ${i === 0 ? 'is-active' : ''}" data-ep="${i}" data-url="${escapeHtml(ep.url)}" title="${escapeHtml(ep.name)}">${i + 1}</button>`,
                  )
                  .join('')
              : '<div class="empty" style="padding:20px">暂无选集数据</div>'
          }
        </div>
      </div>

      ${
        vod?.actor
          ? `<div class="panel"><div class="panel__title">演职员</div><div class="detail-desc">${escapeHtml(vod.actor)}</div></div>`
          : ''
      }
    </div>`;
}

export function bindDetail(
  root: HTMLElement,
  onPlay: (url: string) => void,
  onBack: () => void,
  onFavorite: () => void,
) {
  let selectedUrl = root.querySelector<HTMLButtonElement>('[data-ep]')?.dataset.url ?? '';
  root.querySelector<HTMLButtonElement>('[data-play]')?.addEventListener('click', () => onPlay(selectedUrl));
  root.querySelector<HTMLButtonElement>('[data-detail-back]')?.addEventListener('click', onBack);
  root.querySelector<HTMLButtonElement>('[data-fav]')?.addEventListener('click', onFavorite);
  root.querySelectorAll<HTMLButtonElement>('[data-ep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-ep]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selectedUrl = btn.dataset.url ?? '';
    });
  });
}
