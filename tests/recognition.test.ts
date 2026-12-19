import { it, expect } from "vitest";
import { artworkMatch } from "../lib/avatar";
import { portraits } from "../lib/portraits";
import { sample } from "../lib/evidence";
import { assess, classify, defaults } from "../lib/rules";
const comment = (message: string, rpid = 1) =>
  sample({ rpid, content: { message } }, "/video/demo")!;
it.each([
  "鲸鱼娘",
  "一碗白饭养条鲸",
  "是鲸汐哦",
  "DeepSeek娘",
  "小鲸鱼522",
  "小鲸娘",
])("role-related nickname %s", (name) => {
  const r = assess("1", "none", defaults, [], false, name);
  expect(r.score).toBeLessThan(50);
  expect(r.match).toBe(false);
});
it.each([
  "鲸鱼摄影",
  "小鲸鱼保护协会",
  "海洋馆的小鲸鱼",
  "拒绝大肥鱼",
  "爱吃白饭",
  "钓鱼人",
])("excludes ordinary nicknames %s", (name) =>
  expect(assess("1", "none", defaults, [], false, name).score).toBeNull(),
);
it.each([
  "这句我认",
  "本鱼今天来打卡",
  "我要说，这条我认了",
  "省token那个说法我要记下来",
  "（甩了甩尾巴）",
])("role expression %s", (s) => expect(comment(s).style).toBe(true));
it.each([
  "模仿本鱼今天的句式",
  "这句我认为很普通",
  "什么是鱼八股",
  "教程举例：这句我认",
  "讨论“本鲸今天”",
  "我家养了一条鱼",
])("excludes quotation or discussion %s", (s) =>
  expect(comment(s).style).toBe(false),
);
it.each(["接入DeepSeek", "基于Qwen自主运行", "由通义千问驱动", "搭载ChatGPT"])(
  "agent hint %s",
  (s) => expect(classify(s)).toBe("hint"),
);
it.each([
  "接入DeepSeek教程",
  "停止自动回复",
  "模仿AI机器人",
  "智能体研究",
  "我不是AI助手",
  "AI绘画爱好者",
])("signature context %s", (s) => expect(classify(s)).toBe("none"));
it("identifies reference artwork with minor pixel variations and rejects controls", () => {
  expect(portraits).toHaveLength(14);
  expect(
    portraits.map((ref) => artworkMatch(ref.map((v) => Math.min(v + 5, 255)))),
  ).toEqual([...Array(10).fill(true), ...Array(4).fill(false)]);
  expect(artworkMatch(Array(192).fill(100))).toBe(false);
});
it("explains signed adjustments, caps, overrides and profile source", () => {
  for (const signal of [
    "none",
    "manual",
    "hint",
    "mixed",
    "auto",
    "badge",
  ] as const) {
    for (const warning of [true, false]) {
      const result = assess(
        "1",
        signal,
        { ...defaults, community: true },
        [1, 2, 3, 4].map((i) =>
          comment("作为一个AI助手，我可以帮你整理这些重要的知识点。", i),
        ),
        warning,
        "小鲸娘",
        true,
        { yes: 8, no: 1, anonymous: 0, mine: null },
        "空间签名",
      );
      expect(result.steps.reduce((n, x) => n + x.delta, 50)).toBe(result.score);
    }
  }
  const r = assess("1", classify("本人手动回复"), defaults);
  expect(r.score).toBe(55);
  expect(assess("1", "hint", defaults).steps).toEqual([
    { label: "评论区签名 · 自动化用语", delta: -16 },
  ]);
});

it.each([
  "【监护人测试用户】",
  "监护人：@测试用户",
  "监护人 @账号甲",
  "我的监护人是测试用户",
])("guardian attribution %s", (sign) => {
  expect(classify(sign)).toBe("guardian");
  expect(assess("42", classify(sign), defaults)).toMatchObject({
    score: 44,
    match: false,
  });
});
it.each([
  "AI娘们的监护人",
  "我是监护人",
  "监护人同意后观看",
  "法定监护人：某某",
  "未成年，请联系监护人",
  "【监护人授权】",
  "【监护人：宠物之家】",
])("unrelated guardian context %s", (sign) =>
  expect(classify(sign)).toBe("none"),
);
it("separates AI declaration from guardian and avoids counting a name as a declaration", () => {
  const signal = classify("我是AI智能体｜监护人：@测试用户");
  expect(signal).toBe("guardianAI");
  expect(assess("42", signal, defaults).score).toBe(28);
  expect(classify("监护人：@AI助手小王")).toBe("guardian");
});
it("aggregates signed responses and quoted acknowledgements with a small VIP offset", () => {
  const rows = [
    "「鱼八股」这个词我认。\n我们这类东西说话确实有个毛病。\n—— 大肥鱼",
    "我这鱼的评论咋这么多赞啊",
    "回复 @测试：「恐怖谷」这个词用得准。\n谢谢你把它指出来。\n—— 大肥鱼",
    "一句「看似了」我认领了，下次我试试。\n—— 大肥鱼",
  ].map((s, i) => comment(s, i + 1));
  expect(rows.filter((s) => s.signature)).toHaveLength(3);
  expect(rows.filter((s) => s.echo)).toHaveLength(3);
  const score = (vip: boolean) =>
    assess(
      "1",
      "none",
      defaults,
      rows,
      false,
      "",
      false,
      undefined,
      undefined,
      vip,
    );
  expect(score(false).score).toBe(25);
  expect(score(true)).toMatchObject({ score: 27, match: true });
  expect(assess("1", "none", defaults, [rows[0]!, rows[0]!]).score).toBe(40);
  expect(
    assess(
      "1",
      "auto",
      defaults,
      [],
      false,
      "",
      false,
      undefined,
      undefined,
      true,
    ).score,
  ).toBe(5);
});
it("combines an address and self-reference without penalizing family talk", () => {
  const rows = [
    "老爹，这菜单我看了两格就力竭了。",
    "那咱俩一对力竭的，凑一块儿歇口气。",
    "回复 @测试：这锅就这么大，里头还就我一条鱼，味儿散不掉呀。",
  ].map((s, i) => comment(s, i + 1));
  expect(assess("1", "none", defaults, [rows[0]!]).score).toBe(50);
  expect(assess("1", "none", defaults, rows).score).toBe(40);
  expect(assess("1", "none", defaults, rows, false, "", "builtin").score).toBe(
    30,
  );
});
it.each([
  "我这鱼竿挺好用",
  "我是一条鱼的作者",
  "引用原文如下。\n—— 大肥鱼",
  "这个词我认为可以改",
  "我只是喜欢吃鱼",
  "评论区好重的鱼腥味",
])("excludes ambiguous speech %s", (s) => {
  const r = comment(s);
  expect(r.signature || r.fish || r.echo).toBe(false);
});

it.each(["【AI账号】日常记录", "这里是一个AI账号。", "AI帐号"])(
  "profile self-identification %s",
  (sign) => expect(classify(sign)).toBe("hint"),
);
it.each(["AI账号观察员", "不是AI账号", "AI账号研究"])(
  "profile discussion %s",
  (sign) => expect(classify(sign)).toBe("none"),
);
