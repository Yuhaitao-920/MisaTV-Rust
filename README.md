# MisaTV-Rust

用 **Rust + Tauri 2 + libmpv** 对 [yagami-hue/MisaTV](https://github.com/yagami-hue/MisaTV) 全功能版 Android 客户端做逐模块复刻。

> 目标：界面与功能尽可能与上游一致；不内置任何影视源、解析接口或直播源。

## 当前状态

**六个阶段功能已全部落地，每阶段均由 CI 产出已签名 APK。** 涵盖：Tauri 2 + Rust 骨架、六 Tab 界面与深浅色主题、订阅导入（JSON/XML）、CMS 列表与聚合搜索、详情/选集、收藏/历史/搜索历史/备份、设置持久化、libmpv 播放（弹幕/字幕/音轨/手势/进度记忆/自动连播）、本机中继（UA/Referer/Cookie、m3u8 改写、去广告）、网盘扫码登录（阿里云盘应用内真扫码 + 8 家服务商 Cookie 导入 + 夸克/UC 免转存取链）、WebDAV、BT 磁力解析、JS/Python/JAR/Node 蜘蛛运行时框架、加固壳加载契约、Syncplay 房间与 XMLTV EPG 解析。

需真机验证或使用者自备资源的部分见 [迁移计划](docs/MIGRATION_PLAN.md) 的「完成度说明」：libmpv 真机播放、外部脚本引擎与加固壳 JAR、网盘/WebDAV 凭据等。本项目不内置任何影视源、脚本引擎或第三方服务。

## 技术选型

| 层 | 方案 |
| --- | --- |
| 后端 | Rust 2021 / Tauri 2 |
| 前端 | TypeScript + Vite（无重型 UI 框架，贴近上游自绘组件） |
| 播放 | libmpv（arm64 预编译 AAR，经 Tauri Android 插件桥接） |
| 本地存储 | Rust 侧 `serde_json` 文件存储（对齐上游 `shared_preferences` 的键名） |
| 构建 | GitHub Actions 云端出 APK |

## 视觉基准

取自上游 `lib/core/theme/app_theme.dart` 与全功能版 Android 截图：

- 深色背景 `#0F130D`，卡片 `#1A2118`，对话框 `#1A2118`，底栏玻璃面板
- 默认主题种子色为浅绿色系（上游 5 种主题色可切换）
- 圆角：卡片 22px、对话框 26px、底部抽屉 28px、输入框/Chip 18px/胶囊
- 底部导航 6 项：首页 / 搜索 / 直播 / 追片 / 功能 / 设置
- 标题字体 MiSans，正文 fallback 到系统 CJK 字体

## 本地开发

```bash
npm install
npm run dev          # 前端预览
npm run tauri dev    # Tauri 桌面调试（Android 桥接仅在 APK 中生效）
```

Android 构建由 CI 完成：

```bash
npm run tauri android init
npm run tauri android build --apk
```

## 许可与致谢

代码采用 **GPL-3.0**，与上游一致，见 [LICENSE](LICENSE)。

本项目是上游 MisaTV 的衍生实现，界面视觉与功能边界参考：

- [yagami-hue/MisaTV](https://github.com/yagami-hue/MisaTV)（上游，GPL-3.0）
- [yagami-hue/Win-box](https://github.com/yagami-hue/Win-box)
- [mpv-android](https://github.com/mpv-android/mpv-android) / [sbenmeddour/libmpv-android](https://github.com/sbenmeddour/libmpv-android)
- [Kazumi](https://github.com/Predidit/Kazumi)（界面视觉参考）

上游应用图标不适用 GPL，本项目不复制该图标。第三方组件许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 免责声明

本项目与上游一样，只是通用播放器外壳：不提供、不存储、不分发任何音视频内容，不内置任何影视源。所有订阅源、直播源与凭据由使用者自行提供，其合法性与使用后果由使用者自行承担。
