import { installUpdates } from "../lib/updates";
import { snapshotUpgrade } from "../lib/upgrade";
import { firstInstall, classify, api, type Signal } from "../lib/rules";
import { settings } from "../lib/config";
import { uid, author } from "../lib/data";
import { installNames } from "../lib/names";
import { day, mergeHistory, type History, type Profile } from "../lib/evidence";
type Cache = Record<string, { at: number; signal: Signal }>;
export default defineBackground(() => {
  installUpdates();
  browser.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === "install") {
      await browser.storage.local.set({ ...firstInstall, guideSeen: false });
      return;
    }
    if (details.reason !== "update" || !details.previousVersion) return;
    const version = browser.runtime.getManifest().version;
    if (details.previousVersion === version) return;
    try {
      await snapshotUpgrade(details.previousVersion, version);
      await browser.storage.local.remove("upgradeFailed");
    } catch {
      await browser.storage.local.set({ upgradeFailed: version });
    }
  });
  installNames();
  let writes = Promise.resolve();
  async function record(msg: any) {
    const cfg = await settings();
    if (!cfg.enabled) return;
    const now = Date.now();
    if (msg.type === "observations") {
      if (!cfg.remember) return;
      const old =
        ((await browser.storage.local.get("history")).history as History) ?? {};
      await browser.storage.local.set({
        history: mergeHistory(old, msg.batch, now),
      });
    } else {
      const profiles =
        ((await browser.storage.local.get("profiles")).profiles as Record<
          string,
          Profile
        >) ?? {};
      const prior = profiles[msg.id];
      // The sign may load before the platform banner.
      if (prior?.warning && !msg.warning && now - prior.at < day) return;
      profiles[msg.id] = { at: now, signal: msg.signal, warning: msg.warning };
      await browser.storage.local.set({
        profiles: Object.fromEntries(
          Object.entries(profiles)
            .filter(([, p]) => now - p.at < day)
            .sort((a, b) => b[1].at - a[1].at)
            .slice(0, 300),
        ),
      });
    }
  }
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
    if (
      sender.tab &&
      sender.url &&
      ((msg?.type === "space" &&
        uid(msg.id) &&
        author(sender.url) === msg.id &&
        typeof msg.warning === "boolean" &&
        [
          "auto",
          "mixed",
          "manual",
          "guardian",
          "guardianAI",
          "hint",
          "none",
        ].includes(msg.signal)) ||
        (msg?.type === "observations" &&
          sender.url.startsWith("https://www.bilibili.com/video/") &&
          Array.isArray(msg.batch) &&
          msg.batch.length <= 600))
    ) {
      writes = writes
        .then(() => record(msg))
        .then(
          () => send(true),
          () => send(false),
        );
      return true;
    }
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
