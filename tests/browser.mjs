import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const live = process.argv.includes("--live");
const dir = resolve(".output/chrome-mv3");
const ctx = await chromium.launchPersistentContext("", {
  channel: process.env.CHANNEL || "msedge",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
async function read(p) {
  return p.evaluate(() => {
    let report = null;
    document.addEventListener(
      "bilihuman:result",
      (e) => (report = JSON.parse(e.detail)),
      { once: true },
    );
    document.dispatchEvent(new Event("bilihuman:read"));
    return report;
  });
}
try {
  if (live) {
    await Promise.all(
      [
        "www.bilibili.com/",
        "search.bilibili.com/all?keyword=AI",
        "space.bilibili.com/2/",
        "www.bilibili.com/video/BV19KCEzAEcv/",
        "message.bilibili.com/",
      ].map(async (path) => {
        const p = await ctx.newPage();
        try {
          await p.goto("https://" + path, {
            waitUntil: "domcontentloaded",
            timeout: 40000,
          });
          await p.waitForTimeout(6000);
          if (path.includes("video"))
            await p
              .locator("bili-comments")
              .first()
              .scrollIntoViewIfNeeded({ timeout: 12000 });
          await p.waitForTimeout(10000);
          const before = await read(p);
          if (!before && new URL(p.url()).host !== "passport.bilibili.com")
            throw Error("Missing probe");
          console.log(path, new URL(p.url()).host, JSON.stringify(before));
          if (path.startsWith("space")) {
            const nav = p.getByText(/^投稿/).first();
            if (await nav.count()) {
              await p.evaluate(() => (window.__bhRoute = true));
              await nav.click({ timeout: 5000 });
              await p.waitForTimeout(6500);
              console.log(
                "space nav",
                new URL(p.url()).pathname,
                await p.evaluate(() => !!window.__bhRoute),
                JSON.stringify(await read(p)),
              );
            }
          }
          if (path.startsWith("www") || path.startsWith("search")) {
            if (path.startsWith("search"))
              for (let i = 0; i < 8; i++) {
                await p.mouse.wheel(0, 600);
                await p.waitForTimeout(400);
              }
            await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
            await p.waitForTimeout(5000);
            console.log(path, "scroll", JSON.stringify(await read(p)));
          }
        } catch (e) {
          console.warn(path, e.name);
          process.exitCode = 1;
        } finally {
          await p.close();
        }
      }),
    );
  } else {
    const p = await ctx.newPage();
    await p.route("**/*", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: "<!doctype html><body></body>",
      }),
    );
    await p.goto("https://www.bilibili.com/video/test");
    await p.waitForTimeout(500);
    assert.ok(await read(p), "Extension missing");
    await p.evaluate(() => {
      const root = document.body
        .appendChild(document.createElement("bili-comments"))
        .attachShadow({ mode: "open" });
      const thread = root.appendChild(
        document.createElement("bili-comment-thread-renderer"),
      );
      thread.data = { member: { mid: "101", sign: "合成样本" } };
      const reply = thread
        .attachShadow({ mode: "open" })
        .appendChild(document.createElement("bili-comment-reply-renderer"));
      reply.data = { member: { mid: "202" } };
    });
    const report = await read(p);
    assert.deepEqual(
      [report.rootIds, report.replyIds, report.signs],
      [1, 1, 1],
    );
    assert.ok(!JSON.stringify(report).includes("合成样本"));
    const id = createHash("sha256")
      .update(dir, process.platform === "win32" ? "utf16le" : "utf8")
      .digest("hex")
      .slice(0, 32)
      .replace(/./g, (d) => String.fromCharCode(97 + parseInt(d, 16)));
    const popup = await ctx.newPage();
    await p.bringToFront();
    await popup.goto("chrome-extension://" + id + "/popup.html");
    await popup.getByText("一级评论 UID").waitFor({ timeout: 6000 });
    assert.equal(
      await popup
        .locator(".row strong")
        .first()
        .innerText()
        .then((t) => t.replace(/\s/g, "")),
      "1/1",
    );
    await popup.locator("body").screenshot({ path: ".output/popup.png" });
    await popup.close();
    await p.evaluate(() => {
      history.pushState({}, "", "/");
      document.body.innerHTML =
        '<div class="bili-video-card"><a href="/video/BV1"></a><a href="//space.bilibili.com/303"></a></div>';
    });
    assert.equal((await read(p)).owners, 1);
    assert.equal((await read(p)).roots, 0);
    await p.goto("https://message.bilibili.com/");
    await p.waitForTimeout(500);
    await p.evaluate(
      () =>
        (document.body.innerHTML =
          '<div class="session-item" data-talk-id="404"></div><div class="session-item"></div>'),
    );
    assert.equal((await read(p)).contacts, 1);
    assert.equal((await read(p)).sessions, 2);
    console.log("MV3 checks passed");
  }
} finally {
  await ctx.close();
}
