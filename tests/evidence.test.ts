import { it, expect } from "vitest";
import {
  day,
  mergeHistory,
  platformWarning,
  sample,
  validSample,
} from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
const make = (
  rid: number,
  text = "作为一个AI助手，我可以帮你整理这些重要的知识点。",
  video = 1,
) =>
  sample({ rpid: rid, oid: video, content: { message: text } }, "/video/test")!;
it("matches platform account warning only", () => {
  expect(platformWarning("此账号疑为AI账号，请注意甄别内容真实性")).toBe(true);
  expect(platformWarning("此视频含AI生成内容")).toBe(false);
  expect(platformWarning("有人说此账号疑为AI账号，请注意甄别内容真实性")).toBe(
    false,
  );
});
it("platform evidence takes precedence without overriding user controls", () => {
  expect(assess("1", "none", defaults, [], true)).toMatchObject({
    score: 10,
    match: true,
  });
  expect(
    assess("1", "none", { ...defaults, allow: ["1"] }, [], true).match,
  ).toBe(false);
  expect(
    assess("1", "none", { ...defaults, threshold: 10 }, [], true).match,
  ).toBe(false);
});
it("deduplicates re-rendered comments and expires old evidence", () => {
  const s = make(1);
  const h = mergeHistory(
    {},
    [
      ["1", s],
      ["1", s],
    ],
    1,
  );
  expect(mergeHistory(h, [["1", s]], 2)["1"]?.samples).toHaveLength(1);
  expect(mergeHistory(h, [], 7 * day + 1)).toEqual({});
  expect(JSON.stringify(h)).not.toContain("知识点");
  expect(validSample({ ...s, key: "invalid" })).toBe(false);
});
it("keeps single comments and role play below confidence gate", () => {
  for (const text of [
    "本猫今天来打个招呼喵",
    "作为一个AI助手，我不能提供这个回答",
  ]) {
    const s = make(1, text);
    expect(
      assess("1", "hint", { ...defaults, threshold: 100 }, [s, s, s, s]).match,
    ).toBe(false);
  }
});
it("scores independent cross-video repetition and model signals", () => {
  const group = [make(1), make(2), make(3), make(4, undefined, 2)];
  const result = assess("1", "none", defaults, group);
  expect(result.match).toBe(true);
  expect(result.reason).toContain("跨视频");
  expect(assess("1", "none", defaults, group.slice(0, 3)).match).toBe(false);
});
it("does not count common short replies as a long template", () => {
  const group = [1, 2, 3, 4].map((i) => make(i, "谢谢分享", i));
  expect(assess("1", "none", defaults, group).reason).not.toContain("重复");
});
it("ignores missing ids and non-text comments", () => {
  expect(sample({ content: { message: "test" } }, "/")).toBeUndefined();
  expect(sample({ rpid: 1 }, "/")).toBeUndefined();
});
it("caps per-account observation window", () => {
  const items = Array.from(
    { length: 50 },
    (_, i): [string, ReturnType<typeof make>] => ["1", make(i + 1)],
  );
  expect(mergeHistory({}, items, Date.now())["1"]?.samples).toHaveLength(24);
});
