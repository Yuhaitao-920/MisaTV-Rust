import { icons } from '../components/icons';

const episodes = Array.from({ length: 30 }, (_, i) => i + 1);

export function renderDetail(title: string): string {
  return `
    <div class="page" id="page-detail">
      <div class="detail-hero">
        <div class="detail-hero__bg"></div>
        <button class="icon-btn" data-detail-back style="position:absolute;top:8px;left:12px;z-index:2;background:rgba(0,0,0,.35)">${icons.back}</button>
        <div class="detail-hero__inner">
          <div class="detail-hero__poster"></div>
          <div style="flex:1;min-width:0">
            <div class="detail-hero__title">${escapeHtml(title)}</div>
            <div>
              <span class="detail-tag">2026</span>
              <span class="detail-tag">剧情 / 爱情</span>
              <span class="detail-tag detail-tag--score">豆瓣 —</span>
            </div>
            <div class="detail-desc">详情信息由站源与豆瓣元数据补全后显示。当前为界面骨架，未接入真实数据。</div>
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
          ${episodes
            .map((n) => `<button class="episode ${n === 1 ? 'is-active' : ''}" data-ep="${n}">${n}</button>`)
            .join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel__title">演职员</div>
        <div class="cast-row">
          ${Array.from({ length: 8 }, (_, i) => `<div class="cast"><div></div><span>演员 ${i + 1}</span></div>`).join('')}
        </div>
      </div>
    </div>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function bindDetail(root: HTMLElement, onPlay: () => void, onBack: () => void) {
  root.querySelector<HTMLButtonElement>('[data-play]')?.addEventListener('click', onPlay);
  root.querySelector<HTMLButtonElement>('[data-detail-back]')?.addEventListener('click', onBack);
  root.querySelectorAll<HTMLButtonElement>('[data-ep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-ep]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });
}
