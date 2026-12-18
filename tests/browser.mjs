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
          if (path.startsWith("search") || path === "www.bilibili.com/") {
            console.log(
              path,
              "hidden parents",
              await p.locator(".bilihuman-control").evaluateAll((nodes) =>
                nodes
                  .filter((n) => !n.getClientRects().length)
                  .map((n) => {
                    for (let el = n; el; el = el.parentElement)
                      if (getComputedStyle(el).display === "none")
                        return el.className;
                    return "other";
                  }),
              ),
            );
          }
          if (path.startsWith("www") || path.startsWith("search")) {
            const button = p
              .locator(
                path.includes("video")
                  ? "bili-comments .bilihuman-control:visible"
                  : ".bilihuman-control:visible",
              )
              .first();
            await button.click({ timeout: 5000 });
            console.log(
              path,
              "focused",
              await button.evaluate((el) => el.matches(":focus-within")),
            );
            await p.keyboard.press("Escape");
          }
          console.log(
            path,
            await p.locator(".bilihuman-control").count(),
            await p.locator(".bilihuman-control:visible").count(),
            await p.locator(".video-page-card-small").count(),
            await p.locator("bili-comment-renderer").count(),
          );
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
      thread.data = { member: { mid: "101", sign: "本账号由AI全自动运营" } };
      const shadow = thread.attachShadow({ mode: "open" });
      shadow.appendChild(
        document.createElement("bili-comment-renderer"),
      ).textContent = "合成样本";
      const reply = shadow.appendChild(
        document.createElement("bili-comment-reply-renderer"),
      );
      reply.data = { member: { mid: "202", uname: "测试用户" } };
      shadow.appendChild(document.createElement("footer")).textContent =
        "共6条回复，点击查看";
      reply.textContent = "保留回复";
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div class="video-page-card-small"><a href="/video/BV1">推荐</a><a href="//space.bilibili.com/101">测试作者</a></div>',
      );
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
    const root = p.locator("bili-comment-renderer"),
      reply = p.locator("bili-comment-reply-renderer");
    await p.locator(".bilihuman-control").first().waitFor();
    await root.waitFor({ state: "hidden", timeout: 4500 });
    assert.ok(await reply.isVisible());
    assert.ok(!(await p.locator(".video-page-card-small").isVisible()));
    await popup.waitForTimeout(2200);
    await popup.locator("body").screenshot({ path: ".output/popup.png" });
    await popup.locator("summary").click();
    await popup.getByLabel("试测首条评论").fill("02:15 我也试过这个方法");
    await popup
      .getByText("含人量初估 61%", { exact: true })
      .waitFor({ timeout: 3000 });
    assert.equal(await popup.locator("details strong").innerText(), "放行");
    await popup.getByText("自动运营", { exact: true }).click();
    await popup.getByText("含人量 5%", { exact: true }).waitFor();
    await popup.locator("details strong").getByText("折叠").waitFor();
    await popup.locator("body").screenshot({ path: ".output/preview.png" });
    await popup.getByText("普通签名", { exact: true }).click();
    assert.equal(await popup.locator("details strong").innerText(), "放行");
    await popup.locator("summary").click();
    assert.equal(
      await p
        .locator("bili-comments .bilihuman-control")
        .first()
        .evaluate((el) => getComputedStyle(el).marginLeft),
      "80px",
    );
    assert.equal(
      await p
        .locator("bili-comments .bilihuman-control")
        .last()
        .evaluate((el) => getComputedStyle(el).zIndex),
      "auto",
    );
    await popup.getByText("仅标记").click();
    await root.waitFor();
    await popup.getByText("隐藏", { exact: true }).click();
    await root.waitFor({ state: "hidden" });
    assert.ok(!(await reply.isVisible()));
    assert.ok(!(await p.locator("footer").isVisible()));
    assert.equal(
      await p.locator("bili-comments .bilihuman-control:visible").count(),
      0,
    );
    await popup.getByText("折叠", { exact: true }).click();
    await reply.waitFor();
    await root.waitFor({ state: "hidden" });
    await p.locator("bili-comments .bilihuman-control").first().click();
    await root.waitFor();
    await p.locator("bili-comments .bilihuman-control").last().click();
    await p.keyboard.press("Tab");
    await p.keyboard.press("Enter");
    await reply.waitFor({ state: "hidden", timeout: 4000 });
    await popup.getByText("名单", { exact: true }).click();
    await popup.locator("textarea").fill("101");
    await popup.getByText("加入白名单").click();
    await p.locator(".video-page-card-small").waitFor();
    await popup.evaluate(() =>
      chrome.storage.local.set({ "name:303": "合成用户" }),
    );
    await popup.locator("textarea").fill("202,303");
    await popup.getByText("加入黑名单").click();
    await popup.getByText("测试用户").waitFor({ timeout: 5000 });
    await popup.getByText("UID 303").waitFor();
    await popup.locator("body").screenshot({ path: ".output/accounts.png" });
    await reply.waitFor({ state: "hidden" });
    await popup.getByText("运行中").click();
    await reply.waitFor();
    await popup.getByText("已暂停").click();
    await reply.waitFor({ state: "hidden" });
    await popup.getByText("检测", { exact: true }).click();
    await popup.getByText("一级评论 UID").waitFor({ timeout: 6000 });
    assert.equal(
      await popup
        .locator(".row strong")
        .first()
        .innerText()
        .then((t) => t.replace(/\s/g, "")),
      "1/1",
    );
    await popup.close();
    await p.evaluate(() => {
      history.pushState({}, "", "/");
      document.body.innerHTML =
        '<div class="bili-video-card"><a href="/video/BV1"></a><a href="//space.bilibili.com/303"></a></div>';
    });
    assert.equal((await read(p)).owners, 1);
    assert.equal((await read(p)).roots, 0);
    await p.locator(".bilihuman-control").waitFor({ timeout: 5000 });
    assert.ok(!(await p.locator(".bili-video-card").isVisible()));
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
