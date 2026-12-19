import { defineConfig } from "wxt";
export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  manifest: {
    name: "BiliHuman · B站含人量检测器",
    icons: { 128: "mascot.png" },
    permissions: ["storage", "alarms"],

    host_permissions: ["https://api.bilibili.com/*"],
    description:
      "本地标记或折叠 B 站评论与视频，支持 UID 名单和可选公开资料查询。",
  },
});
