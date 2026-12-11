# MusePlayer（MUSE）

用 **uni-app（Vue 3）** 写的安卓音乐 / 阅读 / 影视三合一 App，HBuilderX 可直接运行、云打包成 APK。

三屏结构：

| 屏 | 内容 |
|---|---|
| 第一屏 · 音乐站 | 六源聚合搜索（网易云 / QQ / 酷狗 / 酷我 / 咪咕 / JOOX）+ 本地音乐；播放队列 / 最近播放 / 收藏 / 自建歌单 / 下载 / 歌词 / 定时关闭 / 倍速 |
| 第二屏 · 看书 | 书架、全盘扫描导入 txt·md·epub、目录跳章、四种翻页、字号 / 背景 / 间距 / 夜间 |
| 第三屏 · 影视 | 多源点播 + 中文直播（央视卫视 / 地方台 / 港澳台 / 海外中文，200+ 频道，多渠道自动切换） |

## 安装包

最新版：`release/Muse音乐_2.0.0.apk`（Android，包名 `com.muse.player`）

## 本地运行

1. HBuilderX 打开本目录
2. `运行 → 运行到浏览器` 看界面，或 `运行 → 运行到手机或模拟器 → Android App 基座` 真机调试
3. 打包：`发行 → 原生 App-云打包`，平台选 Android，使用自己的签名证书

> 仓库不含签名文件与任何口令，打包前请自备 keystore 并在 HBuilderX 里配置。

## 目录结构

```
MusePlayer/
├─ pages/
│  ├─ index/index.vue        三屏容器：音乐站 / 看书 / 影视
│  ├─ player/player.vue      播放页（黑胶唱片、歌词、队列、倍速、定时）
│  ├─ playlist/playlist.vue  歌单详情
│  ├─ reader/reader.vue      阅读页
│  ├─ tv/                    影视点播与直播页
│  └─ mine/mine.vue          我的：本地音乐、收藏、历史、歌单、设置
├─ store/player.js           播放内核（单一 audio 实例 + 全局状态 + 持久化）
├─ utils/
│  ├─ musicSquare.js         六源搜索 / 详情 / 播放地址解析 / 歌词
│  ├─ localMusic.js          本地音乐扫描与导入
│  ├─ books.js / epub.js     书架、扫描、EPUB 解析
│  ├─ tv/                    影视源与直播频道表
│  └─ lrc.js                 LRC 解析与生成
├─ hybrid/html/              播放器 WebView（HLS）与网络安全脚本
├─ nativeResources/          安卓原生资源（网络安全配置等）
├─ static/                   封面与演示音频
├─ pages.json / manifest.json
└─ README.md
```

## 实现要点

- **播放内核**：`innerAudioContext` 单实例，切歌 / 队列 / 模式 / 进度 / 歌词状态统一在 `store/player.js`，跨页共享。
- **在线音源**：各平台公开聚合接口，按「能否返回完整音频」做校验（拒绝 30 秒试听片段），失败自动换源或跳下一首。
- **歌词**：优先平台歌词接口，缺失时按歌名 + 歌手跨源兜底；支持 LRC 时间轴滚动与点击跳转。
- **直播**：HLS 走 WebView 播放，`nativeResources` 里的 network security config 维护可用的 http 主机白名单；单频道多线路，失败自动切换。
- **适配**：状态栏高度运行时判定（webview 已让位则不再重复留白），底部安全区按机型补偿。

## 说明

- 本项目为个人学习与自用，第三方音乐 / 影视 / 直播接口均来自公开网络，内容版权归各平台，请勿用于商业分发。
- 仓库不包含签名证书、keystore、口令或任何私有凭证。
- 部分免费直播源会随时间失效，属源站问题；播放器会自动换线路。

## 版本

- **2.0.0**：修复网易云只播 30 秒试听、酷我无歌词、直播频道大面积失效、顶部状态栏不适配。
- 1.9.x：QQ 音源握手修复、迷你播放条按键修复、MI9 底部安全区、六源扩展（酷狗 / 咪咕）。
- 1.8.x：第一屏改为音乐站；1.7.x：影视屏独立。
