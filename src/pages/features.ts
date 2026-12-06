import {
  netdiskQr, netdiskPoll, webdavList, parseMagnet, probeRange,
  type QrSession, type WebDavEntry, defaultSettings, type AppSettings,
} from '../api';

export interface FeatureHandlers {
  onSettings?: (key: keyof AppSettings, value: boolean) => void;
  settings?: AppSettings;
  onOpenUrl?: (url: string, title: string) => void;
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function renderFeatures(handlers: FeatureHandlers = {}): string {
  const s = handlers.settings ?? defaultSettings;
  return `
    <div class="page" id="page-features">
      <div class="topbar"><div class="topbar__brand">功能</div></div>
      <div class="panel setting-group">
        <div class="panel__title">通用</div>
        <div class="setting-item"><span class="setting-item__label">内容过滤（R18 屏蔽）</span><span class="switch is-on"></span></div>
        <div class="setting-item"><span class="setting-item__label">允许外部播放器</span><span class="switch"></span></div>
        <div class="setting-item"><span class="setting-item__label">接收设备流转</span><span class="switch"></span></div>
      </div>

      <div class="panel setting-group">
        <div class="panel__title">网盘</div>
        <div class="setting-item" data-feature="netdisk"><span class="setting-item__label">扫码登录 / 取流</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-feature="webdav"><span class="setting-item__label">WebDAV 浏览</span><span class="setting-item__value">›</span></div>
      </div>

      <div class="panel setting-group">
        <div class="panel__title">下载与取流</div>
        <div class="setting-item" data-feature="bt"><span class="setting-item__label">BT 磁力解析 / Range 探测</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-feature="relay"><span class="setting-item__label">本机中继说明</span><span class="setting-item__value">›</span></div>
      </div>

      <div class="panel">
        <div class="panel__title">一起看</div>
        <div class="setting-item" data-feature="syncplay"><span class="setting-item__label">Syncplay 房间</span><span class="setting-item__value">待接入 ›</span></div>
      </div>
      <div class="empty">网盘/WebDAV/BT 需由使用者自行提供接口与凭据；本项目不内置任何服务。</div>
    </div>`;
}

function dialog(title: string, body: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `<div class="dialog"><h2>${title}</h2>${body}</div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target === el) el.remove(); });
  return el;
}

function netdiskDialog() {
  const el = dialog('网盘扫码登录', `
    <p>填写你自己的二维码接口与轮询接口（本项目不内置任何网盘服务）。</p>
    <div class="setting-item"><span class="setting-item__label">服务商</span></div>
    <input id="nd-provider" class="dialog-input" placeholder="例如：my-netdisk" value="custom" />
    <div class="setting-item"><span class="setting-item__label">二维码接口</span></div>
    <input id="nd-qr" class="dialog-input" placeholder="https://…/qr" />
    <div class="setting-item"><span class="setting-item__label">轮询接口</span></div>
    <input id="nd-poll" class="dialog-input" placeholder="https://…/poll" />
    <div id="nd-result" style="margin-top:14px"></div>
    <div class="dialog__actions"><button class="btn-ghost" data-close>关闭</button><button class="btn-primary" data-go>获取二维码</button></div>
  `);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  el.querySelector('[data-go]')?.addEventListener('click', async () => {
    const provider = el.querySelector<HTMLInputElement>('#nd-provider')!.value || 'custom';
    const qrEndpoint = el.querySelector<HTMLInputElement>('#nd-qr')!.value.trim();
    const pollEndpoint = el.querySelector<HTMLInputElement>('#nd-poll')!.value.trim();
    const result = el.querySelector<HTMLElement>('#nd-result')!;
    if (!qrEndpoint) { result.textContent = '请填写二维码接口'; return; }
    result.textContent = '获取中…';
    try {
      const config = { provider, qrEndpoint, pollEndpoint, userAgent: 'Mozilla/5.0' };
      const session: QrSession = await netdiskQr(config);
      result.innerHTML = `<div style="text-align:center"><img src="${esc(session.qrDataUrl)}" style="width:180px;height:180px;background:#fff;border-radius:12px" alt="二维码"><div style="font-size:11px;color:var(--text-faint);margin-top:8px">有效期 ${session.expiresIn}s</div></div>`;
      if (pollEndpoint) {
        const timer = window.setInterval(async () => {
          try {
            const st = await netdiskPoll(config, session.state);
            if (st.status === 'confirmed' || st.status === 'scanned') {
              clearInterval(timer);
              result.innerHTML += `<div style="margin-top:10px;font-size:12px">状态：${esc(String(st.status))}${st.cookie ? '<br/>已获取 Cookie' : ''}</div>`;
            }
          } catch { /* 忽略轮询错误 */ }
        }, 2000);
        window.setTimeout(() => clearInterval(timer), session.expiresIn * 1000);
      }
    } catch (e) {
      result.textContent = `失败：${String(e)}`;
    }
  });
}

function webdavDialog(handlers: FeatureHandlers) {
  const el = dialog('WebDAV 浏览', `
    <p>填写你自己的 WebDAV 地址与凭据。</p>
    <input id="wd-url" class="dialog-input" placeholder="https://dav.example.com/remote.php/dav/files/user" />
    <div style="display:flex;gap:8px;margin-top:8px">
      <input id="wd-user" class="dialog-input" placeholder="用户名" style="flex:1" />
      <input id="wd-pass" class="dialog-input" placeholder="密码" type="password" style="flex:1" />
    </div>
    <input id="wd-path" class="dialog-input" placeholder="目录路径（留空为根）" style="margin-top:8px" />
    <div id="wd-result" style="margin-top:14px;max-height:280px;overflow:auto"></div>
    <div class="dialog__actions"><button class="btn-ghost" data-close>关闭</button><button class="btn-primary" data-go>列出</button></div>
  `);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  el.querySelector('[data-go]')?.addEventListener('click', async () => {
    const url = el.querySelector<HTMLInputElement>('#wd-url')!.value.trim();
    const username = el.querySelector<HTMLInputElement>('#wd-user')!.value;
    const password = el.querySelector<HTMLInputElement>('#wd-pass')!.value;
    const path = el.querySelector<HTMLInputElement>('#wd-path')!.value.trim();
    const result = el.querySelector<HTMLElement>('#wd-result')!;
    if (!url) { result.textContent = '请填写地址'; return; }
    result.textContent = '连接中…';
    try {
      const entries: WebDavEntry[] = await webdavList({ url, username, password }, path || undefined);
      result.innerHTML = entries.length
        ? entries.map((e) => `
            <div class="list-row" data-href="${esc(e.href)}" data-name="${esc(e.name)}" data-dir="${e.isDir}">
              <div class="list-row__thumb">${e.isDir ? '📁' : '🎬'}</div>
              <div class="list-row__body"><div class="list-row__title">${esc(e.name)}</div><div class="list-row__sub">${e.isDir ? '目录' : formatSize(e.size)}</div></div>
            </div>`).join('')
        : '<div class="empty">目录为空</div>';
      result.querySelectorAll<HTMLElement>('[data-href]').forEach((row) => {
        row.addEventListener('click', () => {
          if (row.dataset.dir === 'true') {
            const input = el.querySelector<HTMLInputElement>('#wd-path')!;
            input.value = decodeURIComponent(row.dataset.href!).split('/').filter(Boolean).slice(-2).join('/');
            el.querySelector('[data-go]')?.dispatchEvent(new Event('click'));
          } else if (handlers.onOpenUrl) {
            handlers.onOpenUrl(row.dataset.href!, row.dataset.name!);
            el.remove();
          }
        });
      });
    } catch (e) { result.textContent = `失败：${String(e)}`; }
  });
}

function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function btDialog() {
  const el = dialog('BT 磁力解析', `
    <p>粘贴 magnet 链接或直链，解析信息并探测是否支持 Range（边下边播）。</p>
    <input id="bt-uri" class="dialog-input" placeholder="magnet:?xt=urn:btih:… 或 http://…" />
    <div id="bt-result" style="margin-top:14px;font-size:12px"></div>
    <div class="dialog__actions"><button class="btn-ghost" data-close>关闭</button><button class="btn-primary" data-go>解析</button></div>
  `);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  el.querySelector('[data-go]')?.addEventListener('click', async () => {
    const uri = el.querySelector<HTMLInputElement>('#bt-uri')!.value.trim();
    const result = el.querySelector<HTMLElement>('#bt-result')!;
    if (!uri) return;
    result.textContent = '解析中…';
    try {
      if (uri.startsWith('magnet:')) {
        const info = await parseMagnet(uri);
        result.innerHTML = `<b>HASH：</b>${esc(info.infoHash ?? '未知')}<br/><b>名称：</b>${esc(info.displayName ?? '未知')}<br/><b>Tracker：</b>${info.trackers.length} 个`;
      } else {
        const st = await probeRange(uri);
        result.innerHTML = `<b>支持 Range：</b>${st.supportsRange ? '是（可边下边播）' : '否'}<br/><b>地址：</b>${esc(st.url)}`;
      }
    } catch (e) { result.textContent = `失败：${String(e)}`; }
  });
}

function relayDialog() {
  dialog('本机中继说明', `
    <p>播放器通过 <code>http://127.0.0.1:9978/?url=…</code> 代理取流，为请求注入 UA / Referer / Cookie。</p>
    <p>参数：<code>ua</code>、<code>referer</code>、<code>cookie</code>、<code>m3u8=1</code>（递归改写分片与密钥）、<code>noad=1</code>（过滤广告段）。</p>
    <p>中继仅在本机监听，不对外暴露。</p>
    <div class="dialog__actions"><button class="btn-primary" data-close>知道了</button></div>
  `).querySelector('[data-close]')?.addEventListener('click', (e) => (e.target as HTMLElement).closest('.overlay')?.remove());
}

export function bindFeatures(root: HTMLElement, handlers: FeatureHandlers = {}) {
  root.querySelectorAll<HTMLElement>('[data-feature]').forEach((el) => {
    el.addEventListener('click', () => {
      switch (el.dataset.feature) {
        case 'netdisk': netdiskDialog(); break;
        case 'webdav': webdavDialog(handlers); break;
        case 'bt': btDialog(); break;
        case 'relay': relayDialog(); break;
        case 'syncplay': break;
      }
    });
  });
}
