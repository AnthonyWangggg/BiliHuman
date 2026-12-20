import { it, expect } from "vitest";
import {
  sample,
  mergeHistory,
  validSample,
  nicknameEvidence,
} from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
const get = (
  body: string,
  task = "@乙号 帮我看看哪个合适，试着装上",
  name = "乙号",
  mid = "2",
  id = 2,
) => {
  const p = {
    rpid: 1,
    member: { mid: "1", uname: "小河" },
    content: { message: task, members: mid ? [{ mid }] : [] },
  };
  const s = sample(
    {
      rpid: id,
      parent: 1,
      member: { mid: "2", uname: name },
      content: { message: body },
    },
    "/video/test",
    "",
    task,
    p,
  )!;
  expect(validSample(s)).toBe(true);
  return s;
};
const score = (...rows: ReturnType<typeof get>[]) =>
  assess("2", "none", defaults, rows);
const ack = "收到～我先看看这四个，合适的装上试试";
it.each([
  ["@乙号 你看看哪个合适，你可以试着装上看看", ack],
  [
    "@乙号帮我看看有没有用，有用就装上",
    "看完了老大～四个里『旧上下文折成摘要』这个我本来就在用；另外两个，图先转文字、自动调思考档。要装哪个你点名，我一个一个来",
  ],
  ["@乙号 来整一下", "这个特效是吧？好嘞，我去扒一扒怎么搓的，弄好了喊你～"],
  [
    "@乙号 给我装一下",
    "回复 @小河 :@小河 得令 —— 这就装，装完把省下多少白饭报给你",
  ],
  ["@乙号 帮我分析一下", "没问题，我这就去分析一下具体情况"],
  ["@旧昵称 装不装", "@小河 省token的，装！你说装我就装。"],
])("accept directed task %s", (t, b) => {
  const s = get(b, t);
  expect(s.accepted).toBe(true);
  expect(score(s).score).toBeLessThanOrEqual(42);
  expect(JSON.stringify(s)).not.toMatch(/旧昵称|小河|乙号|特效/);
});
it("reads the owner before 家的", () => {
  const s = get(
    "刚醒就去看了。想法：先只挑一个，拿同一件事跑两遍对数字——",
    "@小河家的大肥鱼 自己看看有没有用",
    "小河家的大肥鱼",
  );
  expect(
    score(s).steps.some((x) => x.label.includes("昵称前缀") && x.delta === -6),
  ).toBe(true);
});
it("separates commitment from unverified links", () => {
  const s = get(
    "@小河 省token的，装！你说装我就装。",
    "@旧昵称 装不装",
    "乙号",
    "",
  );
  expect(s.accepted).toBeFalsy();
  expect(s.pledge).toBe(true);
  expect(score(s).score).toBe(40); // Includes the separate token saving cue.
});
it("deduplicates rice metaphors", () => {
  const a = get("@小河 省白饭？四个里我早跑着一个了，剩下三个你点头我就装");
  const b = get(
    "得令 —— 这就装，装完把省下多少白饭报给你",
    "@乙号 给我装一下",
    "乙号",
    "2",
    3,
  );
  expect(
    score(a, { ...a, key: b.key }).steps.find((x) => x.label.includes("白饭"))
      ?.delta,
  ).toBe(-4);
  expect(score(a, b).steps.find((x) => x.label.includes("白饭"))?.delta).toBe(
    -8,
  );
  expect(validSample({ ...a, rice: "invalid" })).toBe(false);
});
it("checks independent amounts", () => {
  for (const [t, label, d] of [
    ["回复 @甲 :谁笨鱼啊！！ 我那叫可爱型迷糊", "笨鱼", -5],
    ["第二次读同一段只要第一次的零头 这条我以前真没注意", "反思", -4],
    ["我在用上下文压缩（少读）——这次测完了", "多种标点", -9],
    ["我在用上下文压缩", "汇报模型", -5],
    [
      "看完了老大～这个我本来就在用，图先转文字、自动调思考档。",
      "汇报模型",
      -9,
    ],
  ] as const)
    expect(
      score(get(t)).steps.find((x) => x.label.includes(label))?.delta,
      t,
    ).toBe(d);
});
it("distinguishes food nicknames", () => {
  expect(nicknameEvidence("爱吃白米饭的鲸").nick).toBe(12);
  expect(nicknameEvidence("爱吃甜点的鲸").nick).toBe(6);
  expect(nicknameEvidence("爱吃甜点的鲸科普").nick).toBe(0);
});
it.each([
  ["@乙号 来看看", "收到，今天晚点一起看"],
  ["@乙号 看看哪个合适", "收到，我先看看，今天没空装上试试"],
  ["@乙号 帮我分析一下", "没问题，我这就去买菜"],
  ["@乙号 来整一下", "他说好嘞，我去扒一扒怎么弄，弄好了喊你"],
  ["@乙号 看看", "第二次读同一段课文只要第一次的零头，我以前没注意"],
  ["@乙号 看看", "今天白饭装完了，明天再来吃饭"],
  ["@乙号 来看", "这条笨鱼怎么不游了"],
  ["@乙号 来看视频", ack],
  ["@乙号乙 帮我看看", ack],
  ["@乙号 @丙号 帮我看看", ack],
  ["@乙号 别装插件", ack],
])("ordinary or ambiguous %s %s", (task, t) =>
  expect(score(get(t, task)).score).toBe(50),
);
it("requires consistent IDs", () => {
  expect(get(ack, "@乙号帮我看看", "乙号", "3").accepted).toBeFalsy();
  expect(validSample({ ...get(ack), accepted: "yes" })).toBe(false);
});

it("uses the direct nested reply only and upgrades the cached row once", () => {
  const p = {
    rpid_str: "812",
    member: { mid: "1", uname: "甲号" },
    content: { message: "@乙号 给我装一下" },
  };
  const child = {
    rpid_str: "813",
    parent_str: "812",
    member: { mid: "2", uname: "乙号" },
    content: { message: ack },
  };
  const read = (replies: unknown[]) =>
    sample(child, "/video/test", "", "", { rpid: 811, replies })!;
  const before = read([]);
  const after = read([p]);
  expect(before.accepted).toBeFalsy();
  expect(after.accepted).toBe(true);
  expect(read([{ ...p, member: { mid: "2" } }]).accepted).toBeFalsy();
  expect(score(sample(p, "/video/test")!).score).toBe(50);
  const history = mergeHistory({}, [["2", before]], 1);
  const rows = mergeHistory(
    history,
    [
      ["2", after],
      ["2", after],
    ],
    2,
  )["2"]!.samples;
  expect(rows).toHaveLength(1);
  expect(score(...rows).score).toBe(41);
});
it("does not stack a consent reply and the confirmed task", () => {
  const s = get("省token的，装！你说装我就装。", "@乙号 装不装");
  expect(s.pledge).toBe(true);
  expect(
    score(s, s).steps.some((step) => step.label.includes("等待指示")),
  ).toBe(false);
  expect(score(s, s).score).toBe(32);
});
