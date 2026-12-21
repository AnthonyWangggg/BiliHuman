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
      reply.data = {
        member: {
          mid: "202",
          uname: "测试用户",
          avatar: "https://i0.hdslb.com/bfs/face/" + "b".repeat(40) + ".jpg",
        },
      };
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
    await popup.route("https://i0.hdslb.com/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16" fill="#078ecc"/><path fill="white" d="M6 15 Q14 7 21 15 L26 12 L26 20 L21 17 Q14 25 6 15"/></svg>',
      }),
    );
    await popup.goto("chrome-extension://" + id + "/popup.html");
    const root = p.locator("bili-comment-renderer"),
      reply = p.locator("bili-comment-reply-renderer");
    await p.locator(".bilihuman-control").first().waitFor();
    await root.waitFor({ state: "hidden", timeout: 4500 });
    assert.ok(await reply.isVisible());
    assert.deepEqual(
      await popup.evaluate(() =>
        chrome.storage.local.get(["threshold", "action"]),
      ),
      { threshold: 48, action: "fold" },
    );
    assert.ok(!(await p.locator(".video-page-card-small").isVisible()));
    await popup.waitForTimeout(2200);
    await popup.locator(".mascot").evaluate((img) => img.decode());
    await popup.getByText("初次使用").waitFor({ timeout: 4000 });
    await popup.locator("body").screenshot({ path: ".output/welcome.png" });
    await popup.getByText("设置标签", { exact: true }).click();
    const scope = popup.getByLabel("标签范围");
    const style = popup.getByLabel("标签样式");
    const normal = p.locator(
      "bili-comments .bilihuman-control[data-label-style=percent]",
    );
    await style.selectOption("percent");
    await normal.waitFor({ timeout: 4000 });
    await scope.selectOption("suspicious");
    await normal.waitFor({ state: "detached", timeout: 4000 });
    await p
      .locator("bili-comments .bilihuman-control[data-label-style=fold]")
      .waitFor({ timeout: 4000 });
    await popup
      .locator("body")
      .screenshot({ path: ".output/label-settings.png" });
    assert.equal(
      await popup.getByText("GitHub README ↗").getAttribute("href"),
      "https://github.com/AnthonyWangggg/BiliHuman#readme",
    );
    const originalSize = popup.viewportSize();
    await popup.setViewportSize({ width: 370, height: 590 });
    for (const colorScheme of ["light", "dark"]) {
      await popup.emulateMedia({ colorScheme });
      const appearance = await popup.evaluate(() => {
        const html = document.documentElement;
        const first = document.querySelector(
          ".utilities a.manual",
        ).parentElement;
        const second = first.nextElementSibling;
        return {
          gap:
            second.querySelector("button").getBoundingClientRect().top -
            first.querySelector("a").getBoundingClientRect().bottom,
          width: getComputedStyle(html, "::-webkit-scrollbar").width,
          thumb: getComputedStyle(html).getPropertyValue("--thumb").trim(),
          overflow: html.scrollWidth > html.clientWidth,
        };
      });
      assert.ok(appearance.gap >= 12);
      assert.equal(appearance.width, "8px");
      assert.equal(
        appearance.thumb,
        colorScheme === "light" ? "#a8cee6" : "#487a99",
      );
      assert.equal(appearance.overflow, false);
    }
    await popup.emulateMedia({ colorScheme: "light" });
    await popup.setViewportSize(originalSize);
    const full = popup.waitForEvent("download", { timeout: 5000 });
    await popup.getByText("导出备份", { exact: true }).click();
    const fullPath = await (await full).path();
    await scope.selectOption("all");
    await popup.getByLabel("完整备份文件").setInputFiles(fullPath);
    await popup.getByText("取消", { exact: true }).click();
    assert.equal(await scope.inputValue(), "all");
    await popup.getByLabel("完整备份文件").setInputFiles(fullPath);
    await popup.getByText("确认恢复", { exact: true }).click();
    await popup.getByText(/已恢复设置/).waitFor({ timeout: 4000 });
    assert.equal(await scope.inputValue(), "suspicious");
    await popup
      .locator(".utilities")
      .screenshot({ path: ".output/utilities.png" });
    await scope.selectOption("all");
    await style.selectOption("dot");
    await p
      .locator("bili-comments .bilihuman-control[data-label-style=dot]")
      .waitFor({ timeout: 4000 });
    await style.selectOption("full");
    await popup.reload();
    await popup.locator(".mascot").waitFor();
    assert.equal(await popup.locator(".welcome").count(), 0);
    await p
      .locator("bili-comments .bilihuman-control[data-label-style=full]")
      .waitFor({ timeout: 4000 });
    async function measure(action) {
      const elapsed = await p.evaluate(async (mode) => {
        const host = document.querySelector("bili-comments").shadowRoot;
        const thread = document.createElement("bili-comment-thread-renderer");
        thread.data = { member: { mid: "9001", sign: "本账号由AI全自动运营" } };
        const body = thread
          .attachShadow({ mode: "open" })
          .appendChild(document.createElement("bili-comment-renderer"));
        body.textContent = "新增评论";
        const start = performance.now();
        host.append(thread);
        const done = () =>
          mode === "hide"
            ? thread.style.display === "none"
            : mode === "fold"
              ? body.style.display === "none"
              : !!body.style.backgroundColor;
        while (!done() && performance.now() - start < 1000)
          await new Promise(requestAnimationFrame);
        thread.remove();
        return performance.now() - start;
      }, action);
      console.log(action, elapsed, "ms");
      assert.ok(elapsed < 500);
    }
    await measure("fold");
    await popup
      .locator(".flex")
      .filter({ hasText: "处理方式" })
      .locator(".hint")
      .hover();
    await popup
      .getByRole("tooltip")
      .filter({ hasText: "看置信度" })
      .waitFor({ timeout: 2500 });
    await popup.getByRole("tooltip").screenshot({ path: ".output/guide.png" });
    await popup.mouse.move(0, 0);
    const slider = popup.getByLabel("含人量阈值");
    for (const [value, color] of [
      [20, "rgb(192, 36, 80)"],
      [40, "rgb(179, 86, 0)"],
      [50, "rgb(0, 118, 173)"],
      [60, "rgb(0, 132, 93)"],
      [48, "rgb(179, 86, 0)"],
    ]) {
      await slider.fill(String(value));
      await popup.waitForFunction(
        (c) =>
          getComputedStyle(document.querySelector(".threshold")).color === c &&
          getComputedStyle(document.querySelector("input[type=range]"))
            .accentColor === c,
        color,
        { timeout: 2500 },
      );
      if (value === 40)
        await popup
          .locator("body")
          .screenshot({ path: ".output/threshold.png" });
    }
    assert.equal(
      await popup
        .getByText("严格 48%", { exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await popup.locator("body").screenshot({ path: ".output/popup.png" });
    assert.equal(await popup.getByText(/试测含人量/).count(), 0);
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
    await popup.getByRole("button", { name: "仅标记", exact: true }).click();
    await root.waitFor();
    assert.match(
      await root.evaluate((el) => el.style.backgroundColor),
      /251, 114, 153/,
    );
    await measure("mark");
    await popup.getByRole("button", { name: "智能", exact: true }).click();
    await popup.getByText("均衡 42%", { exact: true }).click();
    await reply.waitFor({ state: "hidden", timeout: 4500 });
    assert.equal(await slider.inputValue(), "42");
    await popup
      .locator(".smart-info")
      .getByText("隐藏 2", { exact: true })
      .waitFor({ timeout: 6000 });
    await popup
      .locator(".smart-info")
      .getByText("31–41%", { exact: true })
      .waitFor({ timeout: 2000 });
    await popup.locator("body").screenshot({ path: ".output/smart.png" });
    // A single guardian declaration scores 28 despite low confidence.
    await p.evaluate(() => {
      const host = document.querySelector("bili-comments").shadowRoot;
      const thread = document.createElement("bili-comment-thread-renderer");
      thread.id = "guardian-case";
      thread.data = {
        member: { mid: "9101", sign: "本账号由AI托管，管理员：@测试用户" },
      };
      thread
        .attachShadow({ mode: "open" })
        .appendChild(
          document.createElement("bili-comment-renderer"),
        ).textContent = "示例评论";
      host.append(thread);
    });
    const guardian = p.locator("#guardian-case");
    await guardian
      .locator('.bilihuman-control[aria-label*="28%"]:visible')
      .waitFor({ timeout: 4000 });
    await slider.fill("28");
    await guardian.locator("bili-comment-renderer").waitFor({ timeout: 4000 });
    await guardian.evaluate((el) => el.remove());
    await popup.getByText("保守 35%", { exact: true }).click();
    await popup
      .locator('.presets button[aria-pressed="true"]')
      .filter({ hasText: "保守" })
      .waitFor({ timeout: 4000 });
    assert.equal(await slider.inputValue(), "35");
    await popup.getByRole("button", { name: "隐藏", exact: true }).click();
    await root.waitFor({ state: "hidden" });
    assert.equal(await root.evaluate((el) => el.style.backgroundColor), "");
    assert.ok(!(await reply.isVisible()));
    assert.ok(!(await p.locator("footer").isVisible()));
    assert.equal(
      await p.locator("bili-comments .bilihuman-control:visible").count(),
      0,
    );
    await measure("hide");
    await popup.getByRole("button", { name: "折叠", exact: true }).click();
    await reply.waitFor();
    await root.waitFor({ state: "hidden" });
    assert.match(
      await p
        .locator("bili-comments .bilihuman-control")
        .first()
        .evaluate((el) => el.style.backgroundColor),
      /251, 114, 153/,
    );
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
      chrome.storage.local.set({
        "name:303": "合成用户",
        "photo:303": "a".repeat(40) + ".jpg",
      }),
    );
    await popup.locator("textarea").fill("202,303");
    await popup.getByText("加入黑名单").click();
    await popup
      .getByText("测试用户")
      .waitFor({ timeout: 5000 })
      .catch(async (err) => {
        console.log(await popup.locator(".account").allTextContents());
        throw err;
      });
    await popup.getByText("UID 303").waitFor();
    await popup.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.copied = value;
          },
        },
      }),
    );
    for (const [label, ids] of [
      ["复制黑名单", "202,303"],
      ["复制白名单", "101"],
    ]) {
      await popup.getByText(label, { exact: true }).click();
      assert.equal(await popup.evaluate(() => window.copied), ids);
    }
    await popup.waitForFunction(
      () => document.querySelector(".account img")?.naturalWidth > 0,
      null,
      { timeout: 5000 },
    );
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
    // Verify profile attribution and current VIP status across the page bridge.
    const authorNode = p.locator("bili-comment-thread-renderer").first();
    await authorNode.evaluate((node) => {
      node.data.member = {
        mid: "405",
        sign: "AI智能体 | 监护人：@测试用户",
        vip: { vipStatus: 1 },
      };
    });
    await root.waitFor({ timeout: 6000 });
    await authorNode.evaluate((node) => {
      node.data.member.vip.vipStatus = 0;
    });
    await root.waitFor({ state: "hidden", timeout: 6000 });
    // A weak nickname and a matching local reference give a 20% estimate.
    const face = "a".repeat(40) + ".jpg";
    await p
      .locator("bili-comment-thread-renderer")
      .first()
      .evaluate((node, key) => {
        node.data.member = {
          mid: "404",
          uname: "合成养条鲸",
          vip: { vipStatus: 1 },
          level_info: { current_level: 2 },
          avatar: "https://i0.hdslb.com/bfs/face/" + key,
        };
      }, face);
    const configure = (patch) =>
      popup.evaluate((values) => chrome.storage.local.set(values), patch);
    await configure({
      faces: { [face]: Array(192).fill(120) },
      threshold: 20,
      action: "fold",
    });
    await root.waitFor({ timeout: 5000 });
    await configure({
      threshold: 20,
      faces: {},
      action: "mark",
      labels: false,
    });
    const lowScore = p.locator(
      'bili-comments .bilihuman-control[aria-label*="40%"]',
    );
    await p.waitForTimeout(300);
    assert.equal(await lowScore.count(), 0);
    await configure({
      labels: true,
      suspiciousOnly: true,
      labelStyle: "percent",
    });
    await lowScore.waitFor({ timeout: 4000 });
    assert.equal(await lowScore.getAttribute("data-label-style"), "percent");
    await configure({ suspiciousOnly: false, labelStyle: "full" });
    await p.waitForTimeout(400);
    await p.locator("bili-comments .bilihuman-control").first().click();
    await p.waitForTimeout(250);
    await p.screenshot({
      path: ".output/actions.png",
      clip: { x: 0, y: 0, width: 365, height: 450 },
    });
    // The closed shadow panel has block, allow, then the personal human label.
    for (let i = 0; i < 3; i++) await p.keyboard.press("Tab");
    await p.keyboard.press("Enter");
    await popup.getByText(/本机回放 · 1 个账号/).waitFor({ timeout: 5000 });
    await popup.getByLabel("个人样本学习").check();
    await popup.getByText("管理个人样本").click();
    await popup
      .getByText("合成养条鲸", { exact: true })
      .waitFor({ timeout: 4000 });
    await popup.getByText(/标注时基础分 40%/).waitFor({ timeout: 4000 });
    await popup.waitForFunction(
      () => document.querySelector(".account img")?.naturalWidth > 0,
      null,
      { timeout: 5000 },
    );
    await popup.getByText("对比过滤阈值").click();
    await popup.locator("body").screenshot({ path: ".output/reviews.png" });
    const hint = popup.getByRole("button", { name: "查看说明" }).last();
    await hint.hover();
    await popup.getByRole("tooltip").waitFor({ timeout: 3000 });
    await hint.focus();
    await popup.keyboard.press("Escape");
    await popup
      .getByRole("tooltip")
      .waitFor({ state: "hidden", timeout: 3000 });
    const query = popup.getByLabel("搜索个人样本");
    await query.fill("没有这个账号");
    await popup.getByText("没有符合条件的样本").waitFor({ timeout: 3000 });
    await query.fill("鲸");
    const label = popup.getByLabel(/^修改标注/);
    await label.selectOption("unsure");
    await popup.getByText(/单列 · 标注时基础分/).waitFor({ timeout: 3000 });
    await popup.getByLabel("筛选样本").selectOption("unsure");
    const download = popup.waitForEvent("download", { timeout: 4000 });
    await popup.getByText("导出备份").click();
    const backup = await (await download).path();
    await popup.locator("input[type=file]").setInputFiles(backup);
    await popup.getByText(/已新增 0 个/).waitFor({ timeout: 4000 });
    await popup.getByText("撤销", { exact: true }).click();
    await popup.getByText(/本机回放 · 0 个账号/).waitFor({ timeout: 5000 });
    await popup.getByLabel("个人样本学习").uncheck();
    await popup.locator("input[type=file]").setInputFiles(backup);
    await popup.getByText(/已新增 1 个/).waitFor({ timeout: 4000 });
    const simulated = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [
        String(90000 + i),
        { ai: i < 10, score: i < 10 ? 33 : 40, mixed: false, group: "" },
      ]),
    );
    await popup.locator("input[type=file]").setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          format: "bilihuman-reviews-1",
          rows: { ...simulated, 404: simulated["90000"] },
        }),
      ),
    });
    await popup
      .getByText(/已新增 20 个，保留本机重复样本 1 个/)
      .waitFor({ timeout: 4000 });
    assert.equal(await label.inputValue(), "unsure");
    await popup
      .getByRole("table", { name: "阈值回放对比" })
      .waitFor({ timeout: 4000 });
    await popup.locator(".advice").screenshot({ path: ".output/advice.png" });
    await popup.getByText("应用 34% 阈值").click({ timeout: 4000 });
    await popup
      .getByText(/本机回放 · 21 个账号 · 阈值 34%/)
      .waitFor({ timeout: 4000 });
    await configure({ reviews: {} });

    await configure({
      threshold: 30,
      faces: { [face]: Array(192).fill(120) },
      action: "fold",
    });
    await root.waitFor({ state: "hidden", timeout: 5000 });
    const control = p.locator("bili-comments .bilihuman-control").first();
    await control.click();
    await root.waitFor({ timeout: 5000 });
    await control.hover();
    await p
      .locator("bili-comments .bilihuman-control[data-details-open]")
      .waitFor({ timeout: 4000 });
    await p.waitForTimeout(300);
    await p.screenshot({
      path: ".output/details.png",
      clip: { x: 0, y: 0, width: 365, height: 492 },
    });
    await p.keyboard.press("Escape");
    await configure({ action: "hide" });
    await root.waitFor({ state: "hidden", timeout: 5000 });
    assert.ok(!(await p.locator("footer").isVisible()));
    await configure({ action: "mark" });
    await root.waitFor({ timeout: 5000 });
    await configure({ action: "fold", allow: ["101", "404"] });
    // Simulate the two successive snapshots at the consensus boundary.
    const updateVotes = (yes) =>
      popup.evaluate(
        (yes) =>
          chrome.storage.local.set({
            block: ["303"],
            community: true,
            communityBlock: true,
            feedback: {
              at: Date.now(),
              verified: true,
              votes: {
                202: {
                  yes,
                  no: 0,
                  anonymous: 0,
                  mine: yes === 30 ? "ai" : null,
                },
              },
            },
          }),
        yes,
      );
    await updateVotes(29);
    await reply.waitFor({ timeout: 5000 });
    await updateVotes(30);
    await popup.getByText("设置", { exact: true }).click();
    await popup.waitForTimeout(500);
    assert.equal(await popup.getByText(/社区|撤销提交/).count(), 0);
    assert.ok(await reply.isVisible());
    await popup.evaluate(() => chrome.storage.local.set({ community: false }));
    await p.evaluate(() => {
      const nav = document.createElement("nav");
      nav.innerHTML =
        '<div class="video-item"><a href="/video/abc">Video</a><a href="//space.bilibili.com/303">Author</a></div>';
      document.body.prepend(nav);
    });
    await popup.evaluate(() => chrome.storage.local.set({ action: "hide" }));
    await p.waitForTimeout(2300);
    assert.ok(await p.locator("nav .video-item").isVisible());
    assert.equal(await p.locator("nav .bilihuman-control").count(), 0);
    // The target must respond to an instruction. Ordinary invitations leave both visible.
    await authorNode.evaluate((node) => {
      node.data = {
        member: { mid: "511", uname: "测试甲" },
        rpid: 810,
        content: { members: [{ mid: "512" }], message: "@测试乙 一起来看视频" },
      };
    });
    await reply.evaluate((node) => {
      node.data = {
        member: { mid: "512", uname: "测试乙" },
        rpid: 811,
        parent: 810,
        content: { message: "看完了 我准备改掉这个回复习惯，调整话术。" },
      };
    });
    await configure({ action: "fold", threshold: 45, remember: false });
    await reply.waitFor({ timeout: 5000 });
    await p.waitForTimeout(2300);
    assert.ok(await reply.isVisible());
    await authorNode.evaluate(
      (node) =>
        (node.data.content.message =
          "@测试乙 来学习，看完视频在评论区翻翻学习一遍"),
    );
    await reply.waitFor({ state: "hidden", timeout: 5000 });
    assert.ok(await root.isVisible());
    await reply.evaluate(
      (node) => (node.data.content.message = "回复 @测试甲 :你的主人在哪里？"),
    );
    await configure({ threshold: 48 });
    await root.waitFor({ state: "hidden", timeout: 5500 });
    await authorNode.evaluate(
      (node) =>
        (node.data.member.official_verify = { type: 0, desc: "个人认证" }),
    );
    await root.waitFor({ timeout: 5500 });
    await authorNode.evaluate(
      (node) => (node.data.member.official_verify = { type: -1, desc: "" }),
    );
    await root.waitFor({ state: "hidden", timeout: 5500 });
    await reply.evaluate(
      (node) => (node.data.content.message = "你不是AI，我知道了"),
    );
    await root.waitFor({ timeout: 5500 });
    await reply.waitFor({ timeout: 5500 });
    await authorNode.evaluate((node) => {
      node.data = {
        rpid: 880,
        member: { mid: "881", uname: "小河" },
        content: {
          message: "@助手乙帮我看看，有用就装上",
          members: [{ mid: "882" }],
        },
      };
    });
    await reply.evaluate((node) => {
      node.data = {
        rpid: 881,
        parent: 880,
        member: { mid: "882", uname: "助手乙" },
        content: { message: "收到～我先看看这几个，合适的装上试试" },
      };
    });
    await configure({ threshold: 48, action: "fold", remember: false });
    await root.waitFor({ timeout: 5500 });
    await reply.waitFor({ state: "hidden", timeout: 5500 });
    await p
      .locator('bili-comments .bilihuman-control[aria-label*="38%"]')
      .first()
      .waitFor({ timeout: 5500 });
    const view = p.viewportSize();
    await p.setViewportSize({ width: 248, height: 640 });
    const breakdown = p
      .locator('bili-comments .bilihuman-control[aria-label*="38%"]')
      .first();
    await breakdown.hover();
    await p
      .locator("bili-comments .bilihuman-control[data-details-open]")
      .first()
      .waitFor({ timeout: 5000 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: ".output/compact-breakdown.png" });
    await p.keyboard.press("Escape");
    if (view) await p.setViewportSize(view);
    // A direct answer with only a root id still belongs to the thread.
    await authorNode.evaluate((node) => {
      node.data = {
        rpid: 884,
        member: { mid: "884" },
        content: { message: "@小乙 来看看你用不用的上" },
      };
    });
    await reply.evaluate((node) => {
      node.data = {
        rpid: 885,
        root_str: "884",
        parent: 0,
        member: { mid: "885", uname: "小乙" },
        content: { message: "来啦，我瞧瞧这东西合不合我口味。" },
      };
    });
    const scoreShown = (pct) =>
      p
        .locator('bili-comments .bilihuman-control[aria-label*="' + pct + '%"]')
        .first()
        .waitFor({ timeout: 5500 });
    await scoreShown(38);
    await reply.evaluate((node) => {
      node.data.is_up = true;
    });
    await scoreShown(41);
    await reply.evaluate((node) => {
      node.data.is_up = false;
    });
    await scoreShown(38);
    await p.evaluate(() => {
      const box = document.body.appendChild(document.createElement("div"));
      box.id = "v_upinfo";
      box.innerHTML = '<a href="//space.bilibili.com/885">UP</a>';
    });
    await scoreShown(41);
    await p.locator("#v_upinfo").evaluate((node) => node.remove());
    await scoreShown(38);
    // A third participant cancels the live two-party inference.
    await authorNode.evaluate((node) => {
      node.data = {
        rpid: 901,
        member: { mid: "901" },
        content: { message: "要装嘛？" },
      };
      const first = node.shadowRoot.querySelector(
        "bili-comment-reply-renderer",
      );
      first.data = {
        rpid: 902,
        parent: 901,
        member: { mid: "902" },
        content: { message: "先挑一个低风险的试一试，再做后面的事情" },
      };
      for (const [rpid, mid, message] of [
        [903, "901", "哪个比较适合我的情况"],
        [904, "902", "看了下你这边，建议使用原来的那个"],
      ]) {
        const extra = node.shadowRoot.appendChild(
          document.createElement("bili-comment-reply-renderer"),
        );
        extra.className = "extra";
        extra.textContent = message;
        extra.data = {
          rpid,
          parent: rpid - 1,
          member: { mid },
          content: { message },
        };
      }
    });
    await p
      .locator('bili-comments .bilihuman-control[aria-label*="42%"]')
      .first()
      .waitFor({ timeout: 6000 });
    await authorNode.evaluate((node) => {
      const third = node.shadowRoot.appendChild(
        document.createElement("bili-comment-reply-renderer"),
      );
      third.className = "extra";
      third.textContent = "我也想知道";
      third.data = {
        rpid: 905,
        parent: 901,
        member: { mid: "903" },
        content: { message: third.textContent },
      };
    });
    await p
      .locator('bili-comments .bilihuman-control[aria-label*="42%"]')
      .first()
      .waitFor({ state: "hidden", timeout: 6000 });
    await authorNode.evaluate((node) =>
      node.shadowRoot.querySelectorAll(".extra").forEach((x) => x.remove()),
    );
    // A passive hover must be bound to one UID, never to the last hovered name.
    await authorNode.evaluate((node) => {
      node.data = {
        member: { mid: "81001", uname: "新用户" },
        rpid: 81001,
        content: { message: "我看到这个视频了" },
      };
      const card = document.body.appendChild(
        document.createElement("bili-user-profile"),
      );
      card.attachShadow({ mode: "open" }).innerHTML =
        '<a href="//space.bilibili.com/81002">新用户</a><div id="sign">AI角色账号</div>';
    });
    await configure({
      threshold: 48,
      action: "fold",
      labels: true,
      suspiciousOnly: false,
    });
    await p
      .locator('bili-comments .bilihuman-control[aria-label*="50%"]')
      .first()
      .waitFor({ timeout: 5000 });
    assert.ok(await root.isVisible());
    await p.locator("bili-user-profile").evaluate((card) => {
      card.shadowRoot.innerHTML =
        '<a href="//space.bilibili.com/81001">新用户</a><div id="sign" title="不懂会问。我是一个AI，非官方。">不懂会问…</div>';
    });
    await root.waitFor({ state: "hidden", timeout: 5000 });
    await p
      .locator('bili-comments .bilihuman-control[aria-label*="34%"]')
      .first()
      .waitFor({ timeout: 5000 });
    await p.locator("bili-user-profile").evaluate((card) => card.remove());
    await configure({ threshold: 35 });
    await p.waitForTimeout(300);
    assert.ok(!(await root.isVisible()));
    await p.evaluate(() => {
      history.pushState({}, "", "/");
      document.body.innerHTML =
        '<div style="width:256px"><div class="bili-video-card"><a href="/video/BV1">视频标题</a><a href="//space.bilibili.com/303">作者</a></div></div>';
    });
    assert.equal((await read(p)).owners, 1);
    assert.equal((await read(p)).roots, 0);
    await p.locator(".bilihuman-control").waitFor({ timeout: 5000 });
    assert.ok(!(await p.locator(".bili-video-card").isVisible()));
    const cover = p.locator(".bilihuman-cover");
    assert.equal((await cover.boundingBox()).height, 144);
    await cover.click();
    await p.locator(".bili-video-card").waitFor({ timeout: 3000 });
    await configure({ action: "hide" });
    await cover.waitFor({ timeout: 4000 });
    assert.equal((await cover.boundingBox()).height, 144);
    assert.equal(await cover.getAttribute("aria-hidden"), "true");
    await popup.close();
    await p.goto("https://message.bilibili.com/");
    await p.waitForTimeout(500);
    await p.evaluate(
      () =>
        (document.body.innerHTML =
          '<div class="session-item" data-talk-id="404"></div><div class="session-item"></div>'),
    );
    assert.equal((await read(p)).contacts, 1);
    assert.equal((await read(p)).sessions, 2);
    if (process.argv.includes("--docs")) {
      const { capture } = await import("./screenshots.mjs");
      await capture(ctx, id);
    }
    console.log("MV3 checks passed");
  }
} finally {
  await ctx.close();
}
