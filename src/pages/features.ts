import {
  netdiskQr, netdiskPoll, webdavList, parseMagnet, probeRange,
  spiderRuntimes, spiderShellInfo, syncCreate, syncJoin, syncCommand, syncList,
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

      <div class="panel setting-group">
        <div class="panel__title">蜘蛛运行时</div>
        <div class="setting-item" data-feature="spider"><span class="setting-item__label">运行时状态与加固壳</span><span class="setting-item__value">›</span></div>
        <div class="setting-item" data-feature="epg"><span class="setting-item__label">EPG 节目单</span><span class="setting-item__value">›</span></div>
      </div>

      <div class="panel">
        <div class="panel__title">一起看</div>
        <div class="setting-item" data-feature="syncplay"><span class="setting-item__label">Syncplay 房间</span><span class="setting-item__value">›</span></div>
      </div>
      <div class="empty">网盘/WebDAV/BT/蜘蛛引擎需由使用者自行提供接口与凭据；本项目不内置任何服务或影视源。</div>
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

async function spiderDialog() {
  const el = dialog('蜘蛛运行时', `<div id="sp-result">检测中…</div>
    <div class="dialog__actions"><button class="btn-primary" data-close>关闭</button></div>`);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  const result = el.querySelector<HTMLElement>('#sp-result')!;
  try {
    const runtimes = await spiderRuntimes();
    const shell = await spiderShellInfo();
    result.innerHTML = `
      ${runtimes.map((r) => `
        <div class="setting-item">
          <span class="setting-item__label">${esc(r.name)}<small>${esc(r.note)}</small></span>
          <span class="setting-item__value" style="color:${r.available ? 'var(--accent)' : 'var(--text-faint)'}">${r.available ? '可用' : '不可用'}</span>
        </div>`).join('')}
      <div class="panel__title" style="margin-top:12px">加固壳 JAR</div>
      <div style="font-size:11px;color:var(--text-faint);line-height:1.6">
        ${shell.present ? `已放置（${(shell.size / 1024).toFixed(0)} KB）${shell.mainClass ? ` · 入口 ${esc(shell.mainClass)}` : ''}` : '未放置 shell-real.jar'}
      </div>
      <p style="font-size:11px;color:var(--text-faint)">放入路径：${esc(shell.path)}。本项目不内置加固壳与脚本引擎。</p>`;
  } catch (e) { result.textContent = `检测失败：${String(e)}`; }
}

function epgDialog() {
  const el = dialog('EPG 节目单', `
    <p>填写 XMLTV 格式的 EPG 地址（http/https）或直接粘贴 XML 内容。</p>
    <input id="epg-url" class="dialog-input" placeholder="https://…/epg.xml" />
    <input id="epg-channel" class="dialog-input" placeholder="频道过滤关键字（可选）" style="margin-top:8px" />
    <div id="epg-result" style="margin-top:14px;max-height:300px;overflow:auto;font-size:12px"></div>
    <div class="dialog__actions"><button class="btn-ghost" data-close>关闭</button><button class="btn-primary" data-go>加载</button></div>
  `);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  el.querySelector('[data-go]')?.addEventListener('click', async () => {
    const url = el.querySelector<HTMLInputElement>('#epg-url')!.value.trim();
    const channel = el.querySelector<HTMLInputElement>('#epg-channel')!.value.trim();
    const result = el.querySelector<HTMLElement>('#epg-result')!;
    if (!url) { result.textContent = '请填写地址'; return; }
    result.textContent = '加载中…';
    try {
      const list = url.startsWith('<') ? [] : await (await import('../api')).epgFetch(url, channel || undefined);
      result.innerHTML = list.length
        ? list.slice(0, 100).map((p) => `
            <div class="list-row" style="padding:8px 10px">
              <div class="list-row__body">
                <div class="list-row__title">${esc(p.title)}</div>
                <div class="list-row__sub">${esc(p.start)} - ${esc(p.stop)} · ${esc(p.channel)}</div>
              </div>
            </div>`).join('')
        : '<div class="empty">没有节目数据（XMLTV 需可访问）</div>';
    } catch (e) { result.textContent = `失败：${String(e)}`; }
  });
}

async function syncplayDialog() {
  const el = dialog('Syncplay 一起看', `<div id="sp-result">加载中…</div>
    <div class="dialog__actions"><button class="btn-ghost" data-close>关闭</button></div>`);
  el.querySelector('[data-close]')?.addEventListener('click', () => el.remove());
  const result = el.querySelector<HTMLElement>('#sp-result')!;
  const render = async () => {
    const rooms = await syncList();
    result.innerHTML = `
      <div class="setting-item"><span class="setting-item__label">我的昵称</span></div>
      <input id="sp-user" class="dialog-input" value="观众" />
      <div class="setting-item" style="margin-top:10px"><span class="setting-item__label">创建房间</span></div>
      <input id="sp-name" class="dialog-input" placeholder="房间名" />
      <div class="dialog__actions"><button class="btn-primary" data-create>创建</button></div>
      <div class="panel__title" style="margin-top:14px">房间列表</div>
      ${rooms.length ? rooms.map((r) => `
        <div class="list-row" data-room="${esc(r.id)}">
          <div class="list-row__body"><div class="list-row__title">${esc(r.name)}</div><div class="list-row__sub">${r.members.length} 人 · ${r.playing ? '播放中' : '暂停'} · ${r.position.toFixed(0)}s</div></div>
        </div>`).join('') : '<div class="empty">暂无房间</div>'}
    `;
    result.querySelector('[data-create]')?.addEventListener('click', async () => {
      const name = result.querySelector<HTMLInputElement>('#sp-name')!.value.trim();
      const user = result.querySelector<HTMLInputElement>('#sp-user')!.value.trim() || '观众';
      if (!name) return;
      await syncCreate(name, '', user);
      await render();
    });
    result.querySelectorAll<HTMLElement>('[data-room]').forEach((row) => {
      row.addEventListener('click', async () => {
        const user = result.querySelector<HTMLInputElement>('#sp-user')!.value.trim() || '观众';
        const room = await syncJoin(row.dataset.room!, user);
        await syncCommand(room.id, 'play', 0, user);
        await render();
      });
    });
  };
  try { await render(); } catch (e) { result.textContent = `失败：${String(e)}`; }
}

export function bindFeatures(root: HTMLElement, handlers: FeatureHandlers = {}) {
  root.querySelectorAll<HTMLElement>('[data-feature]').forEach((el) => {
    el.addEventListener('click', () => {
      switch (el.dataset.feature) {
        case 'netdisk': netdiskDialog(); break;
        case 'webdav': webdavDialog(handlers); break;
        case 'bt': btDialog(); break;
        case 'relay': relayDialog(); break;
        case 'spider': void spiderDialog(); break;
        case 'epg': epgDialog(); break;
        case 'syncplay': void syncplayDialog(); break;
      }
    });
  });
}
