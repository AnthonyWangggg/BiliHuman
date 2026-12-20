import { author } from "./data";
import { platformWarning } from "./evidence";
import { classify } from "./rules";
import { faceKey } from "./avatar";
import type { Target } from "./targets";

export function observeSpace() {
  let previous = "";
  return (): Target[] => {
    const id = author(location.href);
    if (!id) return [];
    const warning = platformWarning(
      document.querySelector(".space-notice .space-notice-text")?.textContent,
    );
    const sign = [
      ...document.querySelectorAll(
        ".header-sign,.h-sign,.upinfo-sign,.user-sign,.user-info__sign,.upinfo-detail__sign,.space-header__sign,.upinfo-detail__bottom .sign",
      ),
    ]
      .map(signatureText)
      .find(Boolean);
    const signal = classify(sign);
    const key = id + signal + warning;
    if ((warning || sign) && key !== previous) {
      previous = key;
      void browser.runtime
        .sendMessage({ type: "space", id, signal, warning })
        .catch(() => {
          previous = "";
        });
    }
    const nick = document.querySelector<HTMLElement>(
      ".upinfo-detail__top .nickname,#h-name,.h-name",
    );
    const el = nick?.parentElement;
    if (!nick || !el) return [];
    const avatar = document.querySelector<HTMLImageElement>(
      ".upinfo-avatar img[src*='/bfs/face/'],.upinfo img[src*='/bfs/face/'],.h-avatar img",
    );
    const level = el
      .querySelector(".level-icon")
      ?.getAttribute("class")
      ?.match(/user_level_([0-6])/);
    return [
      {
        el,
        id,
        signal,
        space: true,
        warning,
        name: nick.textContent?.trim(),
        face: faceKey(avatar?.src),
        vip: !!el.querySelector(".vip"),
        level: level ? Number(level[1]) : undefined,
      },
    ];
  };
}
export function signatureText(node: Element) {
  const full =
    node.getAttribute("title")?.trim() ||
    node.getAttribute("data-sign")?.trim();
  const shown = (
    node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement
      ? node.value
      : node.textContent
  )?.trim();
  return full &&
    (!shown ||
      (full.length > shown.length &&
        full.startsWith(shown.replace(/[.…]+$/, ""))))
    ? full
    : shown;
}
