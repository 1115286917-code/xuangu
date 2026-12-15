# 选股鱼 · 独立网页版

由 `~/apps/xuangu`（Fish Pocket Mini App）导出的纯静态网页，不需要后端，不需要构建。

## 部署（任选一种静态托管）

1. **GitHub Pages**：把本文件夹里的全部文件推到仓库，Settings → Pages → Deploy from a branch 选 main / root。
2. **Netlify Drop**：打开 https://app.netlify.com/drop ，把整个文件夹（或 xuangu-web.zip 解压后）拖进去，得到网址。
3. **Cloudflare Pages**：上传这个文件夹，得到 https://xxx.pages.dev 网址。

部署后用 iPhone **Safari** 打开网址 → 分享 → **添加到主屏幕**，桌面会出现「选股鱼」图标，点开是全屏的，和 App 一样。

## 更新数据

选股鱼的数据是收盘快照（`snapshot.js` 约 0.78MB，K线在 `klines/` 按需加载）。每天 16:10 定时任务会自动更新并推送；手动更新时运行：

```
bash ~/.dsh/bot/workspace/close_update_xuangu.sh
```

重新生成 `snapshot.js`，然后重新上传/推送即可。页面里的实时价、量比、分时均价是打开时直接向腾讯行情（qt.gtimg.cn）请求的，会自己跳动。

## 文件

- index.html / main.js / App.js / style.css — 页面
- snapshot.js — 基础快照数据（3050 只的均线/位置/形态分/避雷标签）
- version.json / meta.js — 构建版本号，页面打开时自动检查新数据并提示更新
- klines/k0.json…k47.json — 每只股票的近60日K线（每 64 只一包），点开详情时才加载
- vendor/ — React 18.3.1 运行时（与 Fish Pocket 内置的一致）
- icons/ — 应用图标
- manifest.webmanifest / sw.js — PWA（添加到主屏幕 + 离线缓存）
