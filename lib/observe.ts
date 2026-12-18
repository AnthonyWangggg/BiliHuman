import { author } from "./data";
import { platformWarning } from "./evidence";
import { classify } from "./rules";
import { settings } from "./config";
import type { ContentScriptContext } from "wxt/utils/content-script-context";

export function observeSpace(ctx: ContentScriptContext) {
  const id = author(location.href);
  if (!id) return;
  let previous = "";
  async function read() {
    if (author(location.href) !== id) return;
    const banner = document.querySelector(".space-notice .space-notice-text");
    const warning = platformWarning(banner?.textContent);
    const sign = document.querySelector(
      ".header-sign,.h-sign,.upinfo-sign,.user-sign,.user-info__sign",
    );
    if (!warning && !sign) return;
    const signal = classify(sign?.textContent);
    const key = signal + warning;
    if (previous === key || !(await settings()).enabled) return;
    previous = key;
    await browser.runtime.sendMessage({ type: "space", id, signal, warning });
  }
  void read();
  ctx.setInterval(read, 1800);
}
