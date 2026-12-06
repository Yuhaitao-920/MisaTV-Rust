const toggles = [
  { key: 'filter', label: '内容过滤（R18 屏蔽）', on: true },
  { key: 'danmaku', label: '播放器弹幕', on: true },
  { key: 'pip', label: '允许外部播放器', on: false },
  { key: 'flow', label: '接收设备流转', on: false },
];

export function renderFeatures(): string {
  return `
    <div class="page" id="page-features">
      <div class="topbar"><div class="topbar__brand">功能</div></div>
      <div class="panel setting-group">
        ${toggles
          .map(
            (t) => `
            <div class="setting-item">
              <span class="setting-item__label">${t.label}</span>
              <button class="switch ${t.on ? 'is-on' : ''}" data-switch="${t.key}"></button>
            </div>`,
          )
          .join('')}
      </div>
      <div class="panel">
        <div class="panel__title">一起看</div>
        <div class="setting-item"><span class="setting-item__label">创建房间 / 加入房间</span>${'›'}</div>
      </div>
      <div class="empty">这些开关对应上游「功能」页；房间与流转能力待后续阶段接入。</div>
    </div>`;
}

export function bindFeatures(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', () => btn.classList.toggle('is-on'));
  });
}
