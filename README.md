# BiliHuman · B 站含人量检测器

**V0.0.1 技术验证版** 用于检查 B 站网页版的数据覆盖率。只展示计数，暂不推断用户身份、打分或折叠内容。详见 [实测记录](VALIDATION.md)。

## 本地验收

1. 将构建好的 ZIP 解压到固定目录，或直接使用项目下的 `.output/chrome-mv3`。
2. 在 Edge 的 `edge://extensions` 或 Chrome 的 `chrome://extensions` 打开开发者模式，选择「加载已解压的扩展程序」，选中包含 manifest.json 的目录。
3. 刷新 B 站页面。在[官方视频](https://www.bilibili.com/video/BV19KCEzAEcv/)滚动到评论区，打开 BiliHuman。分别查看一级评论和楼中楼的 UID 计数。分子为可读 UID 的组件数，分母为检出的组件总数，同一人可重复计数。
4. 在首页向下滚动后重新打开弹窗。比较前后视频作者计数，再检查搜索和个人空间。数字受登录状态、懒加载和页面版本影响。
5. 从扩展管理页移除即可卸载。无需 API Key 或账号授权。

## 数据边界

- 仅匹配 B 站 www、search、space、message 四个 HTTPS 子域。扩展本身不请求接口、不写入存储、不读取私信正文，也不改变页面显示。
- 打开弹窗时立即扫描，随后每 2.5 秒刷新一次。关闭后停止定时扫描。每次按当前 URL 和 DOM 重新计算，不累计历史。
- MAIN 脚本遍历开放的 Shadow DOM，隔离脚本只接收固定字段的有界整数。页面可伪造事件，计数仅供调试，不能作为账号处置依据。
- 空间 UID 来自地址栏。视频链接按路径去重，可能包括合集等其他人的视频。消息候选取自行属性或空间链接，尚待登录态核实。

## 开发与复现

使用 Node.js 24、pnpm 11、WXT、Vue 3 和 TypeScript。浏览器测试默认使用已安装的 Edge，临时配置与日常浏览器隔离。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm e2e
pnpm live
pnpm zip
```

e2e 拦截页面请求并使用合成数据。live 会联网访问 B 站公开页面并输出观察值，退出码只表示脚本运行情况。另可运行 `node tests/inspect.mjs` 检查组件名及字段名。构建产物位于 .output。

项目独立实现，参考了 [dafeiyu-cleaner](https://github.com/liyupi/dafeiyu-cleaner) 的评论组件研究。当前为内部验收版本，公开发布与许可证安排留待正式开源阶段。
