export const releases =
  "https://github.com/AnthonyWangggg/BiliHuman/releases/latest";
const endpoint =
  "https://api.github.com/repos/AnthonyWangggg/BiliHuman/releases/latest";
export function newer(tag: unknown, current: string) {
  if (typeof tag !== "string" || !/^v?\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(tag))
    return "";
  const version = tag.replace(/^v/, "");
  const installed = current.split(".").map(Number);
  for (const [i, part] of version.split(".").entries()) {
    const diff = Number(part) - (installed[i] ?? 0);
    if (diff) return diff > 0 ? version : "";
  }
  return "";
}

export function installUpdates() {
  const alarm = "bilihuman-release";
  const current = browser.runtime.getManifest().version;
  let pending: Promise<string> | undefined;
  async function check(force: boolean) {
    const { releaseCheck: cache } = (await browser.storage.local.get(
      "releaseCheck",
    )) as { releaseCheck?: { at: number; version: string; failed: boolean } };
    let version = newer(cache?.version, current);
    const now = Date.now();
    let failed = !!cache?.failed;
    if (
      force ||
      !cache ||
      now < cache.at ||
      now - cache.at >= (failed ? 1 : 24) * 3600000
    ) {
      try {
        const response = await fetch(endpoint, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
          signal: AbortSignal.timeout(9000),
        });
        if (!response.ok) throw Error("GitHub unavailable");
        const data = await response.json();
        if (data.draft || data.prerelease || typeof data.tag_name !== "string")
          throw Error("Invalid release");
        version = newer(data.tag_name, current);
        failed = false;
      } catch {
        failed = true;
      }
      await browser.storage.local.set({
        releaseCheck: { at: now, version, failed },
      });
    }
    await browser.action.setBadgeText({ text: version ? "新" : "" });
    return version || (failed ? "error" : "");
  }
  function run(force = false) {
    return (pending ??= check(force).finally(() => {
      pending = undefined;
    }));
  }
  async function start() {
    if (!(await browser.alarms.get(alarm)))
      await browser.alarms.create(alarm, { periodInMinutes: 60 });
    await run();
  }
  browser.runtime.onInstalled.addListener(() => void start());
  browser.runtime.onStartup.addListener(() => void start());
  browser.alarms.onAlarm.addListener((a) => {
    if (a.name === alarm) void run();
  });
  browser.runtime.onMessage.addListener((msg, sender, send) => {
    if (
      msg?.type !== "releaseCheck" ||
      sender.url !== browser.runtime.getURL("/popup.html")
    )
      return;
    run(msg.force === true).then(send, () => send("error"));
    return true;
  });
}
