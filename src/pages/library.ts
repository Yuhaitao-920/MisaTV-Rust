import { icons } from '../components/icons';

export function renderLibrary(): string {
  return `
    <div class="page" id="page-library">
      <div class="topbar"><div class="topbar__brand">追片</div></div>
      <div class="chips">
        <button class="chip is-active" data-lib="history">观看历史</button>
        <button class="chip" data-lib="favorites">我的收藏</button>
      </div>
      <div id="lib-content">
        <div class="list-row">
          <div class="list-row__thumb"></div>
          <div class="list-row__body">
            <div class="list-row__title">示例：断点续看记录</div>
            <div class="list-row__sub">观看至 12:34 · 数据来源本机</div>
          </div>
          ${icons.play}
        </div>
      </div>
      <div class="empty">历史与收藏合并为「追片」一个 Tab。<br/>本地数据导入后将在这里显示。</div>
    </div>`;
}

export function bindLibrary(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>('[data-lib]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-lib]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });
}
