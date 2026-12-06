import { icons } from '../components/icons';

export function renderSearch(): string {
  return `
    <div class="page" id="page-search">
      <div class="topbar"><div class="topbar__brand">搜索</div></div>
      <div class="search-bar">
        ${icons.search}
        <input id="search-input" type="search" placeholder="输入片名，多源并发搜索" autocomplete="off" />
      </div>
      <div class="empty">输入关键词开始聚合搜索。<br/>搜索结果会按名称与年份去重并标注来源。</div>
    </div>`;
}

export function bindSearch(root: HTMLElement) {
  const input = root.querySelector<HTMLInputElement>('#search-input');
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      const host = root.querySelector('.empty');
      if (host) host.textContent = `「${input.value.trim()}」的聚合搜索将在站点引擎接入后可用。`;
    }
  });
}
