const groups = [
  {
    title: '订阅',
    items: [
      { label: '导入 TVBox JSON / 本地包', value: '' },
      { label: '站点体检', value: '' },
      { label: '墓碑与本地新增源', value: '' },
    ],
  },
  {
    title: '外观',
    items: [
      { label: '主题', value: '深色' },
      { label: '主题色', value: '浅绿' },
      { label: '沉浸观影模式', value: '关闭' },
    ],
  },
  {
    title: '播放',
    items: [
      { label: '播放器', value: 'libmpv' },
      { label: '进度记忆', value: '开启' },
      { label: '自动连播', value: '开启' },
      { label: '倍速 / 画面比例', value: '' },
    ],
  },
  {
    title: '数据',
    items: [
      { label: '备份导出', value: '' },
      { label: '备份导入', value: '' },
      { label: '关于与免责声明', value: '' },
    ],
  },
];

export function renderSettings(onImport?: () => void): string {
  return `
    <div class="page" id="page-settings">
      <div class="topbar"><div class="topbar__brand">设置</div></div>
      ${groups
        .map(
          (g) => `
          <div class="panel setting-group">
            <div class="panel__title">${g.title}</div>
            ${g.items
              .map(
                (i) => `
                <div class="setting-item" ${g.title === '订阅' && i.label.startsWith('导入') ? 'data-import' : ''} ${i.label === '主题' ? 'data-theme-toggle' : ''}>
                  <span class="setting-item__label">${i.label}</span>
                  ${i.value ? `<span class="setting-item__value">${i.value}</span>` : ''}
                </div>`,
              )
              .join('')}
          </div>`,
        )
        .join('')}
      <div class="empty">当前为设置页骨架，分组与顺序对齐上游；具体项将在阶段 3 接入持久化。</div>
    </div>`;
}

export function bindSettings(
  root: HTMLElement,
  handlers: { onImport?: () => void; onTheme?: () => void } = {},
) {
  root.querySelector('[data-import]')?.addEventListener('click', () => handlers.onImport?.());
  root.querySelector('[data-theme-toggle]')?.addEventListener('click', () => handlers.onTheme?.());
}
