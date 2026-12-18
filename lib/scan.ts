import { author, empty, member, uid } from "./data";
import { area } from "./sites";
import { platformWarning } from "./evidence";

function linkId(row: Element) {
  for (const link of row.querySelectorAll<HTMLAnchorElement>(
    'a[href*="space.bilibili.com/"]',
  )) {
    const id = author(link.href);
    if (id) return id;
  }
}
export function scan() {
  const result = empty();
  const page = area(new URL(location.href));
  if (page === "消息") {
    for (const row of document.querySelectorAll(
      ".list-item,.session-item,[data-talkid],[data-talk-id]",
    )) {
      if (
        row.parentElement?.closest(
          ".list-item,.session-item,[data-talkid],[data-talk-id]",
        )
      )
        continue;
      result.sessions++;
      if (
        uid(row.getAttribute("data-talkid")) ||
        uid(row.getAttribute("data-talk-id")) ||
        linkId(row)
      )
        result.contacts++;
    }
    return result;
  }
  if (page === "空间") {
    result.warnings = Number(
      platformWarning(
        document.querySelector(".space-notice .space-notice-text")?.textContent,
      ),
    );
    result.profile = Number(!!author(location.href));
    result.bio = Number(
      !!document
        .querySelector(
          ".header-sign,.h-sign,.upinfo-sign,.user-sign,.user-info__sign",
        )
        ?.textContent?.trim(),
    );
    result.posts = new Set(
      [
        ...document.querySelectorAll<HTMLAnchorElement>(
          '.video-card a[href*="/video/"],.bili-video-card a[href*="/video/"],.small-item a[href*="/video/"],.cover-container[href*="/video/"]',
        ),
      ].map((a) => a.pathname),
    ).size;
    if (
      [
        ...document.querySelectorAll(
          ".h .official,.upinfo .official,.user-info .official",
        ),
      ].some((e) =>
        /^(AI智能体|AI 智能体|智能体账号)$/.test(e.textContent?.trim() ?? ""),
      )
    )
      result.badges++;
  }
  if (page === "首页" || page === "搜索") {
    for (const card of document.querySelectorAll(
      ".bili-video-card,.video-item,.video-card",
    )) {
      if (
        card.querySelector(".bili-video-card,.video-item,.video-card") ||
        !card.querySelector('a[href*="/video/"]')
      )
        continue;
      result.cards++;
      if (linkId(card)) result.owners++;
    }
  }
  if (page === "视频") {
    function walk(root: Document | ShadowRoot) {
      for (const el of root.querySelectorAll("*")) {
        const reply = el.localName === "bili-comment-reply-renderer";
        if (reply || el.localName === "bili-comment-thread-renderer") {
          const m = member((el as Element & { data?: unknown }).data);
          result[reply ? "replies" : "roots"]++;
          if (m.id) result[reply ? "replyIds" : "rootIds"]++;
          if (m.sign) result.signs++;
          if (m.badge) result.badges++;
        }
        if (el.shadowRoot) {
          result.shadows++;
          walk(el.shadowRoot);
        }
      }
    }
    walk(document);
  }
  return result;
}
