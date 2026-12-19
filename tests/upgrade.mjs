// Pass an unpacked previous build. Both versions run in the same temporary path.
import { chromium } from "playwright";
import { cp, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
if (!process.argv[2]) throw Error("Pass the unpacked old extension directory");
const dir = await mkdtemp(resolve(tmpdir(), "bilihuman-upgrade-"));
await cp(process.argv[2], dir, { recursive: true });
const ctx = await chromium.launchPersistentContext("", {
  channel: process.env.CHANNEL || "msedge",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  await verify();
} finally {
  await ctx.close();
}
async function verify() {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const url = new URL("popup.html", worker.url()).href;
  let popup = await ctx.newPage();
  await popup.goto(url);
  const previous = await popup.evaluate(
    () => chrome.runtime.getManifest().version,
  );
  const fixture = {
    allow: ["90001"],
    block: ["90002"],
    action: "smart",
    threshold: 42,
    labelStyle: "dot",
    reviews: {
      90003: { name: "测试样本", ai: true, group: "", score: 34, mixed: false },
    },
    faces: { ["a".repeat(40) + ".jpg"]: Array(192).fill(32) },
  };
  await popup.evaluate((v) => chrome.storage.local.set(v), fixture);
  await cp(resolve(".output/chrome-mv3"), dir, { recursive: true });
  async function reload() {
    const ready = ctx.waitForEvent("serviceworker", { timeout: 15000 });
    await popup.evaluate(() => setTimeout(() => chrome.runtime.reload(), 100));
    await ready;
    popup = await ctx.newPage();
    await popup.goto(url);
    await popup.getByText("设置", { exact: true }).click();
  }
  await reload();
  const current = await popup.evaluate(
    () => chrome.runtime.getManifest().version,
  );

  const check = async () =>
    assert.deepEqual(
      await popup.evaluate(
        (keys) => chrome.storage.local.get(keys),
        Object.keys(fixture),
      ),
      fixture,
    );
  await check();
  if (previous === current) {
    await popup.evaluate(() =>
      chrome.storage.local.remove(["threshold", "action"]),
    );
    await reload();
    await popup.getByText("过滤", { exact: true }).click();
    await popup
      .locator(".threshold", { hasText: "30%" })
      .waitFor({ timeout: 4000 });
    assert.equal(await popup.locator(".threshold").innerText(), "30%");
    console.log(
      "Same-version reload preserved explicit settings and legacy defaults",
    );
    return;
  }
  await popup
    .getByText("来自 v" + previous, { exact: false })
    .waitFor({ timeout: 5000 });
  await popup.locator(".upgrade").screenshot({ path: ".output/upgrade.png" });
  await popup.evaluate(() =>
    chrome.storage.local.set({
      allow: [],
      block: [],
      threshold: 10,
      reviews: {},
      faces: {},
    }),
  );
  await reload();
  assert.equal(
    await popup.evaluate(() =>
      chrome.storage.local.get("threshold").then((s) => s.threshold),
    ),
    10,
  );
  await popup.getByText("预览恢复").click({ timeout: 5000 });
  await popup.getByText("确认恢复", { exact: true }).click();
  await popup.getByText(/已恢复设置/).waitFor({ timeout: 4000 });
  await check();
  popup.once("dialog", (d) => d.accept());
  await popup.locator(".upgrade").getByText("删除", { exact: true }).click();
  await popup
    .getByText("预览恢复")
    .waitFor({ state: "detached", timeout: 4000 });
  await check();
  console.log(
    previous,
    "->",
    current,
    "retention, snapshot, same-version reload, recovery and deletion passed",
  );
}
