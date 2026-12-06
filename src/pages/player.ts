import { icons } from '../components/icons';
import { mpv } from '../api';

export function renderPlayer(title: string): string {
  return `
    <div class="player-page" id="page-player">
      <div class="player-surface" id="player-surface">
        <div class="player-surface__placeholder">
          libmpv 视频输出将挂载在这里。<br/>当前阶段尚未接入播放引擎。
        </div>
      </div>
      <div class="player-top">
        <button class="icon-btn" data-player-back>${icons.back}</button>
        <div class="player-top__title">${escapeHtml(title)}</div>
        <button class="icon-btn">${icons.share}</button>
      </div>
      <div class="player-controls">
        <div class="player-progress"><div class="player-progress__fill" id="player-progress-fill"></div></div>
        <div class="player-row">
          <button class="icon-btn" id="btn-play">${icons.play}</button>
          <button class="icon-btn" id="btn-back10">«</button>
          <button class="icon-btn" id="btn-forward10">»</button>
          <span class="player-time" id="player-time">00:00 / 00:00</span>
          <span style="flex:1"></span>
          <button class="icon-btn" id="btn-rate">1.0×</button>
        </div>
      </div>
    </div>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export async function bindPlayer(root: HTMLElement, onBack: () => void, url = '') {
  root.querySelector('[data-player-back]')?.addEventListener('click', onBack);

  let playing = false;
  const playBtn = root.querySelector<HTMLButtonElement>('#btn-play')!;
  playBtn.addEventListener('click', async () => {
    playing = !playing;
    playBtn.innerHTML = playing ? icons.pause : icons.play;
    try {
      if (playing) await mpv.play();
      else await mpv.pause();
    } catch {
      // 预览环境无插件，保留 UI 状态
    }
  });

  root.querySelector('#btn-back10')?.addEventListener('click', () => mpv.seek(-10).catch(() => {}));
  root.querySelector('#btn-forward10')?.addEventListener('click', () => mpv.seek(10).catch(() => {}));

  let rate = 1;
  const rates = [1, 1.25, 1.5, 2, 0.75];
  root.querySelector('#btn-rate')?.addEventListener('click', async (e) => {
    rate = rates[(rates.indexOf(rate) + 1) % rates.length];
    (e.currentTarget as HTMLElement).textContent = `${rate.toFixed(2).replace(/0$/, '')}×`;
    await mpv.setRate(rate).catch(() => {});
  });

  try {
    await mpv.create();
    const surface = root.querySelector<HTMLElement>('#player-surface');
    if (surface) surface.dataset.mpvReady = 'true';
    const page = root.querySelector<HTMLElement>('#page-player');
    if (page) page.dataset.ready = 'true';
    document.body.style.background = 'transparent';
    if (url) await mpv.loadFile(url).catch(() => {});
  } catch {
    // 尚未接入插件时保持占位
  }
}
