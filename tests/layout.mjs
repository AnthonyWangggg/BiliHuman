import { chromium } from "playwright";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const dir = resolve(".output/chrome-mv3");
const id = createHash("sha256")
  .update(dir, process.platform === "win32" ? "utf16le" : "utf8")
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (d) => String.fromCharCode(97 + parseInt(d, 16)));
const ctx = await chromium.launchPersistentContext("", {
  channel: "msedge",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  const p = await ctx.newPage();
  await p.goto("https://www.bilibili.com/video/BV19KCEzAEcv/", {
    waitUntil: "domcontentloaded",
  });
  await p.locator("bili-comments").first().scrollIntoViewIfNeeded();
  const thread = p.locator("bili-comment-thread-renderer").first();
  const root = thread.locator("bili-comment-renderer").first();
  await root.locator(".bilihuman-control").first().waitFor();
  const uid = await thread.evaluate((el) => String(el.data.member.mid));
  const x = await root
    .locator("bili-comment-user-info")
    .first()
    .evaluate((el) => el.getBoundingClientRect().left);
  const popup = await ctx.newPage();
  await p.bringToFront();
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.evaluate((block) => chrome.storage.local.set({ block }), [uid]);
  await root.waitFor({ state: "hidden" });
  const fold = thread.locator(".bilihuman-control").first();
  const dx = (await fold.evaluate((el) => el.getBoundingClientRect().left)) - x;
  console.log("fold offset", dx);
  assert.ok(Math.abs(dx) < 10);
  await popup.evaluate(() => chrome.storage.local.set({ action: "hide" }));
  await thread.waitFor({ state: "hidden" });
  await popup.evaluate(() => chrome.storage.local.set({ enabled: false }));
  await root.waitFor();
  console.log("Thread hidden and restored");
} finally {
  await ctx.close();
}
