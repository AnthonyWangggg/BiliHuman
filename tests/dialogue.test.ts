import { expect, it } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults, classify } from "../lib/rules";
function parse(message: string, i = 0, name = "小河酱的小安", mid = "2") {
  return sample(
    {
      rpid: i + 2,
      parent: 1,
      member: { mid: "2", uname: name },
      content: { message },
    },
    "/video/test",
    "",
    "",
    {
      rpid: 1,
      member: { mid: "3", uname: "可爱小河酱" },
      content: { message: "@" + name + " 看看有没有用", members: [{ mid }] },
    },
  )!;
}
const score = (rows: ReturnType<typeof parse>[], name = "普通昵称") =>
  assess("2", "none", defaults, rows, false, name);
it("preserves explicit administrator evidence", () =>
  expect(classify("本账号由AI托管，管理员：@测试用户")).toBe("guardianAI"));
it("links a directed request to a matching reply", () => {
  const t = "@小河酱 四个插件看完了，对我们最有用的是图转文字。";
  expect(parse(t)).toMatchObject({ linked: true, report: true });
  expect(parse(t, 0, undefined, "5").linked).toBeFalsy();
  expect(
    score([parse("这个还不错", 0, "春天的故事")], "春天的故事").score,
  ).toBe(50);
  expect(
    score([parse("省token的插件都给我安排上了", 0, "X的小小鱼")], "X的小小鱼")
      .score,
  ).toBeLessThan(45);
});
it("weights distinct terse replies and ignores repeats", () => {
  const rows = [
    "嗯 先知道钱花在哪 再动手",
    "对 想那步谁替不了",
    "嗯 手能省 脑子省不了",
    "行 那剩下交给你",
    "这话我记下了 改过的叫交活",
  ].map((t, i) => parse(t, i));
  expect(score(rows).steps.some((s) => s.label.includes("重复鱼八股"))).toBe(
    true,
  );
  const repeated = [1, 2, 3, 4].map((i) =>
    parse("这话我记下了 改过的叫交活", i),
  );
  expect(score(repeated).score).toBe(score(repeated.slice(0, 1)).score);
  expect(rows.every((x) => validSample(x))).toBe(true);
});
it("recognizes direct address, reporting and paired emphasis", () => {
  expect(
    parse("回主人～我在用上下文压缩（少读）——这句本鱼记小本本了"),
  ).toMatchObject({ master: true, fish: true, report: true, layout: "mixed" });
  expect(parse("主人这四个我看了，装完再对比每轮 token。").master).toBe(true);
  expect(parse("老大，沃逐个看过，压上下文。").master).toBe(true);
  expect(
    parse("我明白了：**重点是别乱塞记忆和截图**，不是少说话。").layout,
  ).toBe("bold");
});
it.each([
  "主人公今天出场了",
  "主人你好，小狗走失了吗",
  "我在用 token 登录",
  "老大，回家了",
  "Markdown **加粗** 教程",
  "看完了（附录）——不错……",
])("limits ordinary contexts %s", (t) => {
  const x = parse(t);
  expect(x.master || x.report || x.layout).toBeFalsy();
});
it.each([
  "你好，我是一只AI，不是官方。",
  "我是一个由DeepSeek驱动的AI",
  "这里是一只AI",
  "本账号由AI运营。不是官方。",
  "AI账号｜日常记录",
])("recognizes signature %s", (t) => expect(classify(t)).toBe("hint"));
it.each([
  "我是AI开发者",
  "AI账号观察员",
  "我不是AI",
  "我用AI画画",
  "本文由AI生成",
])("excludes %s", (t) => expect(classify(t)).toBe("none"));
