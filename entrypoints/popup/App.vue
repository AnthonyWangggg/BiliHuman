<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import { smartRanges, hideThrough, foldThrough } from "../../lib/smart";
import AccountName from "./AccountName.vue";
import Hint from "./Hint.vue";
import { publicCard } from "../../lib/names";

import {
  defaults,
  presets,
  scoreTone,
  listChange,
  type Settings,
} from "../../lib/rules";
import { uid, empty } from "../../lib/data";
import { settings } from "../../lib/config";
import { previousCopy, discardCopy, type UpgradeCopy } from "../../lib/upgrade";
import { localBackup, readLocalBackup } from "../../lib/backup";
import type { Faces } from "../../lib/avatar";
import { newer, releases } from "../../lib/updates";
const manualUrl = "https://github.com/AnthonyWangggg/BiliHuman#readme";
const version = browser.runtime.getManifest().version;
const availableVersion = ref(""),
  checking = ref(false),
  updateStatus = ref("");
async function checkRelease(force = false) {
  if (checking.value) return;
  checking.value = true;
  try {
    const result = await browser.runtime.sendMessage({
      type: "releaseCheck",
      force,
    });
    availableVersion.value = newer(result, version);
    updateStatus.value = availableVersion.value
      ? ""
      : result === ""
        ? "已是最新版"
        : "暂时无法检查更新";
  } catch {
    updateStatus.value = "暂时无法检查更新";
  } finally {
    checking.value = false;
  }
}
const backupNote = ref(""),
  usage = ref("");
const pending = ref<ReturnType<typeof readLocalBackup>>();
const upgrade = ref<UpgradeCopy>();
const upgradeError = ref(false);
async function loadUpgrade() {
  try {
    upgrade.value = await previousCopy();
    upgradeError.value = !!(await browser.storage.local.get("upgradeFailed"))
      .upgradeFailed;
  } catch {
    upgradeError.value = true;
  }
}
function previewUpgrade() {
  if (!upgrade.value) return;
  backupNote.value = "";
  try {
    pending.value = readLocalBackup(JSON.stringify(upgrade.value.data));
  } catch {
    backupNote.value = "升级备份无法读取，现有数据未更改。";
  }
}
async function forgetUpgrade() {
  if (!window.confirm("删除升级备份？当前设置和名单不会改变。")) return;
  await discardCopy();
  pending.value = undefined;
  upgrade.value = undefined;
}
async function exportAll() {
  const { faces } = await browser.storage.local.get("faces");
  downloadJson(
    localBackup(await settings(), (faces as Faces) ?? {}),
    "BiliHuman-local-",
  );
}
async function previewRestore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  pending.value = undefined;
  backupNote.value = "";
  try {
    if (file.size > 10 * 1024 * 1024) throw Error();
    pending.value = readLocalBackup(await file.text());
  } catch {
    backupNote.value = "无法读取，请使用 10 MiB 以内的完整备份。";
  }
}
async function applyRestore() {
  const data = pending.value;
  if (!data) return;
  try {
    await save(data);
    pending.value = undefined;
    backupNote.value = "已恢复设置、名单、个人样本和头像参考。";
  } catch {
    backupNote.value = "恢复失败，请检查本地存储空间。";
  }
}

const cfg = ref({ ...defaults }),
  tab = ref("过滤"),
  page = ref(""),
  note = ref(""),
  input = ref(""),
  stats = ref(empty()),
  cached = ref(0);
import {
  metrics,
  revise,
  replay,
  recommend,
  labels,
  hits,
  parseBackup,
  type Label,
} from "../../lib/review";
const latest = ref(true),
  search = ref(""),
  category = ref("all"),
  order = ref("recent"),
  limit = ref(25),
  message = ref("");
const replayed = computed(() => replay(cfg.value.reviews, latest.value));
const cutoff = computed(() =>
  Math.min(cfg.value.threshold, cfg.value.action === "smart" ? 50 : 100),
);
const suggestion = computed(() =>
  recommend(replayed.value, cutoff.value, cfg.value.mixed),
);
const entries = computed(() => Object.entries(cfg.value.reviews));
const totalClass = (ai: Label) =>
  entries.value.filter(([, r]) => r.ai === ai).length;

const showScore = (score: number | null) =>
  score === null ? "未知" : score + "%";
const result = (id: string) => {
  const r = replayed.value[id]!;
  if (typeof r.ai !== "boolean") return "单列";
  const hit = hits(r, cutoff.value, cfg.value.mixed);
  return hit ? (r.ai ? "命中" : "误判") : r.ai ? "漏判" : "放行";
};
const mistakes = computed(() => {
  const tally = new Map<string, number>();
  for (const [id, row] of Object.entries(replayed.value)) {
    if (result(id) !== "误判") continue;
    for (const clue of new Set(row.clues ?? []))
      tally.set(clue, (tally.get(clue) ?? 0) + 1);
  }
  return [...tally]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => name + " " + n)
    .join(" · ");
});
const visible = computed(() => {
  const q = search.value.trim().toLowerCase();
  return entries.value
    .filter(
      ([id, r]) =>
        (id.includes(q) ||
          (r.name || names.value["name:" + id] || "")
            .toLowerCase()
            .includes(q)) &&
        (category.value === "all" ||
          category.value === String(r.ai) ||
          category.value === result(id)),
    )
    .sort(([a, x], [b, y]) =>
      order.value === "recent"
        ? (y.at ?? 0) - (x.at ?? 0)
        : order.value === "score"
          ? (replayed.value[a]!.score ?? 101) -
            (replayed.value[b]!.score ?? 101)
          : (x.name || a).localeCompare(y.name || b, "zh"),
    );
});
async function changeLabel(id: string, event: Event) {
  const key = (event.target as HTMLSelectElement).value;
  const ai =
    key === "true"
      ? true
      : key === "false"
        ? false
        : (key as "mixed" | "unsure");
  const { reviews } = await settings();
  if (reviews[id])
    await save({ reviews: revise(reviews, id, { ...reviews[id], ai }) });
}
function backup() {
  downloadJson(
    { format: "bilihuman-reviews-1", rows: cfg.value.reviews },
    "BiliHuman-samples-",
  );
}
function downloadJson(value: unknown, prefix: string) {
  const blob = new Blob([JSON.stringify(value)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = prefix + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function restore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw Error();
    const incoming = parseBackup(await file.text());
    const { reviews } = await settings();
    const count = Object.keys(incoming).filter((id) => !reviews[id]).length;
    if (count) await save({ reviews: { ...incoming, ...reviews } });
    message.value =
      "已新增 " +
      count +
      " 个，保留本机重复样本 " +
      (Object.keys(incoming).length - count) +
      " 个";
  } catch {
    message.value = "导入失败，请检查备份格式和本机存储空间。";
  }
}
async function clearReviews() {
  if (window.confirm("清空全部个人样本？此操作无法撤销。")) {
    await save({ reviews: {} });
    message.value = "已清空个人样本";
  }
}
const report = computed(() =>
  metrics(replayed.value, cutoff.value, cfg.value.mixed),
);
const querying = ref("");
async function fillName(id: string) {
  querying.value = id;
  try {
    const card = await publicCard(id);
    if (!card) throw Error();
    const { reviews } = await settings();
    const row = reviews[id];
    if (row) await save({ reviews: revise(reviews, id, { ...row, ...card }) });
    note.value = "";
  } catch {
    note.value = "昵称暂时查不到，打开该账号的评论也可补全";
  } finally {
    querying.value = "";
  }
}
async function forget(id: string) {
  await save({ reviews: revise((await settings()).reviews, id) });
}
const tone = computed(() => scoreTone(cfg.value.threshold));
const accent = computed(
  () =>
    ({
      low: "#c02450",
      caution: "#b35600",
      neutral: "#0076ad",
      upper: "#00845d",
      unknown: "#505b68",
    })[tone.value],
);
const emptyCounts = () => ({
  total: 0,
  matched: 0,
  hidden: 0,
  marked: 0,
  folded: 0,
  concealed: 0,
});
const counts = ref(emptyCounts());
const pages = ["过滤", "名单", "设置", "检测"];
const names = ref<Record<string, string>>({});
const compared = computed(() =>
  Object.values(presets).map((threshold) => ({
    threshold,
    ...metrics(replayed.value, threshold, cfg.value.mixed),
  })),
);
async function copyList(key: "allow" | "block") {
  const value = cfg.value[key].join(",");
  try {
    await navigator.clipboard.writeText(value);
    note.value =
      "已复制" +
      (key === "allow" ? "白名单" : "黑名单") +
      " · " +
      cfg.value[key].length +
      " 个 UID";
  } catch {
    input.value = value;
    note.value = "复制失败，已填入上方输入框，请手动复制";
  }
}
const options = [
  ["comments", "评论与回复"],
  ["videos", "首页、搜索和相关推荐"],

  ["mixed", "人机混合运营也参与过滤"],
  ["artwork", "头像样本与本地视觉模型（按需读取 B 站缩略图）"],
  ["remember", "跨页记录评论特征、互动指纹与发言分钟（7 天）"],
] as const;
function clearFaces() {
  return browser.storage.local.remove("faces");
}
const faceCount = ref(0);
async function clearCache() {
  await browser.storage.local.remove(["cache", "history", "profiles"]);
}
async function reload() {
  usage.value =
    Math.ceil((await browser.storage.local.getBytesInUse(null)) / 1024) +
    " KiB";
  cfg.value = await settings();
  const local = await browser.storage.local.get(["faces"]);
  faceCount.value = Object.keys(local.faces ?? {}).length;
  names.value = (await browser.storage.local.get(
    [
      ...cfg.value.allow,
      ...cfg.value.block,
      ...Object.keys(cfg.value.reviews),
    ].flatMap((id) => ["name:" + id, "photo:" + id]),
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
    await browser.storage.local.remove(
      ids.flatMap((id) => ["name:" + id, "photo:" + id]),
    );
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
    counts.value =
      (await browser.tabs.sendMessage(id, "counts")) ?? emptyCounts();
  } catch {
    page.value = "";
    counts.value = emptyCounts();
  }
}
const guide = ref(false);
const scope = computed(() =>
  !cfg.value.labels
    ? "matched"
    : cfg.value.suspiciousOnly
      ? "suspicious"
      : "all",
);
function setScope(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  return save({
    labels: value !== "matched",
    suspiciousOnly: value === "suspicious",
  });
}
async function dismissGuide() {
  guide.value = false;
  await browser.storage.local.set({ guideSeen: true });
}
let timer: number;
onMounted(() => {
  void checkRelease();
  void loadUpgrade();
  void browser.storage.local
    .get([
      "guideSeen",
      "action",
      "threshold",
      "reviews",
      "enabled",
      "labels",
      "allow",
      "block",
    ])
    .then((data) => {
      guide.value = data.guideSeen === false || Object.keys(data).length === 0;
    });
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
      <img
        class="mascot"
        :class="{ paused: !cfg.enabled }"
        src="/mascot.png"
        alt="22娘和渔网里的四位 AI 少女"
        width="96"
        height="96"
      />
      <div>
        <h1>BiliHuman</h1>
        <small>含人量检测器 · {{ version }} β</small>
      </div>
      <button
        class="power"
        :aria-pressed="cfg.enabled"
        @click="save({ enabled: !cfg.enabled })"
      >
        {{ cfg.enabled ? "运行中" : "已暂停" }}
      </button>
    </header>
    <aside v-if="availableVersion" class="welcome" role="status">
      <div class="flex">
        <b>发现新版本 v{{ availableVersion }}</b
        ><a
          class="manual"
          :href="releases"
          target="_blank"
          rel="noopener noreferrer"
          >前往更新 ↗</a
        >
      </div>
      <p>覆盖原目录后重新加载扩展，名单和设置会保留。请勿先卸载。</p>
    </aside>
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
    <aside v-if="guide" class="welcome">
      <div class="flex">
        <b>初次使用</b><button @click="dismissGuide">知道了</button>
      </div>
      <ol>
        <li>刷新已打开的 B 站页面，悬停标签看评分依据。</li>
        <li>
          分数越低，AI 线索越多。新装默认折叠低于 {{ presets.严格 }}%
          的内容，点击折叠条可展开。
        </li>
        <li>想少看标签？在设置里选择「仅可疑账号」。</li>
      </ol>
      <button
        @click="
          tab = '设置';
          dismissGuide();
        "
      >
        设置标签
      </button>
      <a
        class="manual"
        :href="manualUrl"
        target="_blank"
        rel="noopener noreferrer"
        >完整说明 ↗</a
      >
    </aside>
    <section v-if="tab === '过滤'">
      <div class="flex">
        <b>{{ page ? page + " · 当前页面" : "请打开或刷新 B 站页面" }}</b><small
          >本地过滤</small
        >
      </div>
      <div class="numbers">
        <div
          v-for="(n, k) in {
            total: counts.total,
            matched: counts.matched,
            hidden: counts.hidden,
          }"
        >
          <strong>{{ n }}</strong>{{
            { total: "已识别", matched: "命中", hidden: "已收起" }[k]
          }}
        </div>
      </div>
      <div class="flex">
        <b
          >处理方式<Hint
            ><span class="guide">
              <span><strong>仅标记</strong>保留原文，用颜色提示命中。</span>
              <span><strong>折叠</strong>点击可展开，保留楼中楼。</span>
              <span><strong>隐藏</strong>隐藏主评及回复。视频留空位。</span>
              <span><strong>智能</strong>命中后，按含人量分档。</span>
              <span class="tiers"
                ><span>0–{{ hideThrough }}%<br />隐藏</span
                ><span>{{ hideThrough + 1 }}–{{ foldThrough }}%<br />折叠</span
                ><span>{{ foldThrough + 1 }}% 起<br />看置信度</span></span
              >
              <small
                >低置信度仅标记，中等折叠，高置信度隐藏。<br />证据冲突或混合运营最多只标记。<br />白名单放行，智能模式下黑名单隐藏。</small
              >
            </span></Hint
          ></b
        ><small>名单优先</small>
      </div>
      <nav>
        <button
          v-for="(name, key) in {
            mark: '仅标记',
            fold: '折叠',
            hide: '隐藏',
            smart: '智能',
          }"
          :class="{ active: cfg.action === key }"
          @click="save({ action: key })"
        >
          {{ name }}
        </button>
      </nav>
      <div class="smart-info" v-if="cfg.action === 'smart'">
        <div class="flex">
          <b>当前页面</b><span>仅标记 {{ counts.marked ?? 0 }}</span
          ><span>折叠 {{ counts.folded ?? 0 }}</span
          ><span>隐藏 {{ counts.concealed ?? 0 }}</span>
        </div>
        <div
          class="tier"
          v-for="band in smartRanges(cfg.threshold)"
          :key="band.min"
        >
          <b
            >{{
              band.min === band.max ? band.min : band.min + "–" + band.max
            }}%</b
          ><span>{{ band.label }}</span>
        </div>
        <p v-if="cfg.threshold === 0">阈值为 0%，不按分数过滤。</p>
        <p v-if="cfg.threshold > foldThrough + 1">
          低置信度仅标记，中等折叠，高置信度隐藏。
        </p>
        <p>证据冲突或混合运营最多只标记。名单优先。</p>
      </div>
      <div class="presets" role="group" aria-label="快捷阈值">
        <small>快捷阈值</small>
        <button
          v-for="(value, name) in presets"
          :aria-pressed="cfg.threshold === value"
          @click="save({ threshold: value })"
        >
          {{ name }} {{ value }}%
        </button>
      </div>
      <div class="flex">
        <b
          >含人量低于<Hint
            text="50% 是起始分。分数越低，AI 线索越多。分数不代表真人概率。黑白名单优先，初估也参与过滤。" /></b
        ><strong class="threshold" :style="{ color: accent }"
          >{{ cfg.threshold }}%</strong
        >
      </div>
      <input
        aria-label="含人量阈值"
        type="range"
        :style="{ accentColor: accent }"
        min="0"
        max="100"
        v-model.number="cfg.threshold"
        @change="save({ threshold: cfg.threshold })"
      />
      <p v-if="cfg.threshold > 50 && cfg.action !== 'smart'" class="warning">
        当前阈值也会过滤中性 50% 的初估，可能误伤普通评论。
      </p>
      <div class="legend">
        <span
          v-for="(label, k) in {
            low: '低于 30%',
            caution: '30–49%',
            neutral: '50%',
            upper: '高于 50%',
            unknown: '未知',
          }"
          :class="{ selected: tone === k }"
          >{{ label }}</span
        >
      </div>

      <p>
        {{
          cfg.action === "smart"
            ? "含人量达到 " + Math.min(50, cfg.threshold) + "% 或未知时放行。"
            : "低于设定值才过滤。分数相等或未知时放行。"
        }}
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
        <div class="flex">
          <b
            >{{ key === "block" ? "黑名单" : "白名单" }} ·
            {{ cfg[key].length }}</b
          >
          <button :disabled="!cfg[key].length" @click="copyList(key)">
            复制{{ key === "block" ? "黑名单" : "白名单" }}
          </button>
        </div>
        <div class="flex account" v-for="id in cfg[key]" :key="id">
          <div>
            <AccountName
              :name="names['name:' + id] || '自动获取中'"
              :face="names['photo:' + id]"
            /><small>UID {{ id }}</small>
          </div>

          <button @click="change('remove', id)">移除</button>
        </div>
        <p v-if="!cfg[key].length">暂无账号</p>
      </div>
    </section>
    <section v-if="tab === '设置'">
      <div class="display-options">
        <label class="flex"
          >标签范围<select :value="scope" @change="setScope">
            <option value="all">全部账号</option>
            <option value="suspicious">仅可疑账号</option>
            <option value="matched">仅命中账号</option>
          </select></label
        >
        <label class="flex"
          >标签样式<select
            v-model="cfg.labelStyle"
            @change="save({ labelStyle: cfg.labelStyle })"
          >
            <option value="full">完整文字</option>
            <option value="percent">极简百分比</option>
            <option value="dot">彩色圆点</option>
          </select></label
        >
        <div class="flex preview">
          <small>效果预览</small
          ><span :class="{ point: cfg.labelStyle === 'dot' }">{{
            cfg.labelStyle === "dot"
              ? ""
              : cfg.labelStyle === "percent"
                ? "38%"
                : "含人量初估 38%"
          }}</span>
        </div>
        <small
          >{{
            scope === "suspicious"
              ? "显示低于 50% 的非白名单账号和所有命中项。"
              : scope === "matched"
                ? "只显示实际命中的账号。"
                : "包含未命中和分数未知的账号。"
          }}悬停查看详情，折叠条保留完整文字。</small
        >
      </div>
      <div class="flex">
        本地参考头像 · {{ faceCount }} 个<button @click="clearFaces">
          清空参考
        </button>
      </div>
      <p>
        添加本地参考或开启内置样本后，按需从 B
        站读取候选头像，在本机比较。画风相似仅作弱线索。
      </p>
      <p>
        等级不影响分数<Hint
          text="同一账号跨视频重复使用相似句式或角色时，低等级账号可能更早收到核对提示。行为评分至少需要 3 条评论。"
        />
      </p>
      <b
        >公开资料查询<Hint
          text="浏览空间后，B 站的疑似 AI 提示会保留 24 小时。评论特征保留 7 天。智能查询每 30 秒最多一次。手动和智能查询只向 B 站发送 UID，不带登录信息。名单昵称单独补全。"
      /></b>
      <p>
        被动模式只看已加载的资料。手动模式可点标签查询，智能模式会按线索自动查询。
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
      <small v-if="cfg.artwork"
        >整图与局部只取一项。局部相似需评论佐证才扣 3
        分。昵称、头像和特定发言同时命中时，另计 2～3 分。</small
      >
      <label class="flex"
        >外观<select v-model="cfg.theme" @change="save({ theme: cfg.theme })">
          <option value="auto">跟随系统</option>
          <option value="light">浅色</option>
          <option value="dark">深色</option>
        </select></label
      >
      <div class="utilities">
        <div class="flex">
          <span role="status">{{
            availableVersion
              ? "可更新至 v" + availableVersion
              : updateStatus || "当前 v" + version
          }}</span><button :disabled="checking" @click="checkRelease(true)">
            {{ checking ? "检查中…" : "检查更新" }}
          </button>
        </div>
        <div class="flex">
          使用说明<a
            class="manual"
            :href="manualUrl"
            target="_blank"
            rel="noopener noreferrer"
            >GitHub README ↗</a
          >
        </div>
        <div class="flex">
          缓存账号 · {{ cached }} 个<button @click="clearCache">
            清空资料和行为
          </button>
        </div>
        <div class="flex">
          <b>本机数据</b><small>当前配置与缓存 {{ usage }}</small>
        </div>
        <div class="tools">
          <button @click="exportAll">导出备份</button
          ><button @click="($refs.fullFile as HTMLInputElement).click()">
            恢复备份
          </button>
        </div>
        <input
          hidden
          type="file"
          ref="fullFile"
          accept=".json"
          aria-label="完整备份文件"
          @change="previewRestore"
        />
        <small
          >包括设置、名单、个人样本和头像参考。不含浏览缓存。备份含
          UID，请妥善保管。</small
        >
        <div class="upgrade">
          <b>升级自动备份</b>
          <p>原地升级会保留名单和设置，<em>无需卸载。</em></p>
          <ol>
            <li>将新版文件解压到原目录，覆盖旧文件。</li>
            <li>在扩展管理页点击「重新加载」。</li>
          </ol>
          <p v-if="upgradeError" role="alert">
            升级备份未成功创建或读取。建议手动导出当前数据。
          </p>
          <div class="saved-copy" v-if="upgrade">
            <div class="flex">
              <b>来自 v{{ upgrade.from }}</b
              ><small>{{
                new Date(upgrade.at).toLocaleDateString("zh-CN")
              }}</small>
            </div>
            <div class="backup-counts">
              <span
                >白名单<b>{{ upgrade.data.prefs.allow.length }}</b></span
              >
              <span
                >黑名单<b>{{ upgrade.data.prefs.block.length }}</b></span
              >
              <span
                >个人样本<b>{{
                  Object.keys(upgrade.data.prefs.reviews).length
                }}</b></span
              >
              <span
                >头像参考<b>{{
                  Object.keys(upgrade.data.faces).length
                }}</b></span
              >
            </div>
            <div class="tools">
              <button @click="previewUpgrade">预览恢复</button>
              <button
                @click="
                  downloadJson(upgrade.data, 'BiliHuman-v' + upgrade.from + '-')
                "
              >
                导出
              </button>
              <button @click="forgetUpgrade">删除</button>
            </div>
          </div>
          <small v-if="upgrade">下次升级时，新备份会替换这一份。</small>
          <small v-else-if="!upgradeError"
            >暂无备份，下次升级时会自动创建。</small
          >
          <p class="transfer">
            换目录、换设备或准备卸载？<br />请先点上方「导出备份」保存当前数据。
          </p>
        </div>
        <div v-if="pending" class="suggest">
          <b>确认覆盖本机数据？</b>
          <p>
            白名单 {{ pending.allow.length }} · 黑名单
            {{ pending.block.length }} · 样本
            {{ Object.keys(pending.reviews).length }} · 头像
            {{ Object.keys(pending.faces).length }}
          </p>
          <p>
            恢复后将{{ pending.enabled ? "开启" : "暂停" }}过滤，阈值
            {{ pending.threshold }}%。{{
              pending.remember ? "" : "将清除跨页历史。"
            }}
          </p>
          <div class="tools">
            <button @click="pending = undefined">取消</button
            ><button @click="applyRestore">确认恢复</button>
          </div>
        </div>
        <small role="status">{{ backupNote }}</small>
      </div>
    </section>
    <section v-if="tab === '检测'">
      <label class="flex"
        >个人样本学习<input
          type="checkbox"
          :checked="cfg.learning"
          @change="save({ learning: !cfg.learning })"
      /></label>
      <p>
        悬停在评分标签上，可选择四种标注。<Hint
          text="开启后，标为真人加 8 分，疑似 AI 减 8 分。至少 3 个同类样本中有 90% 的判断一致时，其他同类账号也会调整 3 分。只影响初估，关闭后保留标注。"
        />
      </p>
      <b>本机回放 · {{ entries.length }} 个账号 · 阈值 {{ cutoff }}%</b>
      <p>
        真人 {{ totalClass(false) }} · 疑似 AI {{ totalClass(true) }} · 混合
        {{ totalClass("mixed") }} · 待定 {{ totalClass("unsure") }}
      </p>
      <label class="flex"
        >回放依据<select v-model="latest">
          <option :value="true">最新基础分</option>
          <option :value="false">标注时基础分</option>
        </select></label
      >
      <p>
        准确率 {{ report.accuracy }} · 精确率 {{ report.precision }} · 召回率
        {{ report.recall
        }}<Hint
          text="准确率看所有判断中有多少与你一致。精确率看被过滤的账号中有多少被标为疑似 AI。召回率看标为疑似 AI 的账号中有多少能被过滤。没有可计算的样本时显示横线。"
        />
      </p>
      <p>
        命中 {{ report.tp }} · 误判 {{ report.fp }} · 漏判 {{ report.fn }} ·
        正确放行 {{ report.tn }}
      </p>
      <small
        >混合和待定不参与学习与回放。未知 {{ report.unknown }} 个按放行算。<Hint
          text="重访带有评论或签名的账号后更新基础分，未更新时沿用标注分。只统计阈值命中，含仅标记，不计个人学习和名单影响。"
      /></small>
      <p v-if="mistakes">误判样本中的扣分线索（可重复）<br />{{ mistakes }}</p>
      <div class="suggest advice">
        <b>个人阈值建议</b>
        <template v-if="suggestion">
          <p v-if="suggestion.threshold === cutoff">
            建议保留 {{ cutoff }}%。在你的样本中，其他阈值没有更好的综合表现。
          </p>
          <template v-else>
            <table aria-label="阈值回放对比">
              <thead>
                <tr>
                  <th>个人样本</th>
                  <th>当前 {{ cutoff }}%</th>
                  <th>建议 {{ suggestion.threshold }}%</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>误判真人</th>
                  <td>{{ report.fp }} 个</td>
                  <td>{{ suggestion.fp }} 个</td>
                </tr>
                <tr>
                  <th>漏判疑似 AI</th>
                  <td>{{ report.fn }} 个</td>
                  <td>{{ suggestion.fn }} 个</td>
                </tr>
              </tbody>
            </table>
            <p v-if="suggestion.fp > report.fp || suggestion.fn > report.fn">
              按建议阈值回放，{{
                suggestion.fp > report.fp ? "真人误判" : "疑似 AI 漏判"
              }}会增加
              {{
                Math.max(suggestion.fp - report.fp, suggestion.fn - report.fn)
              }}
              个。
            </p>
            <button @click="save({ threshold: suggestion.threshold })">
              应用 {{ suggestion.threshold }}% 阈值
            </button>
          </template>
        </template>
        <p v-else>真人和疑似 AI 各需至少 10 个可参与过滤的已评分样本。</p>
        <small
          >仅用个人样本比较 1%～50%
          的阈值。计算时，误判真人的比率权重是漏判率的两倍。</small
        >
      </div>
      <details v-if="Object.keys(cfg.reviews).length">
        <summary>对比过滤阈值</summary>
        <p>同一批标注，分数低于阈值才会命中。</p>
        <div class="flex row" v-for="item in compared" :key="item.threshold">
          <b>{{ item.threshold }}%</b><span>命中 {{ item.tp }}</span
          ><span>误判 {{ item.fp }}</span
          ><span>漏判 {{ item.fn }}</span>
        </div>
      </details>
      <details>
        <summary>管理个人样本</summary>
        <div class="tools">
          <button :disabled="!entries.length" @click="backup">导出备份</button>
          <input
            hidden
            type="file"
            accept=".json"
            ref="upload"
            @change="restore"
          />
          <button @click="($refs.upload as HTMLInputElement).click()">
            导入备份
          </button>
        </div>
        <small
          >含 UID、昵称、头像标识和评分。导入仅新增，重复保留本机记录。</small
        >
        <p role="status">{{ message }}</p>
        <input
          class="search"
          type="search"
          placeholder="搜索昵称或 UID"
          v-model="search"
          aria-label="搜索个人样本"
        />
        <div class="tools">
          <select aria-label="筛选样本" v-model="category">
            <option value="all">全部 {{ entries.length }}</option>
            <option v-for="(title, key) in labels" :value="key">
              {{ title }}
            </option>
            <option value="误判">误判 {{ report.fp }}</option>
            <option value="漏判">漏判 {{ report.fn }}</option>
          </select>
          <select aria-label="样本排序" v-model="order">
            <option value="recent">最近标注</option>
            <option value="score">含人量升序</option>
            <option value="name">按昵称</option>
          </select>
        </div>
        <p v-if="!visible.length">没有符合条件的样本</p>
        <div
          v-for="[id, r] in visible.slice(0, limit)"
          :key="id"
          class="flex account"
        >
          <div>
            <AccountName
              :name="r.name || names['name:' + id] || '未知昵称'"
              :face="r.face || names['photo:' + id]"
            />
            <button
              v-if="!(r.face || names['photo:' + id])"
              :disabled="!!querying"
              @click="fillName(String(id))"
            >
              {{
                querying === String(id) ? "查询中…" : "向 B 站补全头像和昵称"
              }}
            </button>
            <small>UID {{ id }}</small>
            <small
              >{{ result(id) }} · 标注时基础分 {{ showScore(r.score) }}</small
            ><small>{{
              r.latest ? "最新基础分 " + showScore(r.latest.score) : "等待重访"
            }}</small>
          </div>
          <div class="edit-label">
            <select
              :aria-label="'修改标注 ' + id"
              :value="String(r.ai)"
              @change="changeLabel(id, $event)"
            >
              <option v-for="(title, key) in labels" :value="key">
                {{ title }}
              </option>
            </select>
            <button @click="forget(String(id))">撤销</button>
          </div>
        </div>
        <button v-if="visible.length > limit" @click="limit += 25">
          显示更多
        </button>
        <button v-if="entries.length" @click="clearReviews">
          清空个人样本
        </button>
      </details>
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
    <footer>{{ note || "悬停在标签上查看依据 · 不操作 B 站黑名单" }}</footer>
  </main>
</template>
<style>
* {
  box-sizing: border-box;
}
html {
  --thumb: #a8cee6;
  background: #edf7ff;
}
html::-webkit-scrollbar,
textarea::-webkit-scrollbar {
  width: 8px;
}
::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: var(--thumb);
  border: 1px solid transparent;
  background-clip: padding-box;
  border-radius: 12px;
}
::-webkit-scrollbar-thumb:hover {
  background-color: #62abd6;
}
html:has(.dark) {
  --thumb: #487a99;
  background: #102032;
}
@media (prefers-color-scheme: dark) {
  html:has(.auto) {
    --thumb: #487a99;
    background: #102032;
  }
}
.upgrade {
  background: var(--bg);
  border-radius: 10px;
  padding: 11px;
}
.upgrade {
  font-size: 13px;
  line-height: 1.6;
}
.upgrade > b {
  font-size: 14px;
}
.upgrade em {
  font-style: normal;
  color: var(--blue);
  font-weight: 600;
}
.upgrade p {
  margin: 5px 0;
  color: var(--ink);
}
.upgrade ol {
  font-size: 12px;
  color: var(--quiet);
  margin: 4px 0 10px;
  padding-left: 19px;
}
.upgrade li::marker {
  color: var(--blue);
  font-weight: 600;
}
.upgrade .saved-copy {
  background: var(--panel);
  border-radius: 10px;
  padding: 10px;
  margin: 10px 0;
}
.backup-counts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  text-align: center;
  margin: 10px 0 12px;
  font-size: 12px;
  color: var(--quiet);
}
.backup-counts span + span {
  border-left: 1px solid var(--soft);
}
.backup-counts b {
  display: block;
  color: var(--ink);
  font-size: 16px;
}
.upgrade button {
  white-space: nowrap;
  padding: 7px 3px;
  font-size: 12px;
}
.upgrade button:first-child {
  background: #0579bf;
  color: white;
}
.upgrade .transfer {
  margin: 9px 0 0;
  padding-top: 9px;
  border-top: 1px solid var(--soft);
  text-wrap: pretty;
}
.utilities {
  display: grid;
  gap: 13px;
  margin-top: 14px;
}
.utilities > .flex + .flex {
  padding-top: 12px;
  border-top: 1px solid var(--soft);
}
.utilities .tools {
  margin: 0;
}
.manual {
  display: inline-block;
  padding: 8px 10px;
  font: 600 13px system-ui;
  color: var(--blue);
  background: var(--soft);
  border-radius: 10px;
  text-decoration: none;
}
.manual:hover {
  text-decoration: underline;
}
body {
  margin: 0;
  font:
    14px/1.5 system-ui,
    sans-serif;
  width: 370px;
  max-width: 100%;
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
.mascot {
  object-fit: contain;
}
.mascot.paused {
  filter: grayscale(0.8);
  opacity: 0.65;
}
.welcome,
.display-options {
  background: var(--panel);
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 12px;
}
.welcome {
  font-size: 13px;
  border: 1px solid var(--soft);
}
.welcome ol {
  padding-left: 20px;
  line-height: 1.65;
  margin: 7px 0;
}
.welcome li + li {
  margin-top: 4px;
}
.display-options {
  background: var(--bg);
}
.preview {
  margin: 8px 0;
}
.preview span {
  background: #ffedc6;
  color: #874300;
  border-radius: 9px;
  padding: 3px 7px;
  font: 12px system-ui;
}
.preview .point {
  border-radius: 50%;
  padding: 4px;
  border: 4px solid #ffedc6;
  background: #874300;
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
.warning {
  color: #ad5011;
  background: #fff1d8;
  border-radius: 8px;
  padding: 6px 8px;
}
.legend {
  display: flex;
  justify-content: space-between;
  margin: 6px 0 12px;
  font-size: 11px;
}
.legend span {
  padding: 3px 5px;
  border-radius: 8px;
  background: #eef0f4;
  color: #505b68;
}
.legend span.selected {
  box-shadow: inset 0 0 0 1.5px currentColor;
  font-weight: 700;
}
.threshold {
  background: #fff;
  border-radius: 8px;
  padding: 1px 6px;
}
.legend span:nth-child(1) {
  background: #ffe3eb;
  color: #a01840;
}
.legend span:nth-child(2) {
  background: #ffedc6;
  color: #874300;
}
.legend span:nth-child(3) {
  background: #def3ff;
  color: #00618e;
}
.legend span:nth-child(4) {
  background: #d7f7e9;
  color: #006346;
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
button:disabled {
  opacity: 0.55;
  cursor: default;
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
.presets {
  border-top: 1px solid var(--soft);
  padding: 12px 0 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.presets button {
  background: transparent;
  color: var(--quiet);
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 20px;
  border: 1px solid transparent;
}
.presets button:hover {
  background: var(--soft);
}
.presets button[aria-pressed="true"] {
  border-color: var(--blue);
  color: var(--blue);
}
.smart-info {
  font-size: 12px;
  margin: 0 0 12px;
}
.guide {
  display: grid;
  gap: 8px;
  font-weight: 400;
  text-align: left;
  white-space: normal;
}
.guide > span:not(.tiers) {
  display: grid;
  grid-template-columns: 52px 1fr;
}
.guide strong {
  font-size: 13px;
  white-space: nowrap;
}
.guide strong {
  color: #97dfff;
}
.guide small {
  color: #dcf0ff;
  border-top: 1px solid #ffffff38;
  padding-top: 7px;
}
.tiers {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  text-align: center;
  background: #ffffff12;
  border-radius: 7px;
  padding: 6px 0;
}
.tiers span + span {
  border-left: 1px solid #ffffff38;
}
.tier {
  display: grid;
  grid-template-columns: 70px 1fr;
  gap: 4px;
  align-items: center;
  margin: 6px 0;
}
.tier b {
  background: var(--soft);
  text-align: center;
  border-radius: 5px;
  color: var(--blue);
}
.smart-info .flex {
  margin-bottom: 9px;
  text-align: right;
  font-weight: 600;
  color: var(--blue);
}
.smart-info p {
  margin: 5px 0;
  line-height: 1.6;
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
  margin: 8px 0 12px;
  padding: 9px 11px;
  background: var(--bg);
  border-radius: 12px;
}
.advice table {
  border-collapse: collapse;
  width: 100%;
  margin: 10px 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.advice th,
.advice td {
  padding: 6px 2px;
  text-align: center;
  border-bottom: 1px solid var(--panel);
}
.advice tr > :first-child {
  text-align: left;
}
.advice tr > :last-child {
  color: var(--blue);
  font-weight: 700;
}
.advice button {
  display: block;
  width: 100%;
  background: #0579bf;
  color: white;
  margin: 10px 0;
}
.advice small {
  display: block;
  line-height: 1.6;
  margin-top: 8px;
}
.suggest {
  background: var(--soft);
  padding: 11px;
  border-radius: 12px;
  margin-top: 10px;
}
.tools {
  display: flex;
  gap: 6px;
  margin: 9px 0;
}
.tools > * {
  flex: 1;
  min-width: 0;
}
.search {
  width: 100%;
  background: var(--panel);
  color: var(--ink);
  border: 1px solid var(--soft);
  border-radius: 9px;
  padding: 8px;
}
.account .edit-label {
  flex: 0 0 auto;
  display: grid;
  gap: 3px;
}
.edit-label button,
.edit-label select {
  padding: 5px;
  font-size: 12px;
}
summary {
  cursor: pointer;
  color: var(--blue);
  font-weight: 600;
}
</style>
