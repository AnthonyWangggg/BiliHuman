import { settings } from "./config";
import { uid } from "./data";
export async function completeName(id: string) {
  if (!uid(id)) return false;
  const response = await fetch(
    "https://api.bilibili.com/x/web-interface/card?mid=" + id,
    {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!response.ok) return false;
  const json = await response.json();
  const card = json?.data?.card;
  if (
    json.code !== 0 ||
    uid(card?.mid) !== id ||
    typeof card.name !== "string" ||
    !card.name.trim()
  )
    return false;
  const cfg = await settings();
  if (!cfg.enabled || ![...cfg.block, ...cfg.allow].includes(id)) return false;
  await browser.storage.local.set({
    ["name:" + id]: card.name.trim().slice(0, 48),
  });
  return true;
}
export function installNames() {
  const alarm = "missing-names";
  let running = false;
  async function drain() {
    if (running) return;
    running = true;
    try {
      const cfg = await settings();
      if (!cfg.enabled) return;
      const ids = [...cfg.block, ...cfg.allow].filter(uid);
      const known = await browser.storage.local.get(
        ids.map((id) => "name:" + id),
      );
      const pending = ids.filter((id) => !known["name:" + id]);
      if (!pending.length) return;
      const retry =
        ((await browser.storage.local.get("nameRetry")).nameRetry as Record<
          string,
          number
        >) ?? {};
      const due = pending.filter((id) => !(retry[id]! > Date.now()));
      await browser.alarms.create(alarm, {
        delayInMinutes: due.length ? 1 : 30,
      });
      for (const id of due.slice(0, 8)) {
        if (!(await browser.storage.local.get("name:" + id))["name:" + id]) {
          if (!(await completeName(id).catch(() => false)))
            retry[id] = Date.now() + 1800000;
        }
        if (id !== due.at(-1))
          await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      await browser.storage.local.set({
        nameRetry: Object.fromEntries(
          pending
            .filter((id) => retry[id]! > Date.now())
            .map((id) => [id, retry[id]]),
        ),
      });
    } finally {
      running = false;
    }
  }
  browser.alarms.onAlarm.addListener((a) => {
    if (a.name === alarm) void drain();
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.block || changes.allow || changes.enabled))
      void drain();
  });
  browser.runtime.onStartup.addListener(() => void drain());
  browser.runtime.onInstalled.addListener(() => void drain());
}
