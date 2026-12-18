import { defineConfig } from "wxt";
export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  manifest: {
    name: "BiliHuman",
    description: "本地检查 B 站页面数据可用性，仅展示统计。",
  },
});
