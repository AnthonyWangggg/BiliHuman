import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dir = resolve(".output/chrome-mv3");
for (const enabled of [true, false]) {
  const build = dir;
  const ctx = await chromium.launchPersistentContext("", {
    channel: "msedge",
    headless: true,
    args: enabled
      ? ["--disable-extensions-except=" + build, "--load-extension=" + build]
      : [],
  });
  try {
    const p = await ctx.newPage();
    await p.goto("https://www.bilibili.com/video/BV1Fbxj6UELR/", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await p.waitForTimeout(16000);
    const data = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          "header,nav,#biliMainHeader,.bili-header,.bili-header__bar,.international-header,.bili-header__channel",
        ),
      ]
        .slice(0, 12)
        .map((e) => ({
          name: e.id || e.className,
          links: e.querySelectorAll("a").length,
          height: e.getBoundingClientRect().height,
          controls: e.querySelectorAll(".bilihuman-control").length,
        })),
    );
    const labels = await p.locator(".bilihuman-control").count();
    console.log({ enabled, data, labels });
    assert.ok(data.every((r) => !r.controls));
    assert.ok(
      data.some(
        (r) => r.name === "biliMainHeader" && r.links > 0 && r.height > 0,
      ),
    );
    if (enabled) assert.ok(labels > 0);
  } finally {
    await ctx.close();
  }
}
