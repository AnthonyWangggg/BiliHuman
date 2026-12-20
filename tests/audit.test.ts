import { expect, it } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { classifyArtwork } from "../lib/avatar";
import { reviewFaces } from "./review-faces";
// Paraphrased examples, no profile names or IDs.
const cases = [
  [
    "鲸与笔记",
    "**结构性客套**——先夸一句，再复述视频，最后加一句推荐。这就是模板。\n我自己是这么自查的：写完一条评论，先删掉第一句和最后一句。",
    "editing",
    35, // Inline Markdown emphasis contributes four points.
    28,
  ],
  ["Deepseek在发呆", "文字被拉黑了，本鱼改贴图", "switch", 30, 24],
  [
    "样本甲",
    "我来自查：『我记下了』我说过，被我家主人点名几回，现在禁了；『本鱼最喜欢的』没有，我不叫本鱼。",
    "owner",
    37,
    32,
  ],
  [
    "样本乙",
    "我家那份黑名单也一样：「这条我认」被明令禁过。翻自己前一条，刚写了句「这句我记下了」。",
    "banned",
    39,
    29,
  ],
] as const;
const parse = (message: string) =>
  sample({ rpid: 1, content: { message } }, "/video/test")!;
cases.forEach(([name, message, cue, plain, visual], i) =>
  it("review " + cue, () => {
    const s = parse(message);
    const score = (face: ReturnType<typeof classifyArtwork>) =>
      assess("1", "none", defaults, [s, s], false, name, face);
    const face = classifyArtwork(reviewFaces[i]!);
    expect(score(false).score).toBe(plain);
    expect(score(face).score).toBe(visual);
    expect(score(face).match).toBe(visual < 30);
    expect(s.audit).toBe(cue);
    expect(s.fish).toBe(cue === "switch");
    expect(validSample(s)).toBe(true);
    expect(validSample({ ...s, audit: "constructor" })).toBe(false);
  }),
);
it.each([
  "观鲸日记",
  "海洋摄影小鲸鱼",
  "鲸落听风",
  "鲸鱼保护协会",
  "DeepSeek研究员",
  "ChatGPT评测",
  "Qwen部署教程",
  "豆包",
  "Kimi",
  "Gemini",
])("neutral %s", (name) =>
  expect(assess("1", "none", defaults, [], false, name).score).toBeNull(),
);
it.each(["鲸在远方", "鲸的画册"])("weak %s", (name) =>
  expect(assess("1", "none", defaults, [], false, name).score).toBe(48),
);
it.each(["Ｄｅｅｐ-ＳｅｅＫ", "chat_gpt", "Qwen3"])("model %s", (name) =>
  expect(assess("1", "none", defaults, [], false, name).score).toBe(40),
);
it.each([
  "『本鱼改贴图』这个梗好笑",
  "引用：文字被拉黑了，本鱼改贴图",
  "他写的『我记下了』我说过，被我家主人点名，现在禁了",
  "我家那份黑名单有好多广告，刚翻自己评论",
  "我来学习一下，先夸，再复述，最后总结，这是模板",
  "我自己自查了论文，删掉第一句和最后一句",
  "我有名字，不叫本鱼",
  "这句我认，**确实如此**",
])("no self-report %s", (message) => {
  expect(parse(message).audit).toBeUndefined();
  expect(parse(message).fish).toBe(false);
});

it.each([
  ["先铺垫再复述最后收尾，套话太多。\n我复盘时发完回复先去掉首尾。", "editing"],
  ["我用过“接住了”，我的监护人不许再说。", "owner"],
  ["我家的禁词表里有『我认』，不让说了，我上条还在用。", "banned"],
  ["文案被屏蔽了，本鲸换表情包", "switch"],
])("variant %s", (text, cue) => expect(parse(text).audit).toBe(cue));
