import assert from "node:assert/strict";
import { chromium } from "playwright";
import { resolve } from "node:path";
const dir = resolve(".output/chrome-mv3");
const ctx = await chromium.launchPersistentContext("", {
  channel: "msedge",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const page = await ctx.newPage();
  await page.goto(new URL("popup.html", worker.url()).href);
  await page.getByText("设置", { exact: true }).click();
  const button = page.getByText("检查更新", { exact: true });
  await button.waitFor({ timeout: 15000 });
  console.log(
    "live",
    await page.locator(".utilities span[role=status]").innerText(),
  );
  const badge = () => page.evaluate(() => chrome.action.getBadgeText({}));
  for (const version of ["v0.5.10", "offline", "v0.5.9"]) {
    await worker.evaluate((tag) => {
      globalThis.fetch = async (url, options) => {
        if (
          tag === "offline" ||
          options.credentials !== "omit" ||
          url !==
            "https://api.github.com/repos/AnthonyWangggg/BiliHuman/releases/latest"
        )
          throw Error("offline");
        return Response.json({
          tag_name: tag,
          prerelease: false,
          draft: false,
        });
      };
    }, version);
    await button.click();
    await button.waitFor();
    const available = version !== "v0.5.9";
    await page
      .getByText("发现新版本 v0.5.10")
      .waitFor({ state: available ? "visible" : "hidden", timeout: 4000 });
    assert.equal(await badge(), available ? "新" : "");
    if (available)
      assert.equal(
        await page.getByText("前往更新", { exact: false }).getAttribute("href"),
        "https://github.com/AnthonyWangggg/BiliHuman/releases/latest",
      );
  }
  console.log("New version, offline fallback, badge and dismissal passed");
} finally {
  await ctx.close();
}
