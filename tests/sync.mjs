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
    r.fulfill({ contentType: "text/html; charset=utf-8", body: "<body></body>" }),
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
        body: '<div class="space-notice"><div class="space-notice-text">此账号疑为AI账号，请注意甄别内容真实性</div></div>',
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
            message: "作为一个AI助手，我可以帮你整理这些重要的知识点。",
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
    assert.equal(await comment.first().isVisible(), video === "a");
  }
  await p.waitForTimeout(2300);
  const history = await panel.evaluate(
    async () => (await chrome.storage.local.get("history")).history,
  );
  assert.equal(history["787878"].samples.length, 4);
  assert.ok(!JSON.stringify(history).includes("知识点"));
  console.log(
    "Cross-page aggregation, deduplication and raw text exclusion passed",
  );
} finally {
  await ctx.close();
}
