export function renderLive(): string {
  return `
    <div class="page" id="page-live">
      <div class="topbar"><div class="topbar__brand">直播</div></div>
      <div class="empty">尚未导入直播订阅。<br/>支持 TXT / M3U / JSON 与 type=3 直播蜘蛛。</div>
    </div>`;
}
