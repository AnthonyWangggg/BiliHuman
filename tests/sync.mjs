import { reviewFaces } from "./review-faces.ts";
import { chromium } from "playwright";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const dir = resolve(".output/chrome-mv3");
const extensionId = createHash("sha256")
  .update(dir, process.platform === "win32" ? "utf16le" : "utf8")
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (d) => String.fromCharCode(97 + parseInt(d, 16)));
const ctx = await chromium.launchPersistentContext("", {
  channel: "msedge",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
const id = process.argv[2] || "1234";
assert.match(id, /^[1-9]\d+$/);
try {
  const panel = await ctx.newPage();
  await panel.goto("chrome-extension://" + extensionId + "/popup.html");
  const p = await ctx.newPage();
  await p.route("**/*", (r) =>
    r.fulfill({
      contentType: "text/html; charset=utf-8",
      body: "<body></body>",
    }),
  );
  await p.goto("https://www.bilibili.com/video/test");
  await p.evaluate((mid) => {
    const container = document.body
      .appendChild(document.createElement("bili-comments"))
      .attachShadow({ mode: "open" });
    const thread = container.appendChild(
      document.createElement("bili-comment-thread-renderer"),
    );
    thread.data = {
      member: { mid, sign: "普通签名" },
      rpid: "34567",
      content: { message: "本猫歪头喵" },
    };
    thread
      .attachShadow({ mode: "open" })
      .appendChild(
        document.createElement("bili-comment-renderer"),
      ).textContent = "测试评论";
  }, id);
  await p.locator(".bilihuman-control").waitFor();
  const comment = p.locator("bili-comment-renderer");
  assert.ok(await comment.isVisible());
  const space = await ctx.newPage();
  if (!process.argv[2])
    await space.route("**/*", (r) =>
      r.fulfill({
        contentType: "text/html; charset=utf-8",
        body: '<div class="upinfo-detail__top"><span class="nickname">样本</span></div><div class="space-notice"><div class="space-notice-text">此账号疑为AI账号，请注意甄别内容真实性</div></div>',
      }),
    );
  await space.goto("https://space.bilibili.com/" + id, {
    waitUntil: "domcontentloaded",
  });
  await comment.waitFor({ state: "hidden", timeout: 25000 });
  assert.ok(
    await panel.evaluate(
      async (id) =>
        (await chrome.storage.local.get("profiles")).profiles[id].warning,
      id,
    ),
  );
  console.log("Space warning synchronized to existing comment");
  if (!process.argv[2]) {
    const badge = space.locator('.bilihuman-space[aria-label*="10%"]');
    await space.setViewportSize({ width: 760, height: 316 });
    await badge.hover({ timeout: 5000 });
    await space
      .locator(".bilihuman-space[data-details-open]")
      .waitFor({ timeout: 3000 });
    const box = await badge.boundingBox();
    await space.mouse.move(box.x + 40, box.y + box.height + 50);
    await space.waitForTimeout(350);
    assert.ok(
      await space.locator(".bilihuman-space[data-details-open]").count(),
    );
    await space.mouse.wheel(0, 420);
    await space.waitForTimeout(350);
    await space.screenshot({
      path: ".output/space-scroll.png",
      clip: { x: 0, y: 0, width: 410, height: 316 },
    });
    await space.mouse.move(700, 280);
    await space
      .locator(".bilihuman-space[data-details-open]")
      .waitFor({ state: "detached", timeout: 3000 });
    await panel.evaluate(() => chrome.storage.local.set({ enabled: false }));
    await space
      .locator(".bilihuman-space")
      .waitFor({ state: "detached", timeout: 5000 });
    await panel.evaluate(() => chrome.storage.local.set({ enabled: true }));
    await space.locator(".bilihuman-space").waitFor({ timeout: 5000 });
  }
  if (!process.argv[2])
    await panel.evaluate(
      (id) => chrome.storage.local.set({ ["name:" + id]: "模拟账号" }),
      id,
    );
  await panel.evaluate((allow) => chrome.storage.local.set({ allow }), [id]);
  await comment.waitFor();
  if (process.argv[2]) {
    await panel.waitForFunction(
      async (id) =>
        !!(await chrome.storage.local.get("name:" + id))["name:" + id],
      id,
      { timeout: 15000 },
    );
    console.log("Automatic list name received");
  }
  await p.bringToFront();
  for (const [video, ids] of [
    ["a", [1, 2, 3]],
    ["b", [4]],
  ]) {
    await p.goto("https://www.bilibili.com/video/" + video);
    await p.evaluate((ids) => {
      const container = document.body
        .appendChild(document.createElement("bili-comments"))
        .attachShadow({ mode: "open" });
      for (const rpid of ids) {
        const thread = container.appendChild(
          document.createElement("bili-comment-thread-renderer"),
        );
        thread.data = {
          member: { mid: "787878" },
          rpid,
          content: {
            message: "这一段可以帮大家整理这些重要的知识点。",
          },
        };
        thread
          .attachShadow({ mode: "open" })
          .appendChild(
            document.createElement("bili-comment-renderer"),
          ).textContent = "模拟重复评论";
      }
    }, ids);
    await p.locator(".bilihuman-control").first().waitFor({ timeout: 7000 });
    await panel.waitForFunction(
      async (n) =>
        (await chrome.storage.local.get("history")).history?.["787878"]?.samples
          .length === n,
      video === "a" ? 3 : 4,
      { timeout: 7000 },
    );
    await comment
      .first()
      .waitFor({ state: video === "a" ? "visible" : "hidden", timeout: 5000 });
  }
  // A two-page sequence with a different author from the repeated-copy case.
  await panel.evaluate(() => chrome.storage.local.set({ threshold: 43 }));
  for (const [path, messages] of [
    [
      "first",
      [
        "这个观察很准，不过我觉得更准确地说是故事本身有感染力。",
        "你说得对，但真正留下来的其实是那些沉默的镜头。",
      ],
    ],
    ["second", ["这个观点很有道理，只是换句话说，这也是给观众的一个选择。"]],
  ]) {
    await p.goto("https://www.bilibili.com/video/" + path);
    await p.evaluate((messages) => {
      const root = document.body
        .appendChild(document.createElement("bili-comments"))
        .attachShadow({ mode: "open" });
      for (const [index, message] of messages.entries()) {
        const thread = root.appendChild(
          document.createElement("bili-comment-thread-renderer"),
        );
        thread.data = {
          member: { mid: "787879" },
          rpid: messages.length * 10 + index,
          content: { message },
        };
        thread
          .attachShadow({ mode: "open" })
          .appendChild(
            document.createElement("bili-comment-renderer"),
          ).textContent = "模拟改写";
      }
    }, messages);
    await p.locator(".bilihuman-control").first().waitFor({ timeout: 7000 });
    await panel.waitForFunction(
      async (n) =>
        (await chrome.storage.local.get("history")).history?.["787879"]?.samples
          .length === n,
      path === "first" ? 2 : 3,
      { timeout: 7000 },
    );
    await comment.first().waitFor({
      state: path === "first" ? "visible" : "hidden",
      timeout: 7000,
    });
    if (path === "second") {
      await panel.evaluate(() => chrome.storage.local.set({ threshold: 42 }));
      await comment.first().waitFor({ state: "visible", timeout: 7000 });
    }
  }
  await p.waitForTimeout(2300);
  const history = await panel.evaluate(
    async () => (await chrome.storage.local.get("history")).history,
  );
  assert.equal(history["787878"].samples.length, 4);
  assert.ok(
    history["787879"].samples.every((s) => s.habit.shape === "contrast"),
  );
  assert.ok(!JSON.stringify(history).includes("换句话说"));
  assert.ok(!JSON.stringify(history).includes("知识点"));
  console.log(
    "Cross-page aggregation, deduplication and raw text exclusion passed",
  );

  if (!process.argv[2]) {
    // Deliver the regression descriptor through a mocked CDN thumbnail and the real canvas path.
    const vector = reviewFaces[1];
    const cells = Array.from(
      { length: 64 },
      (_, i) =>
        '<rect width="8" height="8" x="' +
        8 * (i % 8) +
        '" y="' +
        8 * Math.floor(i / 8) +
        '" fill="rgb(' +
        vector.slice(i * 3, i * 3 + 3).join(",") +
        ')"/>',
    );
    let reads = 0;
    await p.route("https://i0.hdslb.com/**", (route) => {
      reads++;
      return route.fulfill({
        contentType: "image/svg+xml",
        headers: { "access-control-allow-origin": "*" },
        body:
          '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">' +
          cells.join("") +
          "</svg>",
      });
    });
    await panel.evaluate(() =>
      chrome.storage.local.set({ threshold: 30, artwork: false }),
    );
    await p.goto("https://www.bilibili.com/video/detail");
    await p.evaluate(() => {
      const thread = document.body
        .appendChild(document.createElement("bili-comments"))
        .attachShadow({ mode: "open" })
        .appendChild(document.createElement("bili-comment-thread-renderer"));
      thread.data = {
        member: {
          mid: "787880",
          uname: "DeepSeek模拟样本",
          avatar: "https://i0.hdslb.com/bfs/face/" + "b".repeat(32) + ".jpg",
        },
        rpid: 812,
        content: { message: "文字被拉黑了，本鱼改贴图" },
      };
      thread
        .attachShadow({ mode: "open" })
        .appendChild(
          document.createElement("bili-comment-renderer"),
        ).textContent = "模拟缩略图";
    });
    await p.locator(".bilihuman-control").first().waitFor({ timeout: 7000 });
    assert.equal(reads, 0);
    await comment.first().waitFor({ state: "visible" });
    await panel.evaluate(() =>
      chrome.storage.local.set({ artwork: true, threshold: 25 }),
    );
    await comment.first().waitFor({ state: "hidden", timeout: 8000 });
    await panel.evaluate(() => chrome.storage.local.set({ threshold: 24 }));
    await comment.first().waitFor({ state: "visible", timeout: 7000 });
    await panel.evaluate(() =>
      chrome.storage.local.set({ threshold: 30, artwork: false }),
    );
    await p.waitForTimeout(2200);
    assert.equal(await comment.first().isVisible(), true);
    assert.equal(reads, 1);
    console.log("Local thumbnail analysis, score boundary and opt-out passed");
  }
} finally {
  await ctx.close();
}
