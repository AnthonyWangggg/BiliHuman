import { expect, it } from "vitest";
import {
  sample,
  validSample,
  mergeHistory,
  day,
  evaluate,
  reviewPattern,
} from "../lib/evidence";
import { repeatedHabit } from "../lib/habits";
const make = (message: string, i: number, video = i + 1, reply = true) =>
  sample(
    { rpid: i + 1, oid: video, parent: reply ? 99 : 0, content: { message } },
    "/video/test",
  )!;
const revision = [
  "你说得对，刚才那段话绕得太远了，下次先说重点再展开。",
  "提醒得好，我差点又给每个问题都写一段总结，以后少说这些套话。",
  "说到点上了，这个例子放在开头太生硬，往后试试直接从现场开始。",
];
const contrasts = [
  "这个观察很准，不过我觉得更准确地说是故事本身有感染力。",
  "你说得对，但真正留下来的其实是那些沉默的镜头。",
  "这个观点很有道理，只是换句话说，这也是给观众的一个选择。",
];
const inspect = [
  "我自己复盘了今天的评论，发现模板出现了好多次。",
  "我刚翻了昨天写的发言，又有不少套话忘记删掉了。",
  "我来检查一下回复里的开场白，最近确实有点生硬。",
];
const roles = [
  "好的，本鱼改用手绘图来解释这段复杂的故事。",
  "行吧，本鲸换一个方式讲清楚这个镜头的意思。",
  "收到，本鱼决定从今天开始少用一半的破折号。",
];
const batch = (list: string[], same = false, reply = true) =>
  list.map((t, i) => make(t, i, same ? 1 : i + 1, reply));
for (const [lines, shape, points] of [
  [revision, "revise", 8],
  [contrasts, "contrast", 8],
  [inspect, "inspect", 8],
  [roles, "persona", 6],
] as const) {
  it("requires three independent texts for " + shape, () => {
    const rows = batch(lines);
    expect(rows.map((s) => s.habit?.shape)).toEqual(Array(3).fill(shape));
    expect(repeatedHabit([rows[0]!, rows[1]!, rows[0]!])).toBeUndefined();
    expect(repeatedHabit(rows)?.points).toBe(points);
    expect(
      evaluate("none", rows).steps.filter((x) => x.label.includes("跨视频")),
    ).toHaveLength(1);
  });
}
it("requires replies for acceptance and commitment", () =>
  expect(repeatedHabit(batch(revision, false, false))).toBeUndefined());
it("guards one conversation and preserves cross-video review semantics", () => {
  expect(repeatedHabit(batch(revision, true))).toBeUndefined();
  const rows = batch(roles, true);
  expect(reviewPattern(rows, 2)).toBe(false);
  expect(repeatedHabit(rows)?.points).toBe(4);
  expect(evaluate("none", rows).steps).toContainEqual({
    label: expect.stringContaining("同视频 · 反复使用鱼系自称"),
    delta: -4,
  });
});
it("prefers matching bookends over persona and frame", () => {
  const rows = batch(
    [
      "照片里面的雨滴非常清晰",
      "舞台中央的色彩有点奇怪",
      "街边的叫卖声让我很感动",
    ].map((t) => "本鱼今天来聊一聊，" + t + "，这句话我先记在小本本上。"),
  );
  expect(repeatedHabit(rows)?.points).toBe(10);
  expect(
    evaluate("none", rows).steps.filter((x) => x.label.includes("跨视频")),
  ).toEqual([{ label: expect.stringContaining("相同开场与收尾"), delta: -10 }]);
});
it("excludes common greetings, jokes, quotes and numeric swaps", () => {
  for (const rows of [
    batch(contrasts.map((t) => "模仿一下：" + t)),
    batch(revision.map((t) => "“" + t + "” 这条评论写得很有意思")),
    batch(
      ["甲", "乙", "丙"].map(
        (x, i) =>
          "回复 @" +
          x +
          "：你说得对，“" +
          x +
          "”这里的第" +
          i +
          "段我之前没有注意到，下次试试换一个例子。",
      ),
    ),
    batch(
      ["吉他", "二胡", "钢琴"].map(
        (t) =>
          "非常感谢你的分享，今天的" + t + "演奏真精彩，祝你每天都有好心情。",
      ),
    ),
    batch(["好的", "收到", "辛苦了"].map((t) => t + "，谢谢你来评论区观看。")),
  ])
    expect(repeatedHabit(rows)).toBeUndefined();
});
it("keeps only bounded fingerprints and categories, respecting UID and history expiry", () => {
  const rows = batch(revision);
  const h = mergeHistory(
    {},
    rows.map((s, i) => [i ? "1" : "2", s]),
    1,
  );
  expect(repeatedHabit(h["1"]!.samples)).toBeUndefined();
  const joined = mergeHistory(h, [["1", rows[0]!]], 2);
  expect(repeatedHabit(joined["1"]!.samples)?.points).toBe(8);
  expect(JSON.stringify(joined)).not.toMatch(/你说得对|生硬|提醒得好/);
  expect(mergeHistory(joined, [], 7 * day + 2)).toEqual({});
  const s = rows[0]!;
  expect(validSample({ ...s, habit: undefined })).toBe(true);
  for (const patch of [
    { shape: "constructor" },
    { body: "明文" },
    { ends: "invalid" },
    { raw: "text" },
  ])
    expect(validSample({ ...s, habit: { ...s.habit, ...patch } })).toBe(false);
});
it("does not add a habit penalty when verbatim copies already trigger a rule", () => {
  const rows = batch([...contrasts, contrasts[0]!, contrasts[0]!]);
  const result = evaluate("none", rows);
  expect(result.steps.filter((x) => x.label.includes("跨视频"))).toEqual([
    { label: "跨视频 · 重复长文本", delta: -35 },
  ]);
});
it("keeps ordinary first-person opinions and signoffs neutral", () => {
  const rows = batch(
    ["天气", "场地", "运气"].map(
      (topic) =>
        "这件事我认为主要看" + topic + "，下次试试换一个地方再去拍照。",
    ),
  );
  expect(rows.every((s) => !s.habit)).toBe(true);
  expect(evaluate("none", rows).score).toBe(50);
});
it("does not turn three ordinary replies into a same-video penalty with only one persona", () => {
  const rows = batch(
    ["本鱼今天来回答。" + revision[0], ...revision.slice(1)],
    true,
  );
  expect(repeatedHabit(rows)).toBeUndefined();
});
it("keeps a platform warning authoritative over a local pattern", () => {
  expect(evaluate("none", batch(revision), true).score).toBe(10);
});
