import { it, expect, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { service } from "../community.mjs";
import { assess, defaults } from "../lib/rules";
import { consensus } from "../lib/community";
import { similar, faceKey } from "../lib/avatar";
import { sample } from "../lib/evidence";
const cfg = { ...defaults, community: true, communityBlock: true };
const check = (t, c = cfg) => assess("77", "none", c, [], false, "", false, t);
it("counts one vote per identity, undoes exactly one and restores below threshold", async () => {
  const tokens = Array.from({ length: 30 }, () => randomUUID());
  const app = service(
    ":memory:",
    new Set(tokens.map((t) => createHash("sha256").update(t).digest("hex"))),
  );
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  try {
    const vote = async (token, choice = "ai", id = "77") => {
      const r = await fetch(
        "http://127.0.0.1:" + app.address().port + "/" + id,
        {
          method: choice === "undo" ? "DELETE" : "PUT",
          headers: { Authorization: "Bearer " + token, "X-Vote": choice },
        },
      );
      expect(r.ok).toBe(true);
      return (await r.json()).votes[id];
    };
    await Promise.all(tokens.slice(0, 29).map((t) => vote(t)));
    expect(await vote(tokens[0], "human")).toMatchObject({
      yes: 29,
      no: 0,
      mine: "ai",
    });
    expect(await vote(tokens[0], "ai", "78")).toMatchObject({ yes: 1 });
    expect(check(await vote(randomUUID())).match).toBe(false);
    const result = await vote(tokens[29]);
    expect(consensus(result).block).toBe(true);
    // Legacy consent and cached votes must not affect local filtering.
    expect(check(result)).toMatchObject({
      match: false,
      confidence: "低",
      score: null,
    });
    for (const c of [
      { community: false },
      { communityBlock: false },
      { enabled: false },
      { allow: ["77"] },
    ])
      expect(check(result, { ...cfg, ...c }).match).toBe(false);
    await Promise.all([vote(tokens[0], "undo"), vote(tokens[0], "undo")]);
    const after = await vote(tokens[0], "human");
    expect(after).toMatchObject({ yes: 29, no: 1, mine: "human" });
    expect(check(after).match).toBe(false);
  } finally {
    app.close();
  }
});
it("requires 90% verified support regardless of anonymous volume", () => {
  expect(consensus({ yes: 36, no: 4, anonymous: -999 }).block).toBe(true);
  expect(consensus({ yes: 35, no: 4, anonymous: 999 }).block).toBe(false);
  expect(consensus({ yes: 0, no: 0, anonymous: 999 })).toEqual({
    block: false,
    risk: 2,
  });
});
it("limits avatar and nickname effects and avoids rewarding extra comments", () => {
  const key = "a".repeat(40) + ".jpg";
  expect(faceKey("//i1.hdslb.com/bfs/face/" + key)).toBe(key);
  expect(faceKey("https://other.example/bfs/face/" + key)).toBeUndefined();
  const ref = Array(192).fill(125);
  expect(similar(ref, Array(192).fill(128))).toBe(true);
  expect(similar(ref, Array(192).fill(220))).toBe(false);
  const comments = [
    "这雨确实下得好，把人都招来了。",
    "这雨把同一批爱看雨的人全从别的视频底下叫过来了。",
    "我以前也经常喜欢在这样的大雨天看视频",
  ].map((message, i) =>
    sample({ rpid: i + 1, content: { message } }, "/video/1"),
  );
  const run = (list) =>
    assess("77", "none", cfg, list, false, "蓝蓝的小鲸鱼522", true);
  expect(run(comments)).toMatchObject({
    confidence: "中",
    match: true,
    score: 16,
  });
  expect(run(comments).score).toBeLessThan(run(comments.slice(0, 1)).score);
  expect(assess("77", "none", cfg, [], false, "今天吃鱼了吗").score).toBeNull();
});

it("syncs a persistent anonymous identity with the service only when opted in", async () => {
  const app = service(":memory:");
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  const state = { community: false, enabled: true };
  const network = globalThis.fetch;
  const calls = [];
  vi.stubGlobal("fetch", (url, options) => {
    calls.push([url, options.method, options.headers.Authorization]);
    return network(url.replace(":37841", ":" + app.address().port), options);
  });
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: async () => ({ ...state }),
        set: async (patch) => Object.assign(state, patch),
      },
    },
  });
  try {
    const { sync } = await import("../lib/sync");
    expect(await sync("22", "ai")).toBe(false);
    expect(calls).toHaveLength(0);
    state.community = true;
    expect(await sync()).toBe(true);
    expect(calls[0][0]).toBe("http://127.0.0.1:37841/");
    expect(await sync("22", "ai")).toBe(true);
    expect(await sync("22", "ai")).toBe(true);
    expect(state.feedback.votes["22"]).toEqual({
      yes: 0,
      no: 0,
      anonymous: 1,
      mine: "ai",
    });
    expect(await sync("22", "undo")).toBe(true);
    expect(state.feedback.votes).toEqual({});
    expect(new Set(calls.map((c) => c[2])).size).toBe(1);
  } finally {
    app.close();
    vi.unstubAllGlobals();
  }
});
