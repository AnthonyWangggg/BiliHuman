<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { empty } from "../../lib/data";
const s = ref(empty()),
  page = ref(""),
  busy = ref(false),
  time = ref("");
async function refresh() {
  if (busy.value) return;
  busy.value = true;
  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    const report = await browser.tabs.sendMessage(tab!.id!, "inspect");
    if (!report) throw Error();
    s.value = report.stats;
    page.value = report.page;
    time.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  } catch {
    page.value = "";
    time.value = "";
  } finally {
    busy.value = false;
  }
}
let timer: number;
onMounted(() => {
  refresh();
  timer = window.setInterval(refresh, 2500);
});
onUnmounted(() => clearInterval(timer));
const rows = computed(() => {
  const v = s.value;
  switch (page.value) {
    case "视频":
      return [
        ["一级评论 UID", v.rootIds, v.roots],
        ["楼中楼 UID", v.replyIds, v.replies],
        ["非空签名", v.signs],
        ["智能体标识候选", v.badges],
        ["开放 Shadow DOM", v.shadows],
      ];
    case "首页":
    case "搜索":
      return [["视频作者 UID", v.owners, v.cards]];
    case "空间":
      return [
        ["空间 UID", v.profile, 1],
        ["非空签名", v.bio],
        ["视频链接（去重）", v.posts],
        ["智能体标识候选", v.badges],
      ];
    case "消息":
      return [["会话 UID 候选", v.contacts, v.sessions]];
    default:
      return [];
  }
});
</script>
<template>
  <header>
    <svg width="35" height="35" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="13" fill="#0979c6" />
      <path
        d="M7 21Q13 12 22 19Q29 24 33 13Q34 34 16 31Q9 29 7 21"
        fill="white"
      />
      <circle cx="14" cy="23" r="2" fill="#0979c6" />
      <path
        d="M18 14Q17 8 12 9M19 14Q21 7 26 9"
        stroke="white"
        stroke-width="2"
        fill="none"
      />
    </svg>
    <div><b>BiliHuman</b><small>B站含人量检测器</small></div>
    <em>技术验证 0.0.1</em>
  </header>
  <main>
    <h2>
      {{ page || "等待连接" }} <span>{{ time }}</span>
    </h2>
    <template v-if="rows.length">
      <div class="row" v-for="[label, n, total] in rows" :key="label">
        <span>{{ label }}</span
        ><strong
          >{{ n }} <small v-if="total != null">/ {{ total }}</small></strong
        >
      </div>
      <p>
        仅统计当前已加载的节点。分母为匹配到的组件数，0
        表示未检出。候选标识尚未核实。
      </p>
    </template>
    <p v-else>
      请打开 B
      站首页、视频、搜索、个人空间或消息中心。安装前已打开的页面需要刷新。
    </p>
    <button @click="refresh">重新检测</button>
  </main>
  <footer>本地只读 · 不保存身份数据 · 暂不评分或过滤</footer>
</template>
<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  width: 340px;
  background: linear-gradient(140deg, #e2f5ff, #f6f9ff 60%, #ffeef5);
  color: #183450;
  font:
    14px/1.55 system-ui,
    sans-serif;
  padding: 18px;
}
header,
.row,
h2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
b {
  font-size: 17px;
}
small {
  font-size: 12px;
  color: #536d84;
}
header small {
  display: block;
}
em {
  margin-left: auto;
  font: 12px system-ui;
  color: #095b93;
  background: #d4eeff;
  padding: 5px 9px;
  border-radius: 20px;
}
main {
  background: white;
  padding: 16px;
  margin: 16px 0;
  border-radius: 17px;
  box-shadow: 0 5px 24px #20446e0d;
}
h2,
.row {
  justify-content: space-between;
  margin: 0;
}
h2 {
  font-size: 18px;
  padding-bottom: 9px;
}
h2 span {
  font: 12px monospace;
  color: #4c718d;
}
.row {
  padding: 9px 0;
  border-top: 1px solid #edf2f7;
}
strong {
  font-size: 18px;
  color: #046ca9;
}
p,
footer {
  color: #53687e;
  font-size: 12px;
}
button {
  border: 0;
  background: #086fba;
  color: white;
  font-weight: 600;
  width: 100%;
  padding: 11px;
  border-radius: 10px;
  cursor: pointer;
}
button:hover {
  background: #045b96;
}
footer {
  text-align: center;
}
</style>
