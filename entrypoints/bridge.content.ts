import { start } from "../lib/filter";
import { empty } from "../lib/data";
import { area } from "../lib/sites";
export default defineContentScript({
  matches: [
    "https://www.bilibili.com/*",
    "https://space.bilibili.com/*",
    "https://search.bilibili.com/*",
    "https://message.bilibili.com/*",
  ],
  main(ctx) {
    start(ctx);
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
