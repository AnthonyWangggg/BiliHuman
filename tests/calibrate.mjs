// Node 24. Use the shipped scoring functions. Keep page data in memory only.
import { registerHooks } from "node:module";
import { chromium } from "playwright";
registerHooks({
  resolve(spec, ctx, next) {
    return next(
      /^\.\/[a-z]+$/.test(spec) && ctx.parentURL?.endsWith(".ts")
        ? spec + ".ts"
        : spec,
      ctx,
    );
  },
});
const { assess, defaults, classify } = await import("../lib/rules.ts");
const { sample, platformWarning } = await import("../lib/evidence.ts");
const browser = await chromium.launch({ channel: "msedge" });
const users = new Map();
let directed = 0,
  mentions = 0;
let loaded = 0,
  rows = 0;
try {
  for (const video of process.argv.slice(2).length
    ? process.argv.slice(2).filter((v) => /^BV[a-zA-Z0-9]{10}$/.test(v))
    : [
        "BV19KCEzAEcv",
        "BV1GJ411x7h7",
        "BV1xx411c7mD",
        "BV1Fbxj6UELR",
        "BV1qbn16kEFh",
        "BV1W6nq6AEm5",
        "BV1Fyn26HEvS",
      ]) {
    const p = await browser.newPage();
    try {
      await p.goto("https://www.bilibili.com/video/" + video + "/", {
        waitUntil: "domcontentloaded",
        timeout: 22000,
      });
      await p
        .locator("bili-comments")
        .first()
        .scrollIntoViewIfNeeded({ timeout: 10000 });
      await p
        .locator("bili-comment-renderer")
        .first()
        .waitFor({ timeout: 12000 });
      // Sample each viewport before a virtual list can recycle earlier threads.
      const seen = new Set();
      for (let i = 0; i < 12; i++) {
        const batch = await p
          .locator("bili-comment-thread-renderer,bili-comment-reply-renderer")
          .evaluateAll((els) =>
            els.map(({ data: d }) => ({
              member: {
                mid: d?.member?.mid,
                uname: d?.member?.uname,
                sign: d?.member?.sign,
              },
              mid: d?.member?.mid,
              name: d?.member?.uname,
              sign: d?.member?.sign,
              level: d?.member?.level_info?.current_level,
              vip: d?.member?.vip?.vipStatus === 1,
              parent_str: d?.parent_str,
              parent: d?.parent,
              rpid_str: d?.rpid_str,
              rpid: d?.rpid,
              content: {
                message: d?.content?.message,
                members: d?.content?.members?.map((m) => ({ mid: m.mid })),
              },
            })),
          );
        for (const row of batch) {
          const rid = String(row.rpid_str || row.rpid || "");
          if (!row.mid || !rid || seen.has(rid)) continue;
          seen.add(rid);
          rows++;
          const id = String(row.mid);
          const u = users.get(id) ?? {
            name: row.name,
            signal: classify(row.sign),
            level: row.level,
            vip: row.vip,
            samples: [],
          };
          const parent = batch.find(
            (x) =>
              String(x.rpid_str || x.rpid) ===
              String(row.parent_str || row.parent),
          );

          const s = sample(row, "/video/" + video, "", "", parent);
          if (parent?.content.message?.includes("@")) mentions++;
          if (s?.invited || s?.coached || s?.directedStyle) directed++;
          if (s) u.samples.push(s);
          users.set(id, u);
        }
        await p.mouse.wheel(0, 750);
        await p.waitForTimeout(650);
      }
      if (seen.size) loaded++;
      console.log(video, seen.size);
    } catch (e) {
      console.log(video, e.name);
    } finally {
      await p.close();
    }
  }
  const counts = {};
  const hits = { 20: 0, 30: 0, 35: 0, 50: 0, 51: 0 };
  const candidates = [];
  let multi = 0,
    habitChanges = 0;
  for (const [id, u] of users) {
    const result = assess(
      id,
      u.signal,
      defaults,
      u.samples,
      false,
      u.name,
      false,
      undefined,
      undefined,
      u.vip,
    );
    for (const threshold of Object.keys(hits))
      if (
        assess(
          id,
          u.signal,
          { ...defaults, threshold: Number(threshold) },
          u.samples,
          false,
          u.name,
          false,
          undefined,
          undefined,
          u.vip,
        ).match
      )
        hits[threshold]++;
    if (result.observations >= 3) multi++;
    if (
      result.score !==
      assess(
        id,
        u.signal,
        defaults,
        u.samples.map(({ habit, ...rest }) => rest),
        false,
        u.name,
        false,
        undefined,
        undefined,
        u.vip,
      ).score
    )
      habitChanges++;
    const key = String(result.score);
    counts[key] = (counts[key] ?? 0) + 1;
    if (result.score !== null && result.score < 50)
      candidates.push({ id, score: result.score });
  }
  console.log({
    directed,
    mentions,
    loaded,
    rows,
    users: users.size,
    multi,
    habitChanges,
    counts,
    hits,
    levels: Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6, undefined].map((level) => [
        String(level),
        [...users.values()].filter((u) => u.level === level).length,
      ]),
    ),
    activeVip: [...users.values()].filter((u) => u.vip).length,
  });
  if (!users.size) process.exitCode = 1;
  const checks = {};
  for (const { id, score } of candidates
    .sort((a, b) => a.score - b.score)
    .slice(0, process.argv.length > 2 ? 0 : 10)) {
    const p = await browser.newPage();
    try {
      await p.goto("https://space.bilibili.com/" + id, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      await p.waitForTimeout(3000);
      const text = await p
        .locator(".space-notice .space-notice-text")
        .allTextContents();
      const key =
        score + (text.some(platformWarning) ? "-warning" : "-unconfirmed");
      checks[key] = (checks[key] ?? 0) + 1;
    } catch {
      checks.failed = (checks.failed ?? 0) + 1;
    } finally {
      await p.close();
    }
  }
  console.log({ checks });
} finally {
  await browser.close();
}
