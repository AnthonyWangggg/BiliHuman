import { mkdir, copyFile } from "node:fs/promises";
export async function capture(ctx, id) {
  await mkdir("docs/images", { recursive: true });
  for (const name of ["popup", "smart", "label-settings", "actions", "advice"])
    await copyFile(".output/" + name + ".png", "docs/images/" + name + ".png");
  const ui = await ctx.newPage();
  await ui.goto("chrome-extension://" + id + "/popup.html");
  const set = (patch) => ui.evaluate((p) => chrome.storage.local.set(p), patch);
  await set({
    enabled: false,
    threshold: 48,
    action: "fold",
    labels: true,
    suspiciousOnly: false,
    comments: true,
    allow: [],
    block: [],
    community: false,
    remember: false,
  });
  const page = await ctx.newPage();
  await page.route("**/*", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><meta charset=utf-8><body>",
    }),
  );
  await page.goto("https://www.bilibili.com/video/demo");
  await page.evaluate(() => {
    document.body.style.cssText =
      "margin:0;background:#edf7ff;font:16px/1.6 system-ui;color:#183859;padding:20px";
    const box = document.createElement("main");
    box.style.cssText =
      "background:white;width:600px;padding:18px 24px;border-radius:18px;box-sizing:border-box;min-height:390px";
    box.innerHTML =
      '<div style="font-size:20px;font-weight:700">评论 <span style="font-size:13px;color:#8596a6">3</span></div>';
    document.body.append(box);
    const root = box
      .appendChild(document.createElement("bili-comments"))
      .attachShadow({ mode: "open" });
    for (const [i, name, sign, body] of [
      [1, "小岛散步", "", "02:16 的光线好漂亮，是日出的时候拍的吗？"],
      [
        2,
        "旅行小助手",
        "本账号由AI全自动运营",
        "收到，以下是这段旅行路线的三个重点。",
      ],
      [3, "晚风来信", "", "我去年也坐过这趟车，靠海那边的座位最抢手。"],
    ]) {
      const thread = root.appendChild(
        document.createElement("bili-comment-thread-renderer"),
      );
      thread.style.cssText =
        "display:block;padding:14px 0;border-bottom:1px solid #e7eef4";
      thread.data = {
        member: { mid: String(88000 + i), uname: name, sign },
        rpid: i,
        content: { message: body },
      };
      const el = thread
        .attachShadow({ mode: "open" })
        .appendChild(document.createElement("bili-comment-renderer"));
      el.style.display = "block";
      const inner = el.attachShadow({ mode: "open" });
      const user = inner.appendChild(
        document.createElement("bili-comment-user-info"),
      );
      user.style.cssText =
        "display:inline-block;font-weight:600;color:#4685a9;font-size:14px";
      const anchor = user
        .attachShadow({ mode: "open" })
        .appendChild(document.createElement("span"));
      anchor.id = "user-name";
      anchor.textContent = name;
      const msg = inner.appendChild(document.createElement("div"));
      msg.style.marginTop = "6px";
      msg.textContent = body;
    }
  });
  const shot = (name) =>
    page.locator("main").screenshot({ path: "docs/images/" + name + ".png" });
  await shot("off");
  await set({ enabled: true });
  await page.locator("[data-label-style=fold]").waitFor({ timeout: 5000 });
  await shot("on");
  await set({ action: "mark" });
  await page
    .locator("[data-label-style=fold]")
    .waitFor({ state: "detached", timeout: 5000 });
  await shot("mark");
  await set({ action: "hide" });
  await page
    .locator("bili-comment-thread-renderer")
    .nth(1)
    .waitFor({ state: "hidden", timeout: 5000 });
  await shot("hide");
  await page.close();
  await ui.close();
}
