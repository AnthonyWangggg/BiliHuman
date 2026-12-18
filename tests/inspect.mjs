import { chromium } from "playwright";
const b = await chromium.launch({ channel: "msedge" });
await Promise.all(
  [
    "www.bilibili.com/video/BV19KCEzAEcv/",
    "space.bilibili.com/2/",
    "www.bilibili.com/video/BV1GJ411x7h7/",
  ].map(async (path) => {
    const p = await b.newPage();
    try {
      p.on("response", async (r) => {
        if (r.url().includes("/x/v2/reply/"))
          console.log(
            "reply",
            r.status(),
            (await r.json().catch(() => ({}))).code,
          );
      });
      const res = await p.goto("https://" + path, {
        waitUntil: "domcontentloaded",
        timeout: 35000,
      });
      if (path.includes("video")) {
        await p.waitForTimeout(6000);
        await p
          .locator("bili-comments")
          .first()
          .scrollIntoViewIfNeeded({ timeout: 10000 });
      }
      await p.waitForTimeout(15000);
      console.log(
        path,
        res.status(),
        await p.title(),
        await p.evaluate(() => {
          let tags = new Set(),
            fields = new Set(),
            classes = new Set();
          function scan(root) {
            for (let el of root.querySelectorAll("*")) {
              if (el.localName.startsWith("bili-comment")) {
                tags.add(el.localName);
                if (el.data?.member)
                  fields.add(Object.keys(el.data.member).join(","));
              }
              if (el.shadowRoot) scan(el.shadowRoot);
              if (
                el.matches(
                  'a[href*="space.bilibili.com/"],a[href*="/video/BV"]',
                )
              )
                for (let i = 0, e = el; e && i < 5; i++, e = e.parentElement)
                  if (e.className) classes.add(String(e.className));
            }
          }
          scan(document);
          return [[...tags], [...fields], [...classes].slice(0, 35)];
        }),
      );
    } catch (e) {
      console.log(path, e.message.slice(0, 140));
    } finally {
      await p.close();
    }
  }),
);
await b.close();
