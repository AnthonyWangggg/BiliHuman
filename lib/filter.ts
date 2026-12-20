import { hoverDetails } from "./hover";
import { replyCounts, repeatedAnswers } from "./replies";
import {
  revise,
  labels,
  type Label,
  type Snapshot as ReviewScore,
} from "./review";
import { matchesFace, learn, type Faces } from "./avatar";

import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { settings } from "./config";
import {
  defaults,
  scoreTone,
  assess,
  listChange,
  type Settings,
  type Signal,
} from "./rules";
import { cardSelector, targets, type Target } from "./targets";
import { observeSpace } from "./observe";
import {
  nicknameEvidence,
  reviewPattern,
  day,
  type Profile,
  type History,
  type Sample,
} from "./evidence";

export function start(ctx: ContentScriptContext, cardsReady = () => true) {
  const space =
    location.hostname === "space.bilibili.com" ? observeSpace() : null;
  if (!space && !["www", "search"].includes(location.hostname.split(".")[0]!))
    return;
  let cfg: Settings;
  let faces: Faces = {};
  let history: History = {};
  let profiles: Record<string, Profile> = {};
  const cards = new Map<string, Signal>();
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
  const emptyCounts = () => ({
    total: 0,
    matched: 0,
    hidden: 0,
    marked: 0,
    folded: 0,
    concealed: 0,
  });
  let counts = emptyCounts();
  let frame = 0;
  function schedule() {
    if (frame || document.hidden || !ctx.isValid) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      refresh();
    });
  }
  // Document observers cannot see inside comment components. Rebind to
  // the live shadow trees during traversal and ignore our own controls.
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (
        (record.target instanceof Element &&
          record.target.closest(cardSelector)) ||
        record.type === "characterData"
      ) {
        schedule();
        return;
      }
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (
          !(node instanceof Element) ||
          node.matches(".bilihuman-control,.bilihuman-cover")
        )
          continue;
        if (
          record.target.getRootNode() instanceof ShadowRoot ||
          node.matches("bili-comments," + cardSelector) ||
          node.querySelector("bili-comments," + cardSelector)
        ) {
          schedule();
          return;
        }
      }
    }
  });
  browser.runtime.onMessage.addListener((msg, _sender, send) => {
    if (msg === "counts") send(counts);
  });
  const seenScores = new Map<string, string>();
  const rechecked = new Map<string, ReviewScore>();
  function reset() {
    cards.clear();
    observed.clear();
    seenScores.clear();
    rechecked.clear();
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
    source: string,
    replyCount: number,
  ) {
    const { el, id, anchor } = row;
    const avatar = matchesFace(
      row.face,
      faces,
      signal !== "none" ||
        nicknameEvidence(row.name ?? "").nick > 0 ||
        samples.some(
          (s) =>
            s.model ||
            s.role ||
            s.style ||
            s.summary ||
            s.fish ||
            s.signature ||
            s.coached ||
            s.keeper ||
            !!s.audit ||
            !!s.habit?.shape ||
            s.reflection,
        ),
      cfg.artwork,
    );
    const {
      action,
      basis,
      conflict,
      score,
      reason,
      baseline,
      listed,
      match,
      confidence,
      steps,
      observations,
      videos,
    } = assess(
      id,
      signal,
      cfg,
      samples,
      warning,
      row.name,
      avatar,
      undefined,
      source,
      row.vip,
      replyCount,
      row.verified,
    );
    // Cards often have no comment context. Never replace a reviewed
    // account's score with a sparse recommendation card estimate.
    if (
      cfg.reviews[id] &&
      !row.video &&
      (row.sample || signal !== "none" || warning)
    ) {
      if (!rechecked.has(id)) {
        rechecked.set(id, baseline);
      }
    }
    const hidden =
      !row.space && match && action !== "mark" && shown.get(el) !== id;
    if (match) counts.matched++;
    if (hidden) {
      counts.hidden++;
      if (action === "hide") counts.concealed++;
      else counts.folded++;
    } else if (match && (action === "mark" || row.space)) counts.marked++;
    const key = JSON.stringify([
      id,
      signal,
      reason,
      steps,
      cfg.reviews[id],
      cfg.threshold,
      score,
      confidence,
      listed,
      hidden,
      match,
      action,
      basis,
      cfg.action,
      row.sample?.generated,
      cfg.mode,
      cfg.labels,
      cfg.suspiciousOnly,
      cfg.labelStyle,
      row.name,
      row.face,
      row.level,

      row.face && !!faces[row.face],
    ]);
    const previous = rendered.get(el);
    if (previous?.key === key && previous.host.isConnected) return;
    previous?.remove();
    rendered.delete(el);
    if (
      !match &&
      (!cfg.labels ||
        (cfg.suspiciousOnly && (listed === "白名单" || (score ?? 50) >= 50)))
    )
      return;
    const host = document.createElement("span");
    host.className = "bilihuman-control";
    if (row.space) {
      host.classList.add("bilihuman-space");
      host.style.cssText =
        "display:inline-flex;flex:none;margin-inline-start:6px;align-items:center";
    }
    const root = host.attachShadow({ mode: "closed" });
    const hide = hidden && action === "hide";
    // Hide the thread shell as well, including its footer and separator.
    const target = hide && row.thread ? row.thread : el;
    const display = target.style.getPropertyValue("display"),
      priority = target.style.getPropertyPriority("display");
    const position = el.style.position;
    const adjust =
      row.video && !hidden && getComputedStyle(el).position === "static";
    if (row.space) el.append(host);
    else if (hidden) {
      if (row.video) {
        const compact = el.matches(".video-page-card-small");
        const cover = el.querySelector<HTMLElement>(
          ".bili-video-card__image,.bili-video-card__skeleton--cover,.pic,.cover",
        );
        const size = cover?.getBoundingClientRect();
        const ratio =
          size &&
          size.width &&
          size.height &&
          size.width / size.height > 1.25 &&
          size.width / size.height < 2.3
            ? size.width / size.height
            : 16 / 9;
        const color = scoreTone(score);
        const [base, ink] =
          color === "low"
            ? ["#fff0f5", "#bc3c67"]
            : color === "caution"
              ? ["#fff5df", "#9b5a0a"]
              : ["#edf5fb", "#57758c"];
        host.classList.add("bilihuman-cover");
        host.style.cssText =
          "display:grid;place-items:center;align-self:start;box-sizing:border-box;position:relative;border-radius:6px;min-width:0;width:" +
          (compact ? (size?.width || 141) + "px" : "100%") +
          ";max-width:100%;aspect-ratio:" +
          ratio +
          ";background:linear-gradient(140deg," +
          base +
          ",color-mix(in srgb," +
          base +
          " 92%," +
          ink +
          "));color:" +
          ink +
          ";container-type:inline-size;";
        if (compact) host.style.marginBottom = "12px";
        if (hide) {
          host.setAttribute("aria-hidden", "true");
          const icon = document.createElement("span");
          icon.style.cssText =
            "width:clamp(20px,13cqw,42px);aspect-ratio:1;opacity:.42;line-height:0";
          icon.innerHTML =
            '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l24 24M13 7c8-2 14 5 17 9l-4 5M7 10l-5 6c5 7 12 12 21 7M12 12a5 5 0 007 7"/></svg>';
          root.append(icon);
        } else {
          host.style.cursor = "pointer";
          host.addEventListener("click", (event) => {
            if (!event.isTrusted) return;
            event.stopPropagation();
            event.preventDefault();
            shown.set(el, id);
            refresh();
          });
        }
      }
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
      if (hide && !row.video) host.hidden = true;
      el.before(host);
    } else if (row.video) {
      if (adjust) el.style.position = "relative";
      host.style.cssText =
        "position:absolute;top:4px;left:4px;z-index:8;white-space:nowrap";
      el.append(host);
    } else if (anchor && !anchor.closest("a")?.parentElement?.closest("a")) {
      (anchor.closest("a") ?? anchor).after(host);
    } else el.before(host);
    const tint =
      match &&
      !row.space &&
      !row.video &&
      action !== "hide" &&
      score !== null &&
      score < cfg.threshold;
    const surface = hidden
      ? host
      : (el.shadowRoot?.querySelector<HTMLElement>("#main") ??
        el.shadowRoot?.querySelector<HTMLElement>("#body") ??
        el);
    const previousRadius = surface.style.borderRadius;
    const oldColor = surface.style.backgroundColor;
    const oldPriority = surface.style.getPropertyPriority("background-color");
    if (tint) {
      if (hidden) {
        host.style.cssText +=
          ";width:auto;box-sizing:border-box;border-radius:8px;padding-inline:6px;cursor:pointer;";
        host.addEventListener("click", (event) => {
          if (!event.isTrusted) return;
          event.stopPropagation();
          event.preventDefault();
          shown.set(el, id);
          refresh();
        });
      }
      surface.style.borderRadius = "8px";
      surface.style.setProperty(
        "background-color",
        score < 30
          ? "rgba(251, 114, 153, .13)"
          : score < 50
            ? "rgba(255, 176, 46, .14)"
            : score === 50
              ? "rgba(0,174,236,.10)"
              : "rgba(0,190,130,.1)",
        "important",
      );
    }
    const applied = surface.style.backgroundColor;
    rendered.set(el, {
      key,
      host,
      remove() {
        host.remove();
        if (tint && !hidden && surface.style.borderRadius === "8px")
          surface.style.borderRadius = previousRadius;
        if (tint && !hidden && surface.style.backgroundColor === applied) {
          if (oldColor)
            surface.style.setProperty(
              "background-color",
              oldColor,
              oldPriority,
            );
          else surface.style.removeProperty("background-color");
        }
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
.low{color:#a01840;background:#ffe3eb}
.caution{color:#874300;background:#ffedc6}
.neutral{color:#00618e;background:#def3ff}
.upper{color:#006346;background:#d7f7e9}
.unknown{color:#505b68;background:#eef0f4}
.matched{box-shadow:inset 0 0 0 1px currentColor}
button:hover{filter:brightness(.95)}
section{position:fixed;inset:auto;margin:0;padding:12px;white-space:normal;overflow-wrap:anywhere;background:#fff;color:#23405a;border:1px solid #c8e4ef;border-radius:14px;box-shadow:0 8px 30px #1233;font:13px/1.7 system-ui}
:host(.bilihuman-space)>button{font-weight:600;padding:4px 9px;border-radius:14px;box-shadow:0 1px 4px #1232}
:host(.bilihuman-cover)>button{display:flex;align-items:center;flex-direction:column;justify-content:center;gap:7px;border:0;background:none;color:inherit;box-shadow:none;max-width:100%;font:600 13px/1.4 system-ui}
:host(.bilihuman-cover)>button::after{content:"展开视频";font:12px system-ui;background:#ffffffb8;border-radius:14px;padding:4px 12px}
:host(.bilihuman-cover)>button:hover::after{background:white}
section{box-sizing:border-box;width:min(334px,calc(100vw - 12px));max-height:min(482px,calc(100vh - 16px));overflow:auto;overscroll-behavior:contain;text-align:left;text-shadow:none;letter-spacing:normal}
section::-webkit-scrollbar{width:7px}
section::-webkit-scrollbar-track{background:transparent;margin-block:12px}
section::-webkit-scrollbar-thumb{background:#c0dbe9;border-radius:8px;border:1px solid white}
section::-webkit-scrollbar-thumb:hover{background:#7dc6e7}
section::-webkit-scrollbar-button{display:none}
section footer{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 8px}
section button{display:block;width:100%;min-height:34px;margin:6px 0;border:1px solid #00aeec;border-radius:6px;background:#fff;color:#008fca;font:600 13px system-ui;box-shadow:0 1px 2px #1231;transition:background .12s}
section footer button{margin:0}
section footer button:nth-child(n+3){grid-column:1/-1}
section footer button:first-child{color:#fff;background:#fb7299;border-color:#fb7299}
section footer button:nth-child(2){background:#00aeec;color:white;border-color:#00aeec}
section .local{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
section .local button{flex:1 1 54px;white-space:normal;min-width:min(54px,100%);box-sizing:border-box;font-size:12px;min-height:29px;margin:0;padding:2px}
section button:hover{filter:brightness(.9)}
section button:focus-visible{outline:2px solid #166495;outline-offset:2px}
section button:active{transform:translateY(1px);box-shadow:none}
section button:disabled{opacity:.6;cursor:wait}
section header,section article{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
section header{font-weight:700;font-size:15px;flex-wrap:wrap}
section header b{white-space:normal;max-width:100%;box-sizing:border-box}
:host>button.dot{padding:0;width:16px;height:16px;font-size:0;border-radius:50%;vertical-align:middle}
button.dot::before{content:"";display:block;background:currentColor;border-radius:50%;width:8px;height:8px;margin:auto}
section b{font-variant-numeric:tabular-nums;white-space:nowrap;border-radius:6px;padding:0 5px}
section small{display:block;font-size:12px;line-height:1.6;color:#546a80;margin:4px 0 8px}
section article{display:grid;grid-template-columns:minmax(0,1fr) max-content;overflow-wrap:anywhere;padding:4px 0;border-top:1px solid #e6eef6}
section article strong{white-space:nowrap;word-break:normal;text-align:right;font-variant-numeric:tabular-nums}
section .negative{color:#ad2149}
section .positive{color:#007354}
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
      (row.sample?.generated ? "疑似 AI 生成 · " : "") +
      (conflict ? "证据冲突 · " : "") +
      (warning ? "B站疑似 AI · " : "") +
      (score !== null && confidence !== "高" ? "含人量初估 " : "含人量 ") +
      (score === null ? "未知" : score + "%");
    const status =
      cfg.action === "smart" && match
        ? row.space || action === "mark"
          ? " · 仅标记"
          : " · 已展开"
        : "";
    const compact = !hidden && cfg.labelStyle !== "full";
    const dot =
      compact &&
      cfg.labelStyle === "dot" &&
      !row.sample?.generated &&
      !conflict &&
      !warning &&
      !listed;
    const short = label.replace(/含人量(?:初估)? /, "");
    const badge = button(
      root,
      hidden
        ? row.video
          ? listed || label
          : "已折叠 · " + (listed || label) + " · 展开"
        : dot
          ? ""
          : compact
            ? short + (listed ? " · " + listed : "")
            : label + (listed ? " · " + listed : "") + status,
      () => {
        if (hidden) {
          shown.set(el, id);
          refresh();
          return;
        }
        openDetails();
      },
    );
    host.setAttribute("aria-label", hidden ? label : label + status);
    badge.className =
      scoreTone(score) + (match ? " matched" : "") + (dot ? " dot" : "");
    badge.setAttribute(
      "aria-label",
      hidden
        ? "已折叠，点击展开 · " + label
        : label + status + (listed ? " · " + listed : ""),
    );
    host.dataset.labelStyle = hidden
      ? "fold"
      : dot
        ? "dot"
        : compact
          ? "percent"
          : "full";
    const panel = document.createElement("section");
    panel.popover = "auto";
    root.append(panel);
    const openDetails = hoverDetails(badge, panel);
    function line(tag: string, text: string, parent: HTMLElement = panel) {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    }
    const header = line("header", row.name || "账号评分");
    line("b", label, header).className = scoreTone(score);
    line(
      "small",
      "UID " +
        id +
        " · " +
        confidence +
        "置信度 · " +
        observations +
        " 条评论 / " +
        videos +
        " 个视频",
    );
    if (row.sample?.generated)
      line("small", "本条评论自述由 AI 生成，仅标记内容，不参与账号评分。");
    if (row.level !== undefined)
      line(
        "small",
        "Lv" +
          row.level +
          " · 等级不增减分" +
          (reviewPattern(samples, row.level)
            ? " · 跨视频重复，建议核对签名"
            : ""),
      );
    if (score === null) line("p", "暂无可计分的资料或评论，保留未知。");
    else {
      line("strong", "50%", line("article", "起始分"));
      for (const { label: rule, delta } of steps) {
        line(
          "strong",
          (delta > 0 ? "+" : "") + delta,
          line("article", rule),
        ).className = delta > 0 ? "positive" : delta < 0 ? "negative" : "";
      }
      if (!steps.length) line("small", "线索不足，维持起始分 50%。");
      line("strong", score + "%", line("article", "最终含人量"));
    }
    const policy =
      listed ||
      (signal === "mixed" && !cfg.mixed
        ? "未开启混合过滤"
        : score === null
          ? "未知放行"
          : cfg.action === "smart" && score >= 50
            ? "智能模式保护中性及以上评分"
            : (match ? "低于" : "未低于") + "阈值 " + cfg.threshold + "%");
    line(
      "small",
      policy +
        " · " +
        (match
          ? row.space || action === "mark"
            ? "仅标记"
            : hidden
              ? "已过滤"
              : "临时展开"
          : "放行") +
        " · 分数越低，AI 线索越多",
    );

    if (cfg.action === "smart" && match && !row.space)
      line(
        "small",
        "智能判断 · " +
          basis +
          " → " +
          (action === "hide" ? "隐藏" : action === "fold" ? "折叠" : "仅标记"),
      );
    if (
      cfg.action === "smart" &&
      match &&
      !listed &&
      !row.space &&
      !conflict &&
      signal !== "mixed" &&
      action === "mark" &&
      confidence === "低"
    )
      line(
        "small",
        observations < 3
          ? "目前仅观察到 " + observations + " 条独立评论，缺少相互印证的线索。"
          : "已观察到至少 3 条评论，但缺少重复行为或相互印证的线索。",
      );
    const actions = line("footer", "");
    for (const [kind, name] of [
      ["block", "屏蔽"],
      ["allow", "放行"],
      ["remove", "移出名单"],
    ] as const) {
      if (kind === "remove" && !listed) continue;
      button(actions, name, async () => {
        shown.delete(el);
        await browser.storage.local.set({
          ...listChange(await settings(), [id], kind),
          ...(kind !== "remove" && row.face
            ? { ["photo:" + id]: row.face }
            : {}),
          ...(kind !== "remove" && row.name
            ? { ["name:" + id]: row.name }
            : {}),
        });
        if (kind === "remove")
          await browser.storage.local.remove(["name:" + id, "photo:" + id]);
        panel.hidePopover();
        refresh();
      });
    }
    const review = cfg.reviews[id];
    line(
      "small",
      review
        ? "本机已标注 · " + labels[String(review.ai) as keyof typeof labels]
        : "个人标注 · 仅保存在本机",
    );
    const localActions = line("div", "");
    localActions.className = "local";
    async function record(ai?: Label) {
      const { reviews } = await settings();
      await browser.storage.local.set({
        reviews: revise(
          reviews,
          id,
          ai === undefined
            ? undefined
            : {
                ...baseline,
                ai,
                at: Date.now(),
                name: row.name || "",
                face: row.face || "",
              },
        ),
      });
      panel.hidePopover();
    }
    if (review) button(localActions, "撤销标注", () => record());
    else {
      button(localActions, "真人", () => record(false)).title = "标为真人";
      button(localActions, "疑似 AI", () => record(true)).title = "标为疑似 AI";
      button(localActions, "混合", () => record("mixed")).title =
        "标为人机混合运营";
      button(localActions, "待定", () => record("unsure")).title = "暂不确定";
    }
    if (!row.space && !hidden && match && action !== "mark")
      button(panel, "收起", () => {
        shown.delete(el);
        refresh();
      });
    if (!row.space && cfg.mode === "manual" && !listed) {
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
    const face = row.face;
    if (face && !faces[face]) {
      const add = button(localActions, "头像参考", async () => {
        add.disabled = true;
        try {
          const vector = await learn(face);
          const saved =
            ((await browser.storage.local.get("faces")).faces as Faces) ?? {};
          await browser.storage.local.set({
            faces: Object.fromEntries(
              [...Object.entries(saved), [face, vector]].slice(-24),
            ),
          });
        } catch {
          add.textContent = "读取失败";
          add.disabled = false;
        }
      });
      add.title = "从 B 站图片服务读取头像，启用疑似账号的相似头像比对";
    }
    if (row.space) return;
    const link = document.createElement("a");
    link.textContent = "打开空间核对 B 站提示 ↗";
    link.href = "https://space.bilibili.com/" + id;
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    link.style.cssText = "display:block;color:#008fca;margin-top:6px";
    link.addEventListener("click", (event) => event.stopPropagation());
    panel.append(link);
  }
  function refresh() {
    if (!cfg || !ctx.isValid) return;
    if (current !== location.href) {
      current = location.href;
      reset();
    }
    observer.disconnect();
    counts = emptyCounts();
    if (!cfg.enabled) {
      reset();
      return;
    }
    if (!space && cfg.comments && location.pathname.startsWith("/video/"))
      observer.observe(document, { childList: true, subtree: true });
    const rows = space
      ? space()
      : targets(cfg.comments, cfg.videos && cardsReady(), observer, cards);
    const countsByAuthor = replyCounts(rows);
    const updates: Record<string, string> = {};
    for (const { id, name, face } of rows) {
      if (
        face &&
        !names["photo:" + id] &&
        (cfg.block.includes(id) || cfg.allow.includes(id))
      )
        updates["photo:" + id] = face;
      if (
        name &&
        !names[id] &&
        (cfg.block.includes(id) || cfg.allow.includes(id))
      )
        updates["name:" + id] = name;
    }
    if (Object.keys(updates).length) void browser.storage.local.set(updates);
    const missing = rows.filter(
      (r) =>
        cfg.reviews[r.id] &&
        ((r.name && !cfg.reviews[r.id]?.name) ||
          (r.face && !cfg.reviews[r.id]?.face)),
    );
    const found = new Set(rows.map((r) => r.el));
    for (const [el, item] of rendered)
      if (!found.has(el)) {
        item.remove();
        rendered.delete(el);
      }
    const signals = new Map<string, Signal>();
    const answers = repeatedAnswers(rows);
    const local = new Map<string, Sample[]>();
    const batch: [string, Sample][] = [];
    for (const { id, sample } of rows) {
      if (!sample || sample.generated) continue;
      local.set(id, [
        ...(local.get(id) ?? []),
        answers.has(id) ? { ...sample, qa: answers.get(id) } : sample,
      ]);
      const key = id + ":" + sample.key;
      if (cfg.remember && batch.length < 600 && !observed.has(key)) {
        observed.add(key);
        const prior = history[id]?.samples.find((s) => s.key === sample.key);
        if (
          !prior ||
          (sample.requester && !prior.requester) ||
          (sample.minute !== undefined && prior.minute === undefined) ||
          (sample.selfModel && !prior.selfModel) ||
          (sample.corner && !prior.corner) ||
          (sample.performance && !prior.performance) ||
          (sample.cadence && sample.cadence !== prior.cadence) ||
          (sample.acting && sample.acting !== prior.acting) ||
          (sample.details && sample.details.join() !== prior.details?.join()) ||
          (sample.role && !prior.role) ||
          (sample.master && !prior.master) ||
          (sample.fish && !prior.fish) ||
          (sample.accepted && !prior.accepted) ||
          (sample.pledge && !prior.pledge) ||
          (sample.banter && !prior.banter) ||
          (sample.reread && !prior.reread) ||
          (sample.rice && !prior.rice) ||
          (sample.linked && !prior.linked) ||
          (sample.report && !prior.report) ||
          (sample.layout && !prior.layout) ||
          (sample.styleKey && !prior.styleKey) ||
          (sample.terse && !prior.terse) ||
          (sample.audit && sample.audit !== prior.audit) ||
          (sample.replyEdit && !prior.replyEdit) ||
          (sample.expansion && !prior.expansion)
        )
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
      const card = cards.get(row.id);
      const signal =
        [
          row.space ? row.signal : undefined,
          card,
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
      paint(
        row,
        signal,
        samples,
        !!row.warning || !!fresh?.warning,
        card && signal === card
          ? "悬浮名片签名"
          : row.space || signal === fresh?.signal
            ? "空间签名"
            : valid && signal === saved.signal
              ? "公开名片签名"
              : "评论区签名",
        countsByAuthor.get(row.id)?.size ?? 0,
      );
      if (
        !row.space &&
        cfg.mode === "smart" &&
        !valid &&
        !attempted.has(row.id) &&
        !fresh?.warning &&
        (["hint", "guardian", "badge"].includes(signal) ||
          samples.some(
            (s) =>
              s.model ||
              s.role ||
              s.signature ||
              s.fish ||
              s.coached ||
              s.audit,
          ) ||
          reviewPattern(samples, row.level)) &&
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
    const scores = new Map(
      [...rechecked].filter(([id, value]) => {
        const key = JSON.stringify(value);
        if (seenScores.get(id) === key) return false;
        seenScores.set(id, key);
        return true;
      }),
    );
    rechecked.clear();
    if (missing.length || scores.size)
      void settings().then(({ reviews }) => {
        let changed = false;
        for (const { id, name, face } of missing) {
          const item = reviews[id];
          if (item && face && !item.face) {
            item.face = face;
            changed = true;
          }
          if (item && name && !item.name) {
            item.name = name;
            changed = true;
          }
        }
        for (const [id, latest] of scores) {
          const item = reviews[id];
          if (item && JSON.stringify(item.latest) !== JSON.stringify(latest)) {
            item.latest = latest;
            changed = true;
          }
        }
        if (changed) return browser.storage.local.set({ reviews });
      });
  }
  let loadGeneration = 0,
    loadedGeneration = 0;
  async function load() {
    const generation = ++loadGeneration;
    const data = await browser.storage.local.get([
      ...Object.keys(defaults),
      "profiles",

      "faces",
      "history",
      "cache",
    ]);
    if (generation !== loadGeneration || !ctx.isValid) return;
    const next = {
      ...defaults,
      ...Object.fromEntries(
        Object.keys(defaults)
          .filter((key) => key in data)
          .map((key) => [key, data[key]]),
      ),
    } as Settings;
    if (cfg && (cfg.action !== next.action || cfg.threshold !== next.threshold))
      shown = new WeakMap();
    const ids = [...next.allow, ...next.block];
    const stored = ids.length
      ? await browser.storage.local.get(
          ids.flatMap((id) => ["name:" + id, "photo:" + id]),
        )
      : {};
    if (generation !== loadGeneration || !ctx.isValid) return;
    loadedGeneration = generation;
    cfg = next;

    faces = (data.faces as Faces) ?? {};
    history = cfg.remember ? ((data.history as History) ?? {}) : {};
    profiles = (data.profiles as Record<string, Profile>) ?? {};
    cache = (data.cache as typeof cache) ?? {};
    names = Object.fromEntries(
      ids.map((id) => [id, stored["name:" + id] as string]),
    );
    Object.assign(names, stored);
    refresh();
  }
  function changed(
    changes: Record<string, { newValue?: unknown }>,
    area: string,
  ) {
    if (area !== "local") return;
    const keys = Object.keys(changes);
    if (
      cfg &&
      loadedGeneration === loadGeneration &&
      keys.length === 1 &&
      changes.history
    ) {
      history = cfg.remember
        ? ((changes.history.newValue as History) ?? {})
        : {};

      schedule();
      return;
    }
    if (
      keys.some(
        (k) =>
          Object.hasOwn(defaults, k) ||
          ["history", "profiles", "faces", "cache"].includes(k) ||
          k.startsWith("photo:") ||
          k.startsWith("name:"),
      )
    )
      void load();
  }
  browser.storage.onChanged.addListener(changed);
  ctx.onInvalidated(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    browser.storage.onChanged.removeListener(changed);
    reset();
  });
  ctx.addEventListener(document, "visibilitychange", schedule);
  void load();
  ctx.setInterval(() => {
    if (!document.hidden) refresh();
  }, 2000);
  return schedule;
}
