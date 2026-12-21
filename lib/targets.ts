import { signatureText } from "./observe";
import { author, uid } from "./data";
import { area } from "./sites";
import { classify, type Signal } from "./rules";
import { accountLevel, validSample, type Sample } from "./evidence";
export interface Target {
  uploader?: boolean;
  el: HTMLElement;
  rid?: string;
  parent?: string;
  pointsAtAuthor?: boolean;
  threadId?: string;
  question?: boolean;
  answer?: boolean;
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
        uploader?: boolean;
        threadId?: string;
        question?: boolean;
        answer?: boolean;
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
    if (typeof raw !== "string" || raw.length > 2400) return;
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
          threadId:
            uid(link?.threadId) ??
            (!uid(link?.parent) ? uid(link?.rid) : undefined),
          question: link?.question === true,
          answer: link?.answer === true,
          uploader: link?.uploader === true,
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
export const cardSelector =
  "bili-user-profile,bili-user-profile-card,bili-user-profile-view,bili-user-profile-renderer,bili-comment-user-profile,bili-usercard,.bili-usercard,.user-profile-card,bili-comment-user-card,bili-user-card,.bili-user-profile,.bili-user-card,.user-card,.user-card-wrap,.usercard,.bili-user-profile-view";
// A hover card may be portalled outside the comment tree. Never bind by name or focus.
function readCard(
  card: Element,
  cards: Map<string, Signal>,
  observer?: MutationObserver,
) {
  const root = card.shadowRoot ?? card;
  if (card.shadowRoot)
    observer?.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  const ids = new Set<string>();
  for (const a of root.querySelectorAll<HTMLAnchorElement>(
    'a[href*="space.bilibili.com/"]',
  )) {
    const id = author(a.href);
    if (id) ids.add(id);
  }
  for (const attr of ["data-mid", "data-user-id", "data-uid"]) {
    const id = uid(card.getAttribute(attr));
    if (id) ids.add(id);
  }
  if (ids.size !== 1) return;
  const sign = root.querySelectorAll(
    ".sign,.user-sign,.user-desc,.user-info__sign,.user-card__sign,.user-profile__sign,.bili-user-profile__sign,#sign,#user-sign,#signature,.bili-user-profile__desc,.user-card__desc,.user-profile__desc,[class*='signature'],[class$='-sign'],[class$='__sign']",
  );
  const text = [...sign].map(signatureText).find(Boolean);
  if (!text) return;
  const id = [...ids][0]!;
  const signal = classify(text);
  if (signal === "none") cards.delete(id);
  else cards.set(id, signal);
}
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
  cards?: Map<string, Signal>,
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
    if (cards)
      for (const card of document.querySelectorAll(cardSelector))
        readCard(card, cards, observer);
    const videoOwner = author(
      document.querySelector<HTMLAnchorElement>(
        "#v_upinfo a[href*='space.bilibili.com/'],.up-info-container .up-name[href],.up-panel-container a.up-name[href]",
      )?.href ?? "",
    );
    function visit(root: ShadowRoot) {
      observer?.observe(root, { childList: true, subtree: true });
      for (const node of root.querySelectorAll<HTMLElement>("*")) {
        if (node.classList.contains("bilihuman-control")) continue;
        if (cards && node.matches(cardSelector)) {
          readCard(node, cards, observer);
          continue;
        }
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
              uploader:
                info.uploader ||
                info.id === videoOwner ||
                !!user?.shadowRoot?.querySelector(
                  '#up-icon:not([hidden]),.up-icon:not([hidden]),[title="UP主"],[aria-label="UP主"]',
                ),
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
