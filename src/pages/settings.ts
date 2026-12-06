import type { AppSettings } from '../api';
import { defaultSettings } from '../api';

export interface SettingsHandlers {
  onImport?: () => void;
  onTheme?: () => void;
  onViewMode?: () => void;
  viewMode?: string;
  onBackupExport?: () => void;
  onBackupImport?: () => void;
  onLogExport?: () => void;
  onSiteCheck?: () => void;
  onTombstone?: () => void;
  onAbout?: () => void;
  onSetting?: (key: keyof AppSettings, value: boolean | string | number) => void;
}

function toggleRow(key: keyof AppSettings, label: string, on: boolean, hint = ''): string {
  return `
    <div class="setting-item setting-item--toggle" data-setting="${key}" data-type="bool">
      <span class="setting-item__label">${label}${hint ? `<small>${hint}</small>` : ''}</span>
      <span class="switch ${on ? 'is-on' : ''}"><span class="switch__knob"></span></span>
    </div>`;
}

function valueRow(key: keyof AppSettings, label: string, value: string): string {
  return `
    <div class="setting-item" data-setting="${key}" data-type="value">
      <span class="setting-item__label">${label}</span>
      <span class="setting-item__value">${value}</span>
    </div>`;
}

export function renderSettings(settings?: AppSettings, theme = 'dark', viewMode = 'phone'): string {
  const s = settings ?? defaultSettings;
  return `
    <div class="page" id="page-settings">
      <div class="page-head">
        <div>
          <div class="page-title">设置</div>
          <div class="page-sub">所有数据都只保存在这台设备上</div>
        </div>
        <button class="btn-ghost" data-action="import">导入源</button>
      </div>

      <div class="panel setting-group">
        <div class="panel__title">订阅</div>
        <div class="setting-item" data-action="import"><span class="setting-item__label">导入 TVBox JSON / 本地包</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-action="site-check"><span class="setting-item__label">站点体检</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-action="tombstone"><span class="setting-item__label">墓碑与本地新增源</span><span class="setting-item__value">›</span></div>
      </div>

      <div class="panel setting-group">
        <div class="panel__title">外观</div>
        <div class="setting-item" data-action="theme"><span class="setting-item__label">主题</span><span class="setting-item__value">${{ light: '浅色', dark: '深色', system: '跟随系统' }[theme] ?? '深色'}</span></div>
        <div class="setting-item" data-action="view-mode"><span class="setting-item__label">界面样式<small>手机界面 / TV 沉浸界面</small></span><span class="setting-item__value">${viewMode === 'immersive' ? 'TV 沉浸' : '手机'} ›</span></div>
        <div class="setting-item" data-action="seed"><span class="setting-item__label">主题色</span><span class="setting-item__value">浅绿 ›</span></div>
        ${toggleRow('immersiveMode', '沉浸观影模式', s.immersiveMode, '播放时隐藏状态栏')}
        ${valueRow('homeColumns', '首页列数', `${s.homeColumns} 列`)}
      </div>

      <div class="panel setting-group">
        <div class="panel__title">播放</div>
        ${valueRow('player', '播放器', s.player)}
        ${toggleRow('progressMemory', '进度记忆', s.progressMemory)}
        ${toggleRow('autoPlay', '自动连播', s.autoPlay)}
        ${valueRow('defaultRate', '默认倍速', `${s.defaultRate.toFixed(2).replace(/0$/, '')}×`)}
        ${valueRow('aspectRatio', '画面比例', s.aspectRatio)}
        ${toggleRow('danmakuEnabled', '弹幕', s.danmakuEnabled)}
        ${valueRow('danmakuSize', '弹幕字号', `${Math.round(s.danmakuSize * 100)}%`)}
        ${valueRow('danmakuOpacity', '弹幕透明度', `${Math.round(s.danmakuOpacity * 100)}%`)}
      </div>

      <div class="panel setting-group">
        <div class="panel__title">数据</div>
        <div class="setting-item" data-action="backup-export"><span class="setting-item__label">备份导出</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-action="backup-import"><span class="setting-item__label">备份导入</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-action="log-export"><span class="setting-item__label">导出运行日志<small>按天保存，自动保留最近 7 天</small></span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-action="about"><span class="setting-item__label">关于与免责声明</span><span class="setting-item__value">›</span></div>
      </div>
      <div class="empty">设置实时保存于本机，重启后保持。</div>
    </div>`;
}

export function bindSettings(root: HTMLElement, handlers: SettingsHandlers = {}) {
  const action = (name: string, fn?: () => void) =>
    root.querySelectorAll(`[data-action="${name}"]`).forEach((el) => el.addEventListener('click', () => fn?.()));
  action('import', handlers.onImport);
  action('site-check', handlers.onSiteCheck);
  action('tombstone', handlers.onTombstone);
  action('theme', handlers.onTheme);
  action('view-mode', handlers.onViewMode);
  action('backup-export', handlers.onBackupExport);
  action('backup-import', handlers.onBackupImport);
  action('log-export', handlers.onLogExport);
  action('about', handlers.onAbout);

  root.querySelectorAll<HTMLElement>('[data-setting]').forEach((row) => {
    row.addEventListener('click', () => {
      const key = row.dataset.setting as keyof AppSettings;
      const type = row.dataset.type;
      if (type === 'bool') {
        const sw = row.querySelector<HTMLElement>('.switch');
        const on = !sw?.classList.contains('is-on');
        sw?.classList.toggle('is-on', on);
        handlers.onSetting?.(key, on);
      } else {
        handlers.onSetting?.(key, '');
      }
    });
  });
}
