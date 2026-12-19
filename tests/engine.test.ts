import { smartDecision, smartRanges } from "../lib/smart";
import { expect, it } from "vitest";
import { assess, defaults } from "../lib/rules";
import { sample, validSample, mergeHistory } from "../lib/evidence";
import { analyzeBehavior } from "../lib/behavior";
const cfg = { ...defaults, action: "smart", threshold: 42 };
function response(i: number, other = 22, parent = i, oid = i) {
  return sample(
    {
      member: { mid: 11, uname: "云朵" },
      parent,
      oid,
      rpid: i + 50,
      ctime: 10000 + i * 600,
      content: { message: "好的，以下是总结内容" + i },
    },
    "/video/a",
    "",
    "",
    {
      member: { mid: other },
      rpid: parent,
      ctime: 9990 + i * 600,
      content: { message: "@云朵 总结视频内容" },
    },
  )!;
}
const rows = [1, 2, 3].map((i) => response(i));
it("requires independent targeted requests across videos", () => {
  expect(rows.every(validSample)).toBe(true);
  expect(assess("11", "none", cfg, rows)).toMatchObject({
    score: 34,
    confidence: "中",
    match: true,
    action: "fold",
  });
  for (const samples of [
    [...rows.slice(0, 2), rows[0]!],
    rows.map((s, i) => response(i + 1, 22, 1)),
    rows.map((s, i) => response(i + 1, 22, i + 1, 1)),
    rows.map((s, i) => response(i + 1, 20 + i)),
    rows.map((s, i) => response(i + 1, 11)),
  ]) {
    expect(assess("11", "none", cfg, samples).match).toBe(false);
  }
  expect(validSample({ ...rows[0], requester: "@云朵" })).toBe(false);
});
it("isolates explicit content disclosures from history and account scoring", () => {
  const make = (message: string) =>
    sample({ rpid: 111, content: { message } }, "/video/a")!;
  const s = make("本条评论由 AI生成，作为一个AI助手，我会回答");
  expect(s.generated).toBe(true);
  expect(assess("11", "none", cfg, [s]).score).toBeNull();
  expect(mergeHistory({}, [["11", s]], 123)).toEqual({});
  expect(make("有人说“本条评论由AI生成”").generated).toBeUndefined();
});
it("respects conflicts, lists and the neutral boundary", () => {
  expect(assess("11", "auto", cfg)).toMatchObject({
    match: true,
    action: "hide",
  });
  expect(
    assess(
      "11",
      "auto",
      cfg,
      [],
      false,
      "",
      false,
      undefined,
      undefined,
      false,
      0,
      true,
    ),
  ).toMatchObject({ conflict: true, action: "mark" });
  expect(assess("11", "hint", cfg)).toMatchObject({
    match: true,
    action: "mark",
  });
  expect(assess("11", "auto", { ...cfg, allow: ["11"] }).match).toBe(false);
  expect(assess("11", "none", { ...cfg, block: ["11"] })).toMatchObject({
    match: true,
    action: "hide",
  });
  expect(
    assess("11", "none", { ...cfg, threshold: 90 }, [rows[0]!]).match,
  ).toBe(false);
  expect(assess("11", "hint", { ...cfg, threshold: 34 }).match).toBe(false);
});
it("does not penalize a regular schedule alone", () => {
  const samples = Array.from({ length: 8 }, (_, i) => response(i + 1, 11));
  expect(analyzeBehavior(samples).rhythm).toContain("规律");
  expect(assess("11", "none", cfg, samples).score).toBe(50);
  const natural = samples.map((s, i) => ({
    ...s,
    minute: i * 300,
    follows: true,
    experience: true,
  }));
  expect(assess("11", "none", cfg, natural).score).toBe(54);
});

it("distinguishes equal scores and protects conflicting evidence", () => {
  expect(assess("11", "hint", cfg)).toMatchObject({
    score: 34,
    confidence: "低",
    action: "mark",
    match: true,
  });
  expect(assess("11", "none", cfg, rows)).toMatchObject({
    score: 34,
    confidence: "中",
    action: "fold",
    match: true,
  });
  expect(assess("11", "none", cfg, [], true)).toMatchObject({
    score: 10,
    confidence: "高",
    action: "hide",
    match: true,
  });
  expect(
    assess(
      "11",
      "none",
      cfg,
      [],
      true,
      "",
      false,
      undefined,
      undefined,
      false,
      0,
      true,
    ),
  ).toMatchObject({
    score: 10,
    confidence: "低",
    conflict: true,
    action: "mark",
    match: true,
  });
  expect(assess("11", "none", cfg, [rows[0]!])).toMatchObject({
    score: 50,
    match: false,
  });
});

it("maps each eligible integer score to the displayed band", () => {
  for (const threshold of [0, 1, 15, 16, 17, 30, 31, 32, 42, 46, 50, 100]) {
    const bands = smartRanges(threshold);
    for (let score = 0; score <= 50; score++) {
      const hit = bands.filter((b) => score >= b.min && score <= b.max);
      expect(hit.length).toBe(score < Math.min(50, threshold) ? 1 : 0);
      if (!hit.length) continue;
      expect(hit[0]!.label).toBe(
        score <= 15 ? "隐藏" : score <= 30 ? "折叠" : "按置信度处理",
      );
      for (const confidence of ["低", "中", "高"]) {
        expect(smartDecision(score, confidence, false, false).action).toBe(
          score <= 15
            ? "hide"
            : score <= 30
              ? "fold"
              : confidence === "高"
                ? "hide"
                : confidence === "中"
                  ? "fold"
                  : "mark",
        );
        expect(smartDecision(score, confidence, true, false).action).toBe(
          "mark",
        );
        expect(smartDecision(score, confidence, false, true).action).toBe(
          "mark",
        );
      }
    }
  }
});
it("applies low-score rules only in smart mode after eligibility", () => {
  const check = (action: string, threshold = 42) =>
    assess("11", "none", { ...cfg, action, threshold }, [], false, "", true);
  expect(check("smart")).toMatchObject({
    score: 30,
    confidence: "低",
    action: "fold",
    match: true,
  });
  expect(check("smart", 30)).toMatchObject({ match: false, action: "pass" });
  expect(check("mark").action).toBe("mark");
  expect(check("hide").action).toBe("hide");
  expect(assess("11", "hint", cfg, [], false, "", true)).toMatchObject({
    score: 14,
    action: "hide",
  });
  expect(
    assess(
      "11",
      "hint",
      cfg,
      [],
      false,
      "",
      true,
      undefined,
      undefined,
      false,
      0,
      true,
    ),
  ).toMatchObject({ conflict: true, action: "mark" });
  expect(assess("11", "none", cfg)).toMatchObject({
    match: false,
    action: "pass",
  });
});
it("corroborates two rapid directed replies with an independent profile clue", () => {
  expect(assess("11", "hint", cfg, rows.slice(0, 2))).toMatchObject({
    score: 34,
    confidence: "中",
    action: "fold",
  });
  for (const other of [
    response(2, 33),
    response(2, 22, 1),
    response(2, 22, 2, 1),
    { ...response(2), delay: 3 },
  ]) {
    expect(assess("11", "hint", cfg, [rows[0]!, other])).toMatchObject({
      confidence: "低",
      action: "mark",
    });
  }
});
