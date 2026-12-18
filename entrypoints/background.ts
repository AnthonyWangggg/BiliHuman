import { classify, api, type Signal } from "../lib/rules";
import { settings } from "../lib/config";
import { uid } from "../lib/data";
type Cache = Record<string, { at: number; signal: Signal }>;
export default defineBackground(() => {
  let busy = false;
  async function lookup(id: string, mode: string) {
    const cfg = await settings();
    if (
      !cfg.enabled ||
      cfg.mode !== mode ||
      !["smart", "manual"].includes(mode) ||
      cfg.allow.includes(id) ||
      cfg.block.includes(id)
    )
      return "disabled";
    const { cache = {}, last = 0 } = (await browser.storage.local.get([
      "cache",
      "last",
    ])) as { cache?: Cache; last?: number };
    const now = Date.now();
    const previous = cache[id];
    if (previous && now - previous.at < 86400000) return "cached";
    if (now - last < (mode === "smart" ? 30000 : 3000)) return "wait";
    if (!(await browser.permissions.contains({ origins: [api] })))
      return "permission";
    await browser.storage.local.set({ last: now });
    const response = await fetch(
      "https://api.bilibili.com/x/web-interface/card?mid=" + id,
      {
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return "error";
    const json = await response.json();
    const card = json?.data?.card;
    if (
      json.code !== 0 ||
      uid(card?.mid) !== id ||
      typeof card.sign !== "string"
    )
      return "error";
    const fresh = await settings();
    if (!fresh.enabled || fresh.mode !== mode) return "disabled";
    const keep = Object.entries(cache)
      .filter(([k, v]) => k !== id && now - v.at < 86400000)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, 199);
    await browser.storage.local.set({
      cache: {
        ...Object.fromEntries(keep),
        [id]: { at: now, signal: classify(card.sign) },
      },
    });
    return "ok";
  }
  browser.runtime.onMessage.addListener((msg, sender, send) => {
    if (msg?.type !== "lookup" || !sender.tab || !uid(msg.id)) return;
    if (busy) {
      send("wait");
      return;
    }
    busy = true;
    lookup(msg.id, msg.mode)
      .then(send, () => send("error"))
      .finally(() => (busy = false));
    return true;
  });
});
