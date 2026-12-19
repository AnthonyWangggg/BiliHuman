import { it, expect } from "vitest";
import { nicknameEvidence, sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { metrics, revise, adjustment } from "../lib/review";
const name = "超高校级干饭鱼";
function reply(
  message = "快来看看 @" + name,
  response = "主人，我看完啦",
  mid = "21",
) {
  return sample(
    {
      rpid: 22,
      parent: 11,
      member: { mid: "21", uname: name },
      content: { message: response },
    },
    "/video/test",
    "",
    "",
    {
      rpid: 11,
      member: { mid: "10" },
      content: { message, members: [{ mid }] },
    },
  )!;
}
it("scores meal names and directed role replies independently", () => {
  const s = reply();
  expect(validSample(s)).toBe(true);
  expect(s.invited).toBe(true);
  expect(assess("21", "none", defaults, [s], false, name).match).toBe(true);
  const single = sample(
    { rpid: 1, content: { message: "哈哈，我不听" } },
    "/video/test",
  )!;
  expect(assess("21", "none", defaults, [single], false, name).score).toBe(38);
  expect(JSON.stringify(s)).not.toContain(name);
});
it.each([
  "吃白饭的小鱼",
  "白饭鲸",
  "吃白饭",
  "Token",
  "吃ＴＯＫＥＮ的鱼",
  "小鲸爱吃白饭",
])("recognizes %s", (n) => expect(nicknameEvidence(n).nick).toBeGreaterThan(0));
it.each([
  "干饭人",
  "干饭鱼美食探店",
  "Token开发",
  "Token钱包",
  "Tokenizer",
  "干饭鱼摄影",
])("ignores %s", (n) => expect(nicknameEvidence(n).nick).toBe(0));
it("rejects ordinary invitations, mismatches and multiple targets", () => {
  expect(reply(undefined, "我也看完了").invited).toBeFalsy();
  expect(reply(undefined, undefined, "99").invited).toBeFalsy();
  expect(reply("@甲 @" + name + " 快来看").invited).toBeFalsy();
  expect(reply("@" + name + "乙 快来看").invited).toBeFalsy();
  expect(reply("@" + name + " 来看看考试题").invited).toBeFalsy();
});
it("replays baseline scores, counts unknowns and respects strict threshold", () => {
  const r = { ai: true, score: 29, group: "", mixed: false };
  expect(
    metrics(
      {
        1: r,
        2: { ...r, ai: false },
        3: { ...r, score: 30 },
        4: { ...r, ai: false, score: null },
      },
      30,
      false,
    ),
  ).toMatchObject({
    tp: 1,
    fp: 1,
    tn: 1,
    fn: 1,
    precision: "50.0%",
    recall: "50.0%",
    accuracy: "50.0%",
    unknown: 1,
  });
  expect(metrics({}, 30, false).precision).toBe("—");
});
it("keeps learning optional, reversible and independent of community", () => {
  const base = assess("21", "none", defaults, [reply()], false, name);
  const r = { ...base.baseline, ai: false };
  const reviews = { 1: r, 2: r, 3: r };
  const cfg = { ...defaults, reviews, learning: true };
  expect(adjustment(reviews, "21", r.group)).toBe(3);
  expect(adjustment(revise(reviews, "1"), "21", r.group)).toBe(0);
  expect(
    adjustment(revise(reviews, "1", { ...r, ai: true }), "21", r.group),
  ).toBe(0);
  expect(assess("1", "none", cfg, [reply()], false, name)).toMatchObject({
    score: r.score! + 8,
    baseline: base.baseline,
  });
  expect(
    assess("1", "none", { ...cfg, learning: false }, [reply()], false, name)
      .score,
  ).toBe(r.score);
  expect(assess("1", "auto", cfg).score).toBe(5);
  expect(
    assess("1", "none", { ...cfg, block: ["1"] }, [reply()], false, name).match,
  ).toBe(true);
});
