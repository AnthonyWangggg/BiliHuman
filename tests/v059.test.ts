import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { newer } from "../lib/updates";
const parse = (message: string) =>
  sample({ rpid: 7, content: { message } }, "/video/example")!;
it.each([
  "本喵",
  "本龙",
  "本小姐",
  "本大小姐",
  "本鱼",
  "本鲸",
  "本女仆",
  "本猫娘",
])("combines %s with a performed action", (name) => {
  const s = parse(name + "今天到了（轻轻晃了晃尾巴）");
  expect(s.acting).toBe("both");
  expect(validSample(s)).toBe(true);
  expect(validSample({ ...s, acting: "raw" })).toBe(false);
});
it.each(["（眨了眨眼）", "(悄悄竖起耳朵)", "（歪了歪头）", "（尾巴晃了晃）"])(
  "action %s",
  (cue) => expect(parse("刚才看到啦" + cue).acting).toBe("action"),
);
it.each([
  "本来我就没去",
  "这本龙族很好看",
  "本地的猫很可爱",
  "本小姐姐喜欢这段音乐",
  "模仿本龙今天的语气（摇尾巴）",
  "我不是本喵",
  "她说本小姐来了（眨眼）",
  "「本鲸今天来了（歪头）」",
  "我家的猫（尾巴很长）",
  "时间是明天（周三）",
  "今天……算了——下次吧",
  "你说得对，但是我不喜欢",
])("no role or cadence for %s", (msg) => {
  const s = parse(msg);
  expect(s.acting).toBeUndefined();
  expect(s.cadence).toBeUndefined();
});
it("explains the role score separately", () => {
  const result = assess("1", "none", defaults, [
    parse("本龙今天到了（摸了摸龙角）"),
  ]);
  expect(result.steps).toContainEqual({
    label: "评论 · 角色自称与括号动作",
    delta: -8,
  });
});
it.each([
  "你说得对，但这并不意味着我同意。",
  "稳。认下来。我不催你。",
  "这句我认——你去——我守着。",
])("recognizes paired cues %s", (msg) =>
  expect(parse(msg).cadence).toBeTruthy(),
);
it.each([
  "v0.5.9",
  "v0.5.8",
  "v0.6.0-rc1",
  "v0.6.1/other",
  null,
  "0.5",
  "v0.5.9.1",
])("ignores %s", (tag) => expect(newer(tag, "0.5.9")).toBe(""));
it.each(["0.5.10", "0.6.0", "1.0.0"])("notifies for %s", (v) =>
  expect(newer("v" + v, "0.5.9")).toBe(v),
);
