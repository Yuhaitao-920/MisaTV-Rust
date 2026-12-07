import { icons } from '../components/icons';
import type { Vod } from '../api';

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface Episode {
  name: string;
  url: string;
}

/** 解析 TVBox play_url：支持 $$$ 分隔的多线路，每条线路内 # 分隔剧集、$ 分隔名称与地址。 */
export function parseLines(vod: Vod | null): Array<{ name: string; episodes: Episode[] }> {
  if (!vod?.playUrl) return [];
  const fromParts = vod.playFrom ? vod.playFrom.split('$$$') : [];
  const urlParts = vod.playUrl.split('$$$');
  return urlParts.map((block, i) => {
    const episodes = block
      .split('#')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const parts = entry.split('$');
        return { name: parts[0] || '播放', url: parts[1] ?? '' };
      });
    return {
      name: (fromParts[i] || (urlParts.length > 1 ? `线路${i + 1}` : '默认')).trim(),
      episodes,
    };
  }).filter((l) => l.episodes.length);
}

/** 兼容旧调用：返回第一条线路的选集。 */
export function parseEpisodes(vod: Vod | null): Episode[] {
  return parseLines(vod)[0]?.episodes ?? [];
}

export function renderDetail(title: string, vod: Vod | null): string {
  const lines = parseLines(vod);
  const episodes = lines[0]?.episodes ?? [];
  const cover = vod?.cover ?? '';
  const tags = [vod?.year, vod?.area, vod?.typeName].filter(Boolean) as string[];
  return `
    <div class="page" id="page-detail">
      <div class="detail-hero">
        <div class="detail-hero__bg" style="${cover ? `background-image:url('${escapeHtml(cover)}')` : ''}"></div>
        <div class="detail-topbar">
          <button class="icon-btn" data-detail-back title="返回">${icons.back}</button>
          <span class="detail-topbar__title">${escapeHtml(title)}</span>
          <span class="detail-topbar__actions">
            <button class="icon-btn" data-share title="分享">${icons.share}</button>
            <button class="icon-btn" data-fav title="收藏">${icons.heart}</button>
            <button class="icon-btn" title="缓存">${icons.download}</button>
          </span>
        </div>
        <div class="detail-hero__inner">
          ${cover ? `<img class="detail-hero__poster" src="${escapeHtml(cover)}" alt="">` : '<div class="detail-hero__poster"></div>'}
          <div style="flex:1;min-width:0">
            <div class="detail-hero__title">${escapeHtml(title)}</div>
            <div class="detail-tags">
              ${tags.map((t) => `<span class="detail-tag">${escapeHtml(t)}</span>`).join('')}
              <span class="detail-tag detail-tag--score">${escapeHtml(vod?.source ?? '本地')}</span>
            </div>
            <div class="detail-desc">${escapeHtml(vod?.content ?? '详情信息由站源与豆瓣元数据补全后显示。')}</div>
            <div class="detail-actions">
              <button class="btn-primary" data-play>${icons.play} 从头播放</button>
              <button class="btn-ghost" data-all-episodes>${icons.list} 全部选集</button>
              <span class="detail-remark">${escapeHtml(vod?.remarks ?? '')}</span>
            </div>
            <div class="detail-actions detail-actions--sub">
              <button class="link-btn" data-actor-search="${escapeHtml(vod?.actor?.split(/[,，/]/)[0]?.trim() ?? '')}">全源搜索</button>
              <button class="link-btn" data-fav>${icons.heart} 收藏</button>
            </div>
          </div>
        </div>
      </div>

      ${
        lines.length
          ? `<div class="panel">
        <div class="panel__title panel__title--row"><span>选集</span><small>${episodes.length} 集 · ${lines.length} 线路 <button class="link-btn" data-all-episodes style="margin-left:8px">全部选集 ›</button></small></div>
        ${
          lines.length > 1
            ? `<div class="chips detail-lines">
            ${lines.map((l, i) => `<button class="chip ${i === 0 ? 'is-active' : ''}" data-line="${i}">${escapeHtml(l.name)}</button>`).join('')}
          </div>`
            : ''
        }
        <div class="episode-grid" id="episode-grid">
          ${episodes
            .map(
              (ep, i) =>
                `<button class="episode ${i === 0 ? 'is-active' : ''}" data-ep="${i}" data-url="${escapeHtml(ep.url)}" title="${escapeHtml(ep.name)}">${i + 1}</button>`,
            )
            .join('')}
        </div>
        <div class="detail-epname" id="detail-epname">${escapeHtml(episodes[0]?.name ?? '')}</div>
      </div>`
          : '<div class="panel"><div class="panel__title">选集</div><div class="empty" style="padding:20px">该源暂无选集，试试换源或搜索同名资源</div></div>'
      }

      ${
        vod?.actor
          ? `<div class="panel">
               <div class="panel__title">演职员 <small class="panel__hint">点击头像或名字全源搜索</small></div>
               <div class="cast-row">
                 ${vod.actor
                   .split(/[,，/]/)
                   .map((name) => name.trim())
                   .filter(Boolean)
                   .slice(0, 16)
                   .map(
                     (name) => `<button class="cast" data-actor="${escapeHtml(name)}">
                       <span class="cast__avatar">${escapeHtml(Array.from(name)[0] ?? '?')}</span>
                       <span class="cast__name">${escapeHtml(name)}</span>
                     </button>`,
                   )
                   .join('')}
               </div>
               ${vod.director ? `<div class="detail-desc">导演：${escapeHtml(vod.director)}</div>` : ''}
             </div>`
          : ''
      }
    </div>`;
}

export function bindDetail(
  root: HTMLElement,
  onPlay: (url: string) => void,
  onBack: () => void,
  onFavorite: () => void,
  vod: Vod | null = null,
) {
  let lines = parseLines(vod);
  let lineIndex = 0;
  let episodes = lines[0]?.episodes ?? [];
  let selectedUrl = episodes[0]?.url ?? '';
  const epGrid = root.querySelector<HTMLElement>('#episode-grid');
  const epName = root.querySelector<HTMLElement>('#detail-epname');

  const renderEpisodes = () => {
    episodes = lines[lineIndex]?.episodes ?? [];
    selectedUrl = episodes[0]?.url ?? '';
    if (epGrid) {
      epGrid.innerHTML = episodes
        .map(
          (ep, i) =>
            `<button class="episode ${i === 0 ? 'is-active' : ''}" data-ep="${i}" data-url="${escapeHtml(ep.url)}" title="${escapeHtml(ep.name)}">${i + 1}</button>`,
        )
        .join('');
      bindEpisodes();
    }
    if (epName) epName.textContent = episodes[0]?.name ?? '';
  };

  const bindEpisodes = () => {
    epGrid?.querySelectorAll<HTMLButtonElement>('[data-ep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        epGrid.querySelectorAll('[data-ep]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        selectedUrl = btn.dataset.url ?? '';
        if (epName) epName.textContent = btn.title;
      });
    });
  };

  root.querySelector<HTMLButtonElement>('[data-play]')?.addEventListener('click', () => onPlay(selectedUrl));
  root.querySelector<HTMLButtonElement>('[data-detail-back]')?.addEventListener('click', onBack);
  root.querySelectorAll<HTMLButtonElement>('[data-fav]').forEach((b) => b.addEventListener('click', onFavorite));

  /** 全部选集弹层：对齐上游 _EpisodeGrid，按 30 集分段 + 线路切换。 */
  const openAllEpisodes = () => {
    const el = document.createElement('div');
    el.className = 'overlay';
    const render = (page: number) => {
      const eps = lines[lineIndex]?.episodes ?? [];
      const pageSize = 30;
      const pages = Math.max(1, Math.ceil(eps.length / pageSize));
      const curPage = Math.min(page, pages - 1);
      const slice = eps.slice(curPage * pageSize, (curPage + 1) * pageSize);
      el.innerHTML = `
        <div class="dialog dialog--wide">
          <h2>全部选集 <small>${eps.length} 集</small></h2>
          ${lines.length > 1 ? `<div class="chips detail-lines">${lines.map((l, i) => `<button class="chip ${i === lineIndex ? 'is-active' : ''}" data-dlg-line="${i}">${escapeHtml(l.name)}</button>`).join('')}</div>` : ''}
          ${pages > 1 ? `<div class="chips">${Array.from({ length: pages }, (_, i) => `<button class="chip ${i === curPage ? 'is-active' : ''}" data-dlg-page="${i}">${i * pageSize + 1}-${Math.min((i + 1) * pageSize, eps.length)}</button>`).join('')}</div>` : ''}
          <div class="episode-grid episode-grid--dialog">
            ${slice.map((ep, i) => {
              const realIdx = curPage * pageSize + i;
              return `<button class="episode ${lines[lineIndex]?.episodes[realIdx]?.url === selectedUrl ? 'is-active' : ''}" data-dlg-ep="${realIdx}" title="${escapeHtml(ep.name)}">${realIdx + 1}</button>`;
            }).join('')}
          </div>
          <div class="dialog__actions"><button class="btn-ghost" data-dlg-close>关闭</button></div>
        </div>`;
      el.querySelector('[data-dlg-close]')?.addEventListener('click', () => el.remove());
      el.querySelectorAll<HTMLButtonElement>('[data-dlg-line]').forEach((b) => b.addEventListener('click', () => {
        lineIndex = Number(b.dataset.dlgLine ?? 0);
        episodes = lines[lineIndex]?.episodes ?? [];
        selectedUrl = episodes[0]?.url ?? '';
        render(0);
      }));
      el.querySelectorAll<HTMLButtonElement>('[data-dlg-page]').forEach((b) => b.addEventListener('click', () => render(Number(b.dataset.dlgPage ?? 0))));
      el.querySelectorAll<HTMLButtonElement>('[data-dlg-ep]').forEach((b) => b.addEventListener('click', () => {
        const idx = Number(b.dataset.dlgEp ?? 0);
        const ep = lines[lineIndex]?.episodes[idx];
        if (!ep) return;
        selectedUrl = ep.url;
        epGrid?.querySelectorAll('[data-ep]').forEach((x) => x.classList.remove('is-active'));
        if (epName) epName.textContent = ep.name;
        el.remove();
        onPlay(selectedUrl);
      }));
    };
    render(0);
    el.addEventListener('click', (e) => { if (e.target === el) el.remove(); });
    document.body.appendChild(el);
  };
  root.querySelectorAll<HTMLButtonElement>('[data-all-episodes]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openAllEpisodes(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-line]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('[data-line]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      lineIndex = Number(btn.dataset.line ?? 0);
      renderEpisodes();
    });
  });
  bindEpisodes();
}
