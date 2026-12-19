import { start } from "../lib/filter";
import { empty } from "../lib/data";
import { area } from "../lib/sites";
export default defineContentScript({
  // Keep WXT lifecycle events inside the extension. The site also listens for window messages.
  noScriptStartedPostMessage: true,
  matches: [
    "https://www.bilibili.com/*",
    "https://space.bilibili.com/*",
    "https://search.bilibili.com/*",
    "https://message.bilibili.com/*",
  ],
  main(ctx) {
    // Let the site mount its asynchronous navigation before starting the filter.
    const video =
      location.hostname === "www.bilibili.com" &&
      /^\/video\/(?:BV|av)/.test(location.pathname);
    const initial = document.querySelector("#biliMainHeader .bili-header__bar");
    const deadline = performance.now() + 15000;
    let ready = !video;
    const refresh = start(ctx, () => ready);
    function boot() {
      const bar = document.querySelector("#biliMainHeader .bili-header__bar");
      // The first bar is server-rendered. Wait for the hydrated replacement.
      if (
        video &&
        performance.now() < deadline &&
        (!bar ||
          !bar.querySelector("a") ||
          ((bar === initial || bar.classList.contains("mini-header")) &&
            !bar.classList.contains("bili-header__menu")))
      ) {
        ctx.setTimeout(boot, 200);
        return;
      }
      ready = true;
      refresh?.();
    }
    if (video) boot();
    browser.runtime.onMessage.addListener((msg, _sender, send) => {
      if (msg !== "inspect") return;
      const stats = empty();
      let ready = false;
      function receive(e: Event) {
        const raw = (e as CustomEvent).detail;
        if (typeof raw !== "string" || raw.length > 1024) return;
        try {
          const data = JSON.parse(raw);
          for (const key of Object.keys(stats) as (keyof typeof stats)[]) {
            if (
              !Number.isInteger(data[key]) ||
              data[key] < 0 ||
              data[key] > 1000000
            )
              return;
            stats[key] = data[key];
          }
          ready = true;
        } catch {}
      }
      document.addEventListener("bilihuman:result", receive, { once: true });
      document.dispatchEvent(new Event("bilihuman:read"));
      document.removeEventListener("bilihuman:result", receive);
      send(ready ? { page: area(new URL(location.href)), stats } : null);
    });
  },
});
