<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import Whale from "./Whale.vue";
import {
  defaults,
  listChange,
  classify,
  assess,
  type Settings,
} from "../../lib/rules";
import { uid, empty } from "../../lib/data";
import { settings } from "../../lib/config";
import { sample as commentSample } from "../../lib/evidence";
const comment = ref("");
const cfg = ref({ ...defaults }),
  tab = ref("过滤"),
  page = ref(""),
  note = ref(""),
  input = ref(""),
  stats = ref(empty()),
  cached = ref(0);
const counts = ref({ total: 0, matched: 0, hidden: 0 });
const pages = ["过滤", "名单", "设置", "检测"];
const names = ref<Record<string, string>>({});
const samples = ["本账号由 AI 全自动运营", "人机混合运营", "AI 技术爱好者"];
const sample = ref("");
const preview = computed(() => {
  const record = commentSample(
    { rpid: "1", content: { message: comment.value } },
    "/video/preview",
  );
  const verdict = assess(
    "1",
    classify(sample.value),
    {
      ...cfg.value,
      allow: [],
      block: [],
    },
    record ? [record] : [],
  );
  const action = verdict.match
    ? (
        { mark: "仅标记", hide: "隐藏", fold: "折叠" } as Record<string, string>
      )[cfg.value.action]
    : "放行";
  return { ...verdict, action };
});
const options = [
  ["comments", "评论与回复"],
  ["videos", "首页、搜索和相关推荐"],
  ["labels", "显示未命中的标签"],
  ["mixed", "人机混合运营也参与过滤"],
  ["remember", "跨页记录评论特征（7 天）"],
] as const;
async function clearCache() {
  await browser.storage.local.remove(["cache", "history", "profiles"]);
}
async function reload() {
  cfg.value = await settings();
  names.value = (await browser.storage.local.get(
    [...cfg.value.allow, ...cfg.value.block].map((id) => "name:" + id),
  )) as Record<string, string>;
  const data = await browser.storage.local.get([
    "cache",
    "profiles",
    "history",
  ]);
  cached.value = new Set(
    Object.values(data).flatMap((records) => Object.keys(records ?? {})),
  ).size;
}
async function save(patch: Partial<Settings>) {
  await browser.storage.local.set(JSON.parse(JSON.stringify(patch)));
  if (patch.remember === false) await browser.storage.local.remove("history");
  await reload();
}
async function query(mode: string) {
  note.value = "";
  await save({ mode });
}
async function change(kind: "allow" | "block" | "remove", value = input.value) {
  const ids = value.trim().split(/[\s,，]+/);
  if (!ids.every(uid)) {
    note.value = "请填写有效的数字 UID，用空格或逗号分隔";
    return;
  }
  await save(listChange(await settings(), ids, kind));
  if (kind === "remove")
    await browser.storage.local.remove(ids.map((id) => "name:" + id));
  input.value = "";
  note.value = "名单已更新";
}
async function refresh() {
  try {
    const [active] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    const id = active!.id!;
    const report = await browser.tabs.sendMessage(id, "inspect");
    page.value = report.page;
    stats.value = report.stats;
    counts.value = (await browser.tabs.sendMessage(id, "counts")) ?? {
      total: 0,
      matched: 0,
      hidden: 0,
    };
  } catch {
    page.value = "";
    counts.value = { total: 0, matched: 0, hidden: 0 };
  }
}
let timer: number;
onMounted(() => {
  reload();
  refresh();
  timer = window.setInterval(refresh, 2000);
  browser.storage.onChanged.addListener(reload);
});
onUnmounted(() => {
  clearInterval(timer);
  browser.storage.onChanged.removeListener(reload);
});
</script>
<template>
  <main :class="cfg.theme">
    <header>
      <Whale :sleep="!cfg.enabled" />
      <div>
        <h1>BiliHuman</h1>
        <small>含人量检测器 · 0.2.1 β</small>
      </div>
      <button
        class="power"
        :aria-pressed="cfg.enabled"
        @click="save({ enabled: !cfg.enabled })"
      >
        {{ cfg.enabled ? "运行中" : "已暂停" }}
      </button>
    </header>
    <nav>
      <button
        v-for="p in pages"
        :class="{ active: tab === p }"
        @click="
          tab = p;
          note = '';
        "
      >
        {{ p }}
      </button>
    </nav>
    <section v-if="tab === '过滤'">
      <div class="flex">
        <b>{{ page ? page + " · 当前页面" : "请打开或刷新 B 站页面" }}</b><small
          >本地过滤</small
        >
      </div>
      <div class="numbers">
        <div v-for="(n, k) in counts">
          <strong>{{ n }}</strong>{{
            { total: "已识别", matched: "命中", hidden: "已收起" }[k]
          }}
        </div>
      </div>
      <div class="flex"><b>处理方式</b><small>名单优先</small></div>
      <nav>
        <button
          v-for="(name, key) in { mark: '仅标记', fold: '折叠', hide: '隐藏' }"
          :class="{ active: cfg.action === key }"
          @click="save({ action: key })"
        >
          {{ name }}
        </button>
      </nav>
      <div class="flex">
        <b>含人量低于</b><strong>{{ cfg.threshold }}%</strong>
      </div>
      <input
        aria-label="含人量阈值"
        type="range"
        min="0"
        max="100"
        v-model.number="cfg.threshold"
        @change="save({ threshold: cfg.threshold })"
      />
      <details>
        <summary>试测含人量 · 本地样例</summary>
        <p>输入签名或首条评论试算。忽略名单，不保存样例。</p>
        <div class="flex">
          <button
            v-for="(s, i) in samples"
            @click="
              sample = s;
              comment = '';
            "
          >
            {{ ["自动运营", "混合运营", "普通签名"][i] }}
          </button>
        </div>
        <input
          class="sample"
          aria-label="试测签名"
          placeholder="账号签名（可留空）"
          v-model="sample"
          maxlength="512"
        />
        <input
          class="sample"
          aria-label="试测首条评论"
          placeholder="输入一条评论，例如 02:15 我也试过"
          maxlength="2048"
          v-model="comment"
        />
        <div class="flex">
          <b
            >含人量{{
              preview.score !== null && preview.confidence !== "高"
                ? "初估"
                : ""
            }}
            {{ preview.score === null ? "未知" : preview.score + "%" }}</b
          ><strong>{{ preview.action }}</strong>
        </div>
        <small
          >{{ preview.reason
          }}{{
            classify(sample) === "mixed" && !cfg.mixed
              ? " · 混合过滤未开启"
              : ""
          }}</small
        >
      </details>
      <p>
        首条有效评论即可初估。50%
        为中性起点，初估不触发自动过滤。分值不代表真人概率。
      </p>
    </section>
    <section v-if="tab === '名单'">
      <b>批量管理 UID</b>
      <p>
        输入数字 UID，用逗号或空格分隔。新操作会替换原名单归属，缺失昵称将自动向
        B 站查询。
      </p>
      <textarea v-model="input" placeholder="例如 12345，67890"></textarea>
      <nav>
        <button @click="change('block')">加入黑名单</button
        ><button @click="change('allow')">加入白名单</button>
      </nav>
      <div v-for="key in ['block', 'allow'] as const">
        <b
          >{{ key === "block" ? "黑名单" : "白名单" }} ·
          {{ cfg[key].length }}</b
        >
        <div class="flex account" v-for="id in cfg[key]" :key="id">
          <div>
            <b :title="names['name:' + id]">{{
              names["name:" + id] || "自动获取中"
            }}</b><small>UID {{ id }}</small>
          </div>

          <button @click="change('remove', id)">移除</button>
        </div>
        <p v-if="!cfg[key].length">暂无账号</p>
      </div>
    </section>
    <section v-if="tab === '设置'">
      <b>公开资料查询</b>
      <p>
        打开个人空间后，B 站疑似 AI 提示会同步到评论和视频，有效期 24
        小时。评论特征在本机参与 7 天内的重复行为分析。名单昵称独立自动补全。
      </p>
      <p>
        手动模式点击标签后查询。智能模式遇到可疑签名或认证候选时自动查询，最多每
        30 秒一次。两者均向 B 站发送 UID，不带登录凭据。
      </p>
      <nav>
        <button
          v-for="(name, key) in {
            passive: '被动',
            manual: '手动',
            smart: '智能',
          }"
          :class="{ active: cfg.mode === key }"
          @click="query(key)"
        >
          {{ name }}
        </button>
      </nav>
      <label v-for="[key, label] in options" class="flex"
        >{{ label
        }}<input
          type="checkbox"
          :checked="cfg[key]"
          @change="save({ [key]: !cfg[key] })"
      /></label>
      <label class="flex"
        >外观<select v-model="cfg.theme" @change="save({ theme: cfg.theme })">
          <option value="auto">跟随系统</option>
          <option value="light">浅色</option>
          <option value="dark">深色</option>
        </select></label
      >
      <div class="flex">
        缓存账号 · {{ cached }} 个<button @click="clearCache">
          清空资料和行为
        </button>
      </div>
    </section>
    <section v-if="tab === '检测'">
      <b>{{ page || "请刷新 B 站页面" }}</b>
      <template v-if="page">
        <div
          class="row flex"
          v-for="[label, n, total] in [
            ['一级评论 UID', stats.rootIds, stats.roots],
            ['楼中楼 UID', stats.replyIds, stats.replies],
            ['视频作者 UID', stats.owners, stats.cards],
            ['认证候选', stats.badges],
            ['空间疑似 AI 提示', stats.warnings],
            ['空间视频链接', stats.posts],
            ['会话 UID 候选', stats.contacts, stats.sessions],
          ]"
        >
          {{ label
          }}<strong
            >{{ n }}<small v-if="total != null"> / {{ total }}</small></strong
          >
        </div>
        <p>仅统计已加载节点。0 表示未检出。认证候选不自动触发过滤。</p>
      </template>
    </section>
    <footer>{{ note || "点击页面标签查看依据 · 不操作 B 站黑名单" }}</footer>
  </main>
</template>
<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font:
    14px/1.5 system-ui,
    sans-serif;
  width: 370px;
}
main {
  --ink: #173755;
  --quiet: #587088;
  --panel: white;
  --bg: #edf7ff;
  --blue: #0073b5;
  --soft: #e3f3ff;
  --pink: #fff1f6;
  background: linear-gradient(135deg, var(--bg) 50%, var(--pink));
  padding: 8px 16px 14px;
  color: var(--ink);
}
.dark {
  color-scheme: dark;
  --ink: #e2efff;
  --quiet: #acc4da;
  --panel: #192d42;
  --bg: #102032;
  --blue: #71d6ff;
  --soft: #234561;
  --pink: #342539;
}
@media (prefers-color-scheme: dark) {
  .auto {
    color-scheme: dark;
    --ink: #e2efff;
    --quiet: #acc4da;
    --panel: #192d42;
    --bg: #102032;
    --blue: #71d6ff;
    --soft: #234561;
    --pink: #342539;
  }
}
header,
.flex,
nav,
.numbers {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
h1 {
  font-size: 23px;
  letter-spacing: -1px;
  margin: 0;
}
header div {
  flex: 1;
}
small,
p,
footer {
  font-size: 12px;
  color: var(--quiet);
}
footer {
  text-align: center;
  padding-top: 12px;
}
section {
  background: var(--panel);
  border-radius: 18px;
  padding: 17px;
  box-shadow: 0 5px 22px #124b7010;
}
button,
select {
  font: 600 13px system-ui;
  border: 0;
  color: var(--blue);
  background: var(--soft);
  border-radius: 10px;
  padding: 8px 10px;
  cursor: pointer;
}
button:hover {
  filter: brightness(0.94);
}
button.active,
.power[aria-pressed="true"] {
  background: #0579bf;
  color: white;
}
nav {
  margin: 8px 0 14px;
}
nav button {
  flex: 1;
}
main > nav button:not(.active) {
  background: transparent;
  color: var(--quiet);
}
.numbers {
  background: var(--bg);
  border-radius: 14px;
  padding: 12px 0;
  margin: 12px 0 18px;
}
.numbers div {
  flex: 1;
  text-align: center;
  font-size: 12px;
  color: var(--quiet);
}
strong {
  font-size: 19px;
  color: var(--blue);
}
.numbers strong {
  display: block;
  font-size: 24px;
}
.numbers div:nth-child(2) strong {
  color: #e65a90;
}
input {
  accent-color: #0988ce;
}
input[type="range"],
textarea {
  width: 100%;
  margin: 9px 0 0;
}
textarea {
  border: 1px solid #98bad1;
  border-radius: 9px;
  padding: 9px;
  resize: vertical;
}
.row,
label {
  padding: 7px 0;
  border-bottom: 1px solid var(--soft);
}
p {
  margin: 8px 0;
}
label {
  margin-bottom: 6px;
}
.account {
  padding: 9px 0;
  border-bottom: 1px solid var(--soft);
}
.account:last-child {
  margin-bottom: 12px;
}
.account div {
  flex: 1;
  min-width: 0;
}
.account b,
.account small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account small {
  font-variant-numeric: tabular-nums;
}
details {
  margin-top: 8px;
  padding: 9px 11px;
  background: var(--bg);
  border-radius: 12px;
}
summary {
  cursor: pointer;
  color: var(--blue);
  font-weight: 600;
}
.sample {
  width: 100%;
  padding: 8px;
  border: 1px solid var(--quiet);
  border-radius: 8px;
  margin: 9px 0;
}
</style>
