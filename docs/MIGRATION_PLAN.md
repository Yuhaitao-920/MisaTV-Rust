# 从 Dart/Flutter 到 Rust/Tauri 的迁移计划

上游 MisaTV 的 `lib/` 目录按职责分层。本文件把它逐块映射到本仓库的目标模块，并按依赖顺序给出阶段划分。

## 总原则

1. **先立骨架，再搬行为**：每个阶段都要能编译、能在 CI 出 APK。
2. **数据键兼容**：上游 `shared_preferences` 的键名原样保留在 Rust 存储层，便于导入旧备份。
3. **UI 以截图与 `app_theme.dart` 为准**：颜色、圆角、字号、间距先从主题文件抽取成 CSS 变量，再逐页对齐。
4. **播放器独立成插件**：libmpv 通过 Tauri Android 插件暴露，Rust 侧只发命令，不直接持有 JNI 对象。
5. **GPL-3.0 传染性**：迁移的代码保持 GPL-3.0，并标注上游来源。

## 模块映射

| 上游 Dart 模块 | 目标 Rust / 前端模块 | 说明 |
| --- | --- | --- |
| `lib/core/theme/app_theme.dart` | `src/styles.css` + `src/theme.ts` | 颜色、圆角、字体、组件主题变量 |
| `lib/core/net/*` | `src-tauri/src/net/` | reqwest + DoH + 本机中继桥 |
| `lib/core/logging/*` | `src-tauri/src/logging.rs` | 文件日志，对齐上游日志格式 |
| `lib/models/*` | `src-tauri/src/models.rs` | serde 结构体：影片、线路、直播、配置 |
| `lib/state/app_state.dart` | `src-tauri/src/state.rs` + `src/store.ts` | 单一 AppState + 前端增量同步 |
| `lib/services/config*` | `src-tauri/src/services/config.rs` | 订阅 JSON 解析、字段编辑、墓碑 |
| `lib/services/cms*` | `src-tauri/src/services/cms.rs` | XML/JSON CMS，type 0/1/4 |
| `lib/services/search*` | `src-tauri/src/services/search.rs` | 多源并发聚合、去重 |
| `lib/services/play*` | `src-tauri/src/services/play.rs` | 播放解析、线路选择、进度记忆 |
| `lib/services/js/py/jar/node*` | `src-tauri/src/services/spider/` | 各类蜘蛛运行时，最重的部分 |
| `lib/services/relay*` | `src-tauri/src/services/relay.rs` | `127.0.0.1:9978` 本机中继 |
| `lib/services/netdisk*` | `src-tauri/src/services/netdisk.rs` | 网盘扫码登录与取流 |
| `lib/services/danmaku*` | `src-tauri/src/services/danmaku.rs` | 弹幕接口与渲染数据 |
| `lib/services/live*` | `src-tauri/src/services/live.rs` | 直播订阅、分组、EPG |
| `lib/services/bt*` | `src-tauri/src/services/bt.rs` | BT Range 取流 |
| `lib/services/sync*` | `src-tauri/src/services/sync.rs` | Syncplay 一起看 |
| `lib/ui/shell/app_shell.dart` | `src/main.ts` + `src/components/nav.ts` | 六 Tab 壳层、EULA 对话框 |
| `lib/ui/pages/home_page.dart` | `src/pages/home.ts` | 站点选择、分类、海报流 |
| `lib/ui/pages/search_page.dart` | `src/pages/search.ts` | 聚合搜索 |
| `lib/ui/pages/detail_page.dart` | `src/pages/detail.ts` | 详情、选集、演职员 |
| `lib/ui/pages/player_page.dart` | `src/pages/player.ts` + mpv 插件 | 播放器与悬浮控制层 |
| `lib/ui/pages/live_page.dart` | `src/pages/live.ts` | 直播列表 |
| `lib/ui/pages/history_page.dart` / `favorites_page.dart` | `src/pages/library.ts` | 追片页两个分页 |
| `lib/ui/pages/features_page.dart` | `src/pages/features.ts` | 过滤 / 一起看 / 流转 |
| `lib/ui/pages/settings_page.dart` | `src/pages/settings.ts` | 分组折叠设置 |
| `lib/ui/pages/video_downloads_page.dart` | `src/pages/downloads.ts` | 下载管理 |

## 阶段划分

### 阶段 0：工程基座

- [x] Tauri 2 工程骨架
- [x] 主题变量与六 Tab 壳层
- [x] GitHub Actions APK 构建
- [x] Android libmpv 插件骨架（命令与 Surface 挂载已写，待真机验证）

### 阶段 1：播放闭环（部分完成）

- [x] libmpv SurfaceView 挂载、loadfile、play/pause/seek/rate 命令
- [x] 播放器悬浮控制层与进度条骨架
- [x] 线路与选集数据结构（从 `vod_play_url` 解析）
- [ ] 全屏、手势、进度上报、多音轨、画面比例
- [ ] 进度记忆 / 自动连播

### 阶段 2：站点与浏览（部分完成）

- [x] 订阅导入（URL / 粘贴 TVBox JSON）
- [x] CMS type 1/4 JSON 列表与搜索
- [x] 首页分类、分页骨架
- [x] 详情页从站点数据渲染
- [x] 多源并发搜索与去重
- [ ] CMS type 0 XML
- [ ] 筛选、豆瓣元数据补全、线路切换

### 阶段 3：本地数据（部分完成）

- [x] 收藏 / 观看历史（Rust 持久化）
- [x] 深浅色主题切换
- [ ] 搜索历史
- [ ] 备份导出导入
- [ ] 设置页全部项接入持久化

### 阶段 3.5：本机中继（部分完成）

- [x] `127.0.0.1:9978` UA / Referer / Cookie 注入
- [ ] m3u8 分片与密钥递归改写
- [ ] 去广告、网盘直链、WebDAV、BT Range

### 阶段 4：增强能力

- [ ] 本机中继（UA/Referer/Cookie、m3u8 改写）
- [ ] 弹幕、外挂字幕
- [ ] 网盘扫码登录
- [ ] 直播 / EPG
- [ ] WebDAV
- [ ] BT 边下边播
- [ ] Syncplay 一起看
- [ ] JS / Python / JAR / Node 蜘蛛运行时

验收：逐项与上游对照测试。这一阶段工作量最大，预计需要多轮迭代。

## 已知不可直接搬的部分

- Flutter 桌面窗口细节（标题栏、托盘、老板键）不属于 Android 目标。
- `assets/jvm/shell-real/*.jar` 与 `assets/aria2/aria2c.exe` 上游不入库，本项目同样不包含。
- 上游图标是同人作品且不随 GPL 授权，本项目不使用。
