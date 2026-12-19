import { author, uid } from "./data";
import { area } from "./sites";
import type { Signal } from "./rules";
import { accountLevel, validSample, type Sample } from "./evidence";
export interface Target {
  el: HTMLElement;
  rid?: string;
  parent?: string;
  pointsAtAuthor?: boolean;
  id: string;
  signal: Signal;
  anchor?: HTMLElement;
  video?: boolean;
  space?: boolean;
  warning?: boolean;
  thread?: HTMLElement;
  name?: string;
  face?: string;
  verified?: boolean;
  vip?: boolean;
  level?: number;
  sample?: Sample;
}
function identity(el: Element) {
  let result:
    | {
        id: string;
        rid?: string;
        parent?: string;
        pointsAtAuthor?: boolean;
        signal: Signal;
        face?: string;
        verified?: boolean;
        vip?: boolean;
        level?: number;
        name?: string;
        sample?: Sample;
      }
    | undefined;
  function receive(e: Event) {
    const raw = (e as CustomEvent).detail;
    if (typeof raw !== "string" || raw.length > 1300) return;
    try {
      const [id, s, name, sample, face, vip, level, link, verified] =
        JSON.parse(raw);
      if (
        typeof id === "string" &&
        uid(id) &&
        [
          "none",
          "auto",
          "mixed",
          "manual",
          "guardian",
          "guardianAI",
          "hint",
          "badge",
        ].includes(s)
      )
        result = {
          id,
          signal: s,
          rid: uid(link?.rid),
          parent: uid(link?.parent),
          pointsAtAuthor: link?.pointsAtAuthor === true,
          vip: vip === true,
          verified: verified === true,
          level: accountLevel(level),
          face:
            typeof face === "string" &&
            /^[a-f0-9]{32,64}\.(jpg|png|webp|jpeg)$/.test(face)
              ? face
              : undefined,
          sample: validSample(sample) ? sample : undefined,
          name: typeof name === "string" ? name.trim().slice(0, 48) : undefined,
        };
    } catch {}
  }
  el.addEventListener("bilihuman:identity", receive, { once: true });
  el.dispatchEvent(new Event("bilihuman:member", { composed: true }));
  el.removeEventListener("bilihuman:identity", receive);
  return result;
}
const protectedArea =
  "header,nav,[role=banner],[role=navigation],#biliMainHeader,#bili-header,.bili-header,.bili-header__bar,.international-header,#bilibili-player,.bpx-player-container";
function protectedNode(el: Element) {
  for (;;) {
    if (el.closest(protectedArea)) return true;
    const root = el.getRootNode();
    if (!(root instanceof ShadowRoot)) return false;
    el = root.host;
  }
}
export function targets(
  comments: boolean,
  videos: boolean,
  observer?: MutationObserver,
) {
  const page = area(new URL(location.href));
  const rows: Target[] = [];
  if (videos && ["首页", "搜索", "视频"].includes(page)) {
    const selector =
      ".bili-video-card,.video-item,.video-card,.video-page-card-small";
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (protectedNode(el) || el.querySelector(protectedArea)) continue;
      if (el.querySelector(selector) || !el.querySelector('a[href*="/video/"]'))
        continue;
      const links = [
        ...el.querySelectorAll<HTMLAnchorElement>(
          'a[href*="space.bilibili.com/"]',
        ),
      ].filter((a) => author(a.href));
      const ids = new Set(links.map((a) => author(a.href)));
      const id = author(links[0]?.href ?? "");
      if (id && ids.size === 1)
        rows.push({
          el,
          id,
          signal: "none",
          video: true,
          name: links
            .map(
              (a) =>
                a
                  .querySelector(".bili-video-card__info--author,.name")
                  ?.textContent?.trim() || a.textContent?.trim(),
            )
            .find(Boolean)
            ?.slice(0, 48),
        });
    }
  }
  if (comments && page === "视频") {
    function visit(root: ShadowRoot) {
      observer?.observe(root, { childList: true, subtree: true });
      for (const node of root.querySelectorAll<HTMLElement>("*")) {
        if (node.classList.contains("bilihuman-control")) continue;
        const reply = node.localName === "bili-comment-reply-renderer";
        if (reply || node.localName === "bili-comment-thread-renderer") {
          const info = identity(node);
          if (info) {
            const el = reply
              ? node
              : node.shadowRoot?.querySelector<HTMLElement>(
                  "bili-comment-renderer",
                );
            if (!el) {
              if (node.shadowRoot) visit(node.shadowRoot);
              continue;
            }
            const user = el.shadowRoot?.querySelector("bili-comment-user-info");
            const anchor =
              user?.shadowRoot?.querySelector<HTMLElement>(
                '#user-name,.user-name,a[href*="space.bilibili.com/"]',
              ) ?? undefined;
            rows.push({
              el,
              ...info,
              anchor,
              thread: reply ? undefined : node,
              name: info.name || anchor?.textContent?.trim().slice(0, 48),
            });
          }
        }
        if (node.shadowRoot) visit(node.shadowRoot);
      }
    }
    for (const container of document.querySelectorAll("bili-comments"))
      if (container.shadowRoot && !protectedNode(container))
        visit(container.shadowRoot);
  }
  return rows;
}
