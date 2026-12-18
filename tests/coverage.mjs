// Run with Node 24. Compare first observations on the same public pages in memory.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
async function evidence(previous) {
  const file = "lib/evidence.ts";
  const code = previous
    ? execFileSync("git", ["show", "v0.2.0:" + file], { encoding: "utf8" })
    : readFileSync(file, "utf8");
  const js = stripTypeScriptTypes(code).replace(
    '"./data"',
    JSON.stringify(pathToFileURL(resolve("lib/data.ts")).href),
  );
  return import(
    "data:text/javascript;base64," + Buffer.from(js).toString("base64")
  );
}
const engines = await Promise.all([evidence(true), evidence(false)]);
const b = await chromium.launch({ channel: "msedge" });
const seen = new Set();
const counts = engines.map(() => ({ scored: 0, neutral: 0, unknown: 0 }));
try {
  for (const video of ["BV19KCEzAEcv", "BV1GJ411x7h7", "BV1xx411c7mD"]) {
    const p = await b.newPage();
    try {
      await p.goto("https://www.bilibili.com/video/" + video + "/", {
        waitUntil: "domcontentloaded",
        timeout: 22000,
      });
      await p
        .locator("bili-comments")
        .first()
        .scrollIntoViewIfNeeded({ timeout: 12000 });
      await p
        .locator("bili-comment-renderer")
        .first()
        .waitFor({ timeout: 15000 });
      await p.waitForTimeout(2000);
      const rows = await p
        .locator("bili-comment-thread-renderer,bili-comment-reply-renderer")
        .evaluateAll((els) =>
          els.map((el) => {
            const data = el.data;
            let host = el.getRootNode().host;
            while (host && host.localName !== "bili-comment-thread-renderer")
              host = host.getRootNode().host;
            return {
              mid: data?.member?.mid,
              rpid_str: data?.rpid_str,
              rpid: data?.rpid,
              parent: data?.parent,
              parent_str: data?.parent_str,
              content: { message: data?.content?.message },
              title: document.querySelector("h1.video-title,h1")?.textContent,
              parentText: host?.data?.content?.message,
            };
          }),
        );
      for (const row of rows) {
        if (!row.mid || seen.has(String(row.mid))) continue;
        seen.add(String(row.mid));
        engines.forEach((engine, i) => {
          const s = engine.sample(
            row,
            "/video/" + video,
            row.title,
            row.parentText,
          );
          const { score } = engine.evaluate("none", s ? [s] : []);
          if (score === null) counts[i].unknown++;
          else counts[i].scored++;
          if (score === 50) counts[i].neutral++;
        });
      }
      console.log(video, rows.length);
    } catch (e) {
      console.log(video, e.name);
    } finally {
      await p.close();
    }
  }
  console.log({ users: seen.size, previous: counts[0], current: counts[1] });
  if (!seen.size) process.exitCode = 1;
} finally {
  await b.close();
}
