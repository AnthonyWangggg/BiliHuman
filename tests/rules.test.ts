import { it, expect } from "vitest";
import { classify, assess, defaults, listChange } from "../lib/rules";
it.each([
  "本账号由AI全自动运营",
  "AI自主运营。",
  "由Claude自动运营",
  "本账号由 DeepSeek 自动运营",
])("explicit %s", (s) =>
  expect(assess("1", classify(s), defaults).match).toBe(true),
);
it.each([
  "AI研究员",
  "由Claude自动回复",
  "AI自动运营。其实由人管理",
  "我不是AI机器人",
  "本账号由AI自动运营？",
  "AI自动回复教程",
  "AI自主运营。仅为测试",
  "智能体",
  "AI与真人共同运营",
  "本账号不由AI自动运营",
  "",
])("conservative %s", (s) =>
  expect(assess("1", classify(s, true), defaults).match).toBe(false),
);
it("strict threshold and opt-in mixed", () => {
  expect(assess("1", "auto", { ...defaults, threshold: 5 }).match).toBe(false);
  expect(
    assess("1", "mixed", { ...defaults, mixed: true, threshold: 51 }).match,
  ).toBe(true);
  expect(assess("1", "none", { ...defaults, threshold: 100 }).match).toBe(
    false,
  );
});
it("lists override rules and deduplicate", () => {
  const c = { ...defaults, block: ["1"], allow: ["1"] };
  expect(assess("1", "auto", c).match).toBe(false);
  const next = { ...c, ...listChange(c, ["1", "1", "invalid"], "block") };
  expect(next.allow).toEqual([]);
  expect(next.block).toEqual(["1"]);
  expect(assess("1", "none", next).match).toBe(true);
  expect(assess("1", "auto", { ...next, enabled: false }).match).toBe(false);
});
