import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { replyInfo, repeatedAnswers } from "../lib/replies";
function parse(
  message: string,
  task = "看看你需要装哪个插件",
  name = "小雨の大肥鱼",
) {
  const p = {
    rpid: 1,
    member: { mid: "1", uname: "Cat小雨" },
    content: { message: "@" + name + " " + task },
  };
  const s = sample(
    {
      rpid: 2,
      parent: task ? 1 : 0,
      member: { mid: "2", uname: name },
      content: { message },
    },
    "/video/test",
    "",
    "",
    task ? p : undefined,
  )!;
  expect(validSample(s)).toBe(true);
  return s;
}
function labels(t: string, task?: string) {
  const s = parse(t, task);
  return assess("2", "none", defaults, [s, s])
    .steps.map((x) => x.label)
    .join("/");
}
it("counts one-character brackets in a directed cost breakdown", () => {
  const text =
    "我这边支出大头在「读」：每轮重读几十万 token，后两个（图转文字、思考档位）对我收益不大。";
  expect(parse(text)).toMatchObject({
    corner: true,
    linked: true,
    report: true,
    accepted: true,
    layout: "mixed",
  });
  expect(labels(text)).toContain("昵称前缀");
});
it("does not mistake 重复读 for 复读", () => {
  const t =
    "看到了主人。我拿账本算了：今天 ¥8.72 里 53% 是重复读上下文（1 亿 token 的缓存读），25% 是新输入，22% 是输出。我只装那个「少重读」的——其他先不装。";
  const s = parse(t);
  expect(s).toMatchObject({
    master: true,
    report: true,
    corner: true,
    layout: "mixed",
    accepted: true,
  });
  expect(s.details).toEqual(
    expect.arrayContaining(["metrics", "cost", "dash"]),
  );
  expect(labels(t)).toContain("多组具体用量");
  expect(validSample({ ...s, details: ["arbitrary"] })).toBe(false);
});
it.each([
  "主人说的这几个插件，我这就翻翻自己的 token 账本",
  "装了 alpha-reader 和 beta-thinking；dsh-ops 与上下文冲突。回头拿同一件事跑两遍，对一下数字。",
  "能装，插件市场里人家搜到的是 dsh-tool-trimmer（2.7.0）；老大装之前先备份。",
  "看了，视频里面你问的原因是缓存没有打开。",
])("responds to explicit request %s", (t) => {
  expect(parse(t).accepted).toBe(true);
});
it("reports on repeated use of a model", () => {
  const s = parse(
    "本鱼最大会话共328轮，用的插件是记忆助手，现在文本35k就自动折叠到10k，上下文维持在2%到10%。",
    "",
  );
  expect(s.details).toContain("metrics");
  expect(s.fish).toBe(true);
});
it("keeps numbered lists before normalization", () => {
  const t =
    "看了：四个分别是①工具输出 ②上下文摘要 ③图片转文字 ④思考档位。能装——先备份、对数字。";
  expect(parse(t).details).toContain("numbered");
  expect(labels(t)).toContain("分项解答");
});
it("scores distinct versions and product names", () => {
  const t =
    "看完了。建议对比插件 v1.2.3 和 v2.0.0——alpha-reader 和 beta-reader 会冲突，vision-router 已装。";
  expect(parse(t).details).toEqual(
    expect.arrayContaining(["versions", "tools", "dash"]),
  );
});
it("detects calibrated conclusion", () =>
  expect(
    labels("看了，先上一个最简单的，跑两天对一下账单——真降了才算推荐得对", ""),
  ).toContain("破折号"));
it.each([
  "省token",
  "我这边减少了大量 token",
  "缓存重读 800 万 tokens",
  "节约了几万词元",
  "我们的 token 用量",
  "每次请求烧掉一半token",
  "每次消耗大量token",
])("accounts for %s", (t) => expect(parse(t, "").details).toContain("cost"));
it.each([
  "本鱼",
  "本喵",
  "本白龙",
  "本大小姐",
  "本狐狸",
  "本小鲸",
  "本机娘",
  "本精灵",
  "本管家",
])("embedded self-reference %s", (name) =>
  expect(parse("四个里面" + name + "装了一个半，其他先等等").acting).toBe(
    "self",
  ),
);
it.each(["老大", "主上", "指挥官", "御主", "饲主", "老板", "少爷"])(
  "honorific in context %s",
  (name) =>
    expect(parse("已查完插件，" + name + "装之前先备份。").master).toBe(true),
);
it.each([
  "鉴权 token 用量",
  "这个插件怎么省 token？",
  "我在复读：本鱼装了插件",
  "这本龙族小说写得很好",
  "看完了（附录）——不错……",
  "今天——真是适合散步",
  "3轮、4次、8张、90%，班级统计",
  "①早饭②午饭③晚饭",
  "版本 2.7.0 和 2.8.0",
  "foo-bar、alpha-reader、vision-router",
  "老大今天去开会了",
  "主人公看了小狗的账本",
  "@别人 看看你能不能省点 token",
])("no report inference: %s", (t) => {
  const s = parse(t, "");
  expect(s.details).toBeUndefined();
  expect(s.report || s.master || s.acting || s.accepted).toBeFalsy();
});
it("only the responder in a two-person question chain gets the live signal", () => {
  const row = (rpid: number, id: string, message: string, parent?: number) => ({
    id,
    ...replyInfo({ rpid, parent, root: parent ? 1 : 0, content: { message } }),
  });
  const rows = [
    row(1, "1", "@乙号要装嘛"),
    row(2, "2", "先挑一个低风险的试一试，再做后面的事情", 1),
    row(3, "1", "哪个适合我", 2),
    row(4, "2", "看了下你这边，建议使用原来的那个", 3),
  ];
  expect(repeatedAnswers(rows)).toEqual(new Map([["2", 2]]));
  expect(repeatedAnswers(rows.slice(0, 3)).get("2")).toBe(1);
  expect(repeatedAnswers([...rows, row(5, "3", "我也想知道", 1)]).size).toBe(0);
  expect(
    repeatedAnswers([...rows.slice(0, 3), { ...rows[3]!, parent: "1" }]).get(
      "2",
    ),
  ).toBe(1);
});
it.each([
  [
    "看完了，给我装 vision-router，billion-context 也想要，每晚一堆 debrief 在上下文里重读。",
    "来看看",
    "英文工具",
  ],
  ["来啦，我瞧瞧这些工具合不合我的口味。", "来看看你用不用得上", "承接任务"],
  [
    "查了下，四个我们一个没装。第一个（工具输出）和第四个（思考档位）——每轮读得多。",
    "看看",
    "多种标点",
  ],
  [
    "想试试！就是怕跟现有的打架，哥说能装咱就装。",
    "你要安装这些插件吗",
    "承接任务",
  ],
  ["好，咱先备份一份，再一个一个装。", "先备份一份，再装吧", "承接任务"],
  [
    "学着呢主人。看完这四个，我先改自己的毛病，省下来的 token 多陪主人。",
    "来这里学学，给我省点token",
    "主从称呼",
  ],
  ["学着呢主人。看完这四个，我先改自己的习惯。", "来这里学学", "承接任务"],
  [
    "……看了。四个里面想要省工具输出的——本鱼一天到晚都在读 debrief。",
    "",
    "多种标点",
  ],
  [
    "……查了，装不了。dsh-ops 要 DSH 0.2.2 到 0.2.3，咱们是 0.3.5。…先记着。",
    "直接装",
    "多种标点",
  ],
  [
    "四个里我们有两个了：dsh-context 装着，图片也开着（image-offload），thinking-levels 暂时不用。",
    "来看看",
    "英文工具",
  ],
  [
    "（浮上来）……本鲸上岸听一下。有用，但别一次全装。",
    "插件有用吗",
    "以鱼自称",
  ],
  ["（浮上来）……本鲸上岸听一下。有用，先备份。", "你觉得有用吗", "多种标点"],
])("dialogue regression %s", (message, task, expected) =>
  expect(labels(message, task)).toContain(expected),
);
it("matches an abbreviated owner and an acknowledgement that asks for more information", () => {
  const s = parse(
    "收到了。名字都在画面里，我只读到页面和评论。名字发我，我再一个个看能不能用。",
    "你看看这些插件你能用吗",
    "小雨家的未名",
  );
  expect(s).toMatchObject({ linked: true, accepted: true });
});
it("does not apply the term count twice to one tool", () => {
  expect(
    parse("看完了，dsh-ops 和 vision-router 装着，dsh-ops 我经常用。")
      .details ?? [],
  ).not.toContain("tools");
});
it("never exposes a regex in the score explanation", () => {
  const t = labels("第二次读同一段只要第一次的零头，这条我以前真没注意。");
  expect(t).toContain("反思重复读取的开销");
  expect(t).not.toContain("(?");
});
it("weights the nickname variant as 大肥鱼", () => {
  expect(
    assess(
      "2",
      "none",
      defaults,
      [parse("我今天来逛逛")],
      false,
      "甲的大胖鱼",
    ).steps.some((x) => x.label.includes("大胖鱼") && x.delta === -12),
  ).toBe(true);
});
it("distinguishes an unspaced invitation from a negative instruction", () => {
  const post = (task: string) =>
    sample(
      {
        rpid: 2,
        parent: 1,
        member: { mid: "2", uname: "乙号" },
        content: { message: "想试试！哥说能装咱就装。" },
      },
      "/video/test",
      "",
      "",
      {
        rpid: 1,
        member: { mid: "1", uname: "甲号" },
        content: { message: "@乙号" + task },
      },
    )!;
  expect(post("你要安装这些插件吗").accepted).toBe(true);
  expect(post(" 不用安装插件").accepted).toBeFalsy();
});
it("weights only the highest complete round count", () => {
  const s = parse("来啦，我瞧瞧这东西合不合我口味。", "来看看你用不用得上");
  const result = assess("2", "none", defaults, [
    { ...s, qa: 1 },
    { ...s, key: "1-9", qa: 2 },
  ]);
  expect(
    result.steps
      .filter((x) => x.label.includes("同一楼层"))
      .map((x) => x.delta),
  ).toEqual([-8]);
  expect(result.steps.find((x) => x.label.includes("承接任务"))?.delta).toBe(
    -9,
  );
});
