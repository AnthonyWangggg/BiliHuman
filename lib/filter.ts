import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { settings } from "./config";
import { assess, listChange, type Settings, type Signal } from "./rules";
import { targets, type Target } from "./targets";
import { observeSpace } from "./observe";
import { day, type Profile, type History, type Sample } from "./evidence";

export function start(ctx: ContentScriptContext) {
  if (location.hostname === "space.bilibili.com") return observeSpace(ctx);
  if (!["www", "search"].includes(location.hostname.split(".")[0]!)) return;
  let cfg: Settings;
  let history: History = {};
  let profiles: Record<string, Profile> = {};
  const observed = new Set<string>();
  let cache: Record<string, { signal: Signal; at: number }> = {};
  let current = location.href;
  let lastSmart = 0;
  let names: Record<string, string> = {};
  const rendered = new Map<
    HTMLElement,
    { key: string; host: HTMLElement; remove: () => void }
  >();
  let shown = new WeakMap<HTMLElement, string>();
  const attempted = new Set<string>();
  let counts = { total: 0, matched: 0, hidden: 0 };
  browser.runtime.onMessage.addListener((msg, _sender, send) => {
    if (msg === "counts") send(counts);
  });
  function reset() {
    shown = new WeakMap();
    attempted.clear();
    for (const item of rendered.values()) item.remove();
    rendered.clear();
  }
  function paint(
    row: Target,
    signal: Signal,
    samples: Sample[],
    warning: boolean,
  ) {
    const { el, id, anchor } = row;
    const { score, reason, listed, match, confidence } = assess(
      id,
      signal,
      cfg,
      samples,
      warning,
    );
    const hidden = match && cfg.action !== "mark" && shown.get(el) !== id;
    if (match) counts.matched++;
    if (hidden) counts.hidden++;
    const key = JSON.stringify([
      id,
      signal,
      reason,
      score,
      confidence,
      listed,
      hidden,
      match,
      cfg.action,
      cfg.mode,
      cfg.labels,
      row.name,
    ]);
    const previous = rendered.get(el);
    if (previous?.key === key && previous.host.isConnected) return;
    previous?.remove();
    rendered.delete(el);
    if (!match && !cfg.labels) return;
    const host = document.createElement("span");
    host.className = "bilihuman-control";
    const root = host.attachShadow({ mode: "closed" });
    const hide = hidden && cfg.action === "hide";
    // Hide the thread shell as well, including its footer and separator.
    const target = hide && row.thread ? row.thread : el;
    const display = target.style.getPropertyValue("display"),
      priority = target.style.getPropertyPriority("display");
    const position = el.style.position;
    const adjust =
      row.video && !hidden && getComputedStyle(el).position === "static";
    if (hidden) {
      if (!hide && !row.video) {
        const offset = anchor
          ? anchor.getBoundingClientRect().left -
            el.getBoundingClientRect().left
          : 0;
        const indent =
          offset > 0 && offset < 150 ? offset : row.thread ? 80 : 34;
        host.style.cssText =
          "display:block;width:fit-content;margin-inline-start:" +
          indent +
          "px;padding-block:" +
          (row.thread ? "14px 6px" : "7px");
      }
      target.style.setProperty("display", "none", "important");
      if (hide) host.hidden = true;
      el.before(host);
    } else if (row.video) {
      if (adjust) el.style.position = "relative";
      host.style.cssText =
        "position:absolute;top:4px;left:4px;z-index:8;white-space:nowrap";
      el.append(host);
    } else if (anchor && !anchor.closest("a")?.parentElement?.closest("a")) {
      (anchor.closest("a") ?? anchor).after(host);
    } else el.before(host);
    rendered.set(el, {
      key,
      host,
      remove() {
        host.remove();
        if (adjust && el.style.position === "relative")
          el.style.position = position;
        if (hidden && target.style.display === "none") {
          if (display) target.style.setProperty("display", display, priority);
          else target.style.removeProperty("display");
        }
      },
    });
    if (hide) return;
    const style = document.createElement("style");
    style.textContent = `
:host{display:inline-block;position:static;vertical-align:middle;line-height:1.45;z-index:auto}
button{font:12px system-ui;cursor:pointer;border:0;border-radius:9px;background:#e5f6ff;color:#006899;padding:3px 7px;margin:2px}
button:hover{background:#caefff}
.hot{color:#aa3159;background:#ffe4ee}
section{position:fixed;inset:auto;margin:0;padding:12px;width:232px;background:#fff;color:#23405a;border:1px solid #c8e4ef;border-radius:14px;box-shadow:0 8px 30px #1233;font:13px/1.7 system-ui}
p{margin:0 0 6px;white-space:pre-line}`;
    root.append(style);
    function button(
      parent: ShadowRoot | HTMLElement,
      text: string,
      fn: () => void,
    ) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (e.isTrusted) fn();
      });
      parent.append(b);
      return b;
    }
    const label =
      (warning ? "B站疑似 AI · " : "") +
      (score !== null && confidence !== "高" ? "含人量初估 " : "含人量 ") +
      (score === null ? "未知" : score + "%");
    const badge = button(
      root,
      hidden
        ? "已折叠 · " + (listed || label) + " · 展开"
        : label + (listed ? " · " + listed : ""),
      () => {
        if (hidden) {
          shown.set(el, id);
          refresh();
          return;
        }
        const rect = badge.getBoundingClientRect();
        panel.style.left =
          Math.max(4, Math.min(innerWidth - 265, rect.left)) + "px";
        panel.style.top =
          Math.max(4, Math.min(innerHeight - 278, rect.bottom + 4)) + "px";
        panel.togglePopover();
      },
    );
    badge.title = reason + " · UID " + id;
    if (match) badge.className = "hot";
    const panel = document.createElement("section");
    panel.style.cssText =
      "max-height:min(242px, calc(100vh - 40px));overflow:auto";
    panel.popover = "auto";
    root.append(panel);
    const detail = document.createElement("p");
    detail.textContent =
      (row.name ? row.name + " · " : "") +
      "UID " +
      id +
      " · " +
      label +
      "\n" +
      reason +
      " · " +
      confidence +
      "置信度\n规则参考值，非真人概率";
    panel.append(detail);
    for (const [kind, name] of [
      ["block", "屏蔽"],
      ["allow", "放行"],
      ["remove", "移出名单"],
    ] as const) {
      if (kind === "remove" && !listed) continue;
      button(panel, name, async () => {
        shown.delete(el);
        await browser.storage.local.set({
          ...listChange(await settings(), [id], kind),
          ...(kind !== "remove" && row.name
            ? { ["name:" + id]: row.name }
            : {}),
        });
        if (kind === "remove") await browser.storage.local.remove("name:" + id);
        panel.hidePopover();
        refresh();
      });
    }
    if (match && cfg.action !== "mark")
      button(panel, "收起", () => {
        shown.delete(el);
        refresh();
      });
    if (cfg.mode === "manual" && !listed) {
      const lookup = button(panel, "查询公开资料", async () => {
        lookup.disabled = true;
        const status = await browser.runtime.sendMessage({
          type: "lookup",
          mode: "manual",
          id,
        });
        lookup.textContent =
          (
            {
              ok: "已查询",
              cached: "缓存有效",
              wait: "稍后再试",
              permission: "请重新授权",
            } as Record<string, string>
          )[status] ?? "查询失败";
        lookup.disabled = false;
      });
    }
    const link = document.createElement("a");
    link.textContent = "打开空间核对 B 站提示 ↗";
    link.href = "https://space.bilibili.com/" + id;
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    link.style.cssText = "display:block;color:#006899;margin-top:6px";
    link.addEventListener("click", (event) => event.stopPropagation());
    panel.append(link);
  }
  function refresh() {
    if (!cfg || !ctx.isValid) return;
    if (current !== location.href) {
      current = location.href;
      reset();
    }
    counts = { total: 0, matched: 0, hidden: 0 };
    if (!cfg.enabled) {
      reset();
      return;
    }
    const rows = targets(cfg.comments, cfg.videos);
    const updates: Record<string, string> = {};
    for (const { id, name } of rows) {
      if (
        name &&
        !names[id] &&
        (cfg.block.includes(id) || cfg.allow.includes(id))
      )
        updates["name:" + id] = name;
    }
    if (Object.keys(updates).length) void browser.storage.local.set(updates);
    const found = new Set(rows.map((r) => r.el));
    for (const [el, item] of rendered)
      if (!found.has(el)) {
        item.remove();
        rendered.delete(el);
      }
    const signals = new Map<string, Signal>();
    const local = new Map<string, Sample[]>();
    const batch: [string, Sample][] = [];
    for (const { id, sample } of rows) {
      if (!sample) continue;
      local.set(id, [...(local.get(id) ?? []), sample]);
      const key = id + ":" + sample.key;
      if (cfg.remember && batch.length < 600 && !observed.has(key)) {
        observed.add(key);
        if (!history[id]?.samples.some((s) => s.key === sample.key))
          batch.push([id, sample]);
      }
    }
    if (batch.length)
      void browser.runtime.sendMessage({ type: "observations", batch });
    for (const row of rows)
      if (row.signal !== "none") signals.set(row.id, row.signal);
    counts.total = rows.length;
    for (const row of rows) {
      const saved = cache[row.id];
      const valid =
        cfg.mode !== "passive" && saved && Date.now() - saved.at < 86400000;
      const profile = profiles[row.id];
      const fresh =
        profile && Date.now() - profile.at < day ? profile : undefined;
      const signal =
        [
          fresh?.signal,
          valid ? saved.signal : undefined,
          signals.get(row.id),
        ].find((s) => s && s !== "none") ?? "none";
      const samples = [
        ...(history[row.id]?.samples ?? []).filter(
          (s) => Date.now() - s.at < 7 * day,
        ),
        ...(local.get(row.id) ?? []),
      ];
      paint(row, signal, samples, !!fresh?.warning);
      if (
        cfg.mode === "smart" &&
        !valid &&
        !attempted.has(row.id) &&
        !fresh?.warning &&
        (["hint", "badge"].includes(signal) ||
          samples.some((s) => s.model || s.role)) &&
        !cfg.allow.includes(row.id) &&
        !cfg.block.includes(row.id) &&
        Date.now() - lastSmart > 30000
      ) {
        attempted.add(row.id);
        lastSmart = Date.now();
        void browser.runtime.sendMessage({
          type: "lookup",
          mode: "smart",
          id: row.id,
        });
      }
    }
  }
  async function load() {
    cfg = await settings();
    const data = await browser.storage.local.get(["profiles", "history"]);
    history = cfg.remember ? ((data.history as History) ?? {}) : {};
    profiles = (data.profiles as Record<string, Profile>) ?? {};
    const ids = [...cfg.allow, ...cfg.block];
    const stored = await browser.storage.local.get(
      ids.map((id) => "name:" + id),
    );
    names = Object.fromEntries(
      ids.map((id) => [id, stored["name:" + id] as string]),
    );
    cache =
      ((await browser.storage.local.get("cache")).cache as typeof cache) ?? {};
    refresh();
  }
  function changed(_changes: unknown, area: string) {
    if (area === "local") void load();
  }
  browser.storage.onChanged.addListener(changed);
  ctx.onInvalidated(() => {
    browser.storage.onChanged.removeListener(changed);
    reset();
  });
  void load();
  ctx.setInterval(() => {
    if (!document.hidden) refresh();
  }, 2000);
}
