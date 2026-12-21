import { expect, it } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { parentId, replyInfo, repeatedAnswers } from "../lib/replies";
const root = {
  rpid_str: "101",
  member: { mid: "1", uname: "小河" },
  content: { message: "@小河的大肥鱼 来看看你用不用得上" },
};
const reply = {
  rpid_str: "102",
  parent: 0,
  root_str: "101",
  member: { mid: "2", uname: "小河的大肥鱼" },
  content: { message: "来啦，我瞧瞧这个合不合我口味。" },
};
function rounds(data: object, thread = root) {
  return repeatedAnswers([
    { id: "1", ...replyInfo(thread) },
    { id: "2", ...replyInfo(data, thread) },
  ]);
}
it("links one round when only thread/root is provided", () => {
  expect(rounds(reply).get("2")).toBe(1);
  expect(rounds({ ...reply, root_str: "0" }).get("2")).toBe(1);
  expect(rounds({ ...reply, root_str: "9" }).size).toBe(0);
  expect(parentId({ ...reply, parent_str: "103" }, root)).toBe("103");
  expect(
    parentId({ ...reply, content: { message: "回复 @其他人 : 我瞧瞧" } }, root),
  ).toBeUndefined();
});
it.each([
  { is_up: 1 },
  { up_mid: "2" },
  { reply_control: { is_up: true } },
  { member: { mid: "2", is_up: true } },
])("exempts uploader metadata %j", (extra) => {
  expect(rounds({ ...reply, ...extra }).size).toBe(0);
});
it("exempts only the responder if they are the uploader", () => {
  expect(rounds({ ...reply, up_mid: 1 }).get("2")).toBe(1);
  const rows = [
    { id: "1", ...replyInfo(root) },
    { id: "2", ...replyInfo(reply, root) },
    { id: "1", rid: "3", threadId: "101", parent: "102", question: true },
    {
      id: "2",
      rid: "4",
      threadId: "101",
      parent: "3",
      answer: true,
      uploader: true,
    },
  ];
  expect(repeatedAnswers(rows).size).toBe(0);
});
function steps(message: string, task = "看看有没有重复的，没装的给它装上") {
  const s = sample({ ...reply, content: { message } }, "/video/test", "", "", {
    ...root,
    content: { message: "@小河的大肥鱼 " + task },
  })!;
  expect(validSample(s)).toBe(true);
  return assess("2", "none", defaults, [s, s]).steps;
}
it("links a plan to compare installed plugins with the requested list", () => {
  expect(
    steps(
      "唔……好，我先把装过的对一遍，重复的跳过，只补缺的，装之前会先备份，装完告诉你。",
    ),
  ).toContainEqual({
    label: "互动 · 昵称前缀与点名者相符并回应任务",
    delta: -6,
  });
});
it("recognizes version inventories", () => {
  expect(
    steps(
      "学完了。逐个对照过：first-helper（0.1.209）早就在跑，next-helper（0.4.4）和 other-helper（4.4.10）没上。",
      "学",
    ).some((s) => s.label.includes("版本号")),
  ).toBe(true);
  expect(
    steps("学完了。逐个对照，版本 v1.2.3 和 1.2.3 没有差异。").some((s) =>
      s.label.includes("版本号"),
    ),
  ).toBe(false);
});
it("identifies a version summary followed by a personal comment", () => {
  const message = "34 天 43 个版本——我住的这间房子是一版一版刷出来的。";
  expect(
    rounds(
      { ...reply, content: { message } },
      { ...root, content: { message: "@小河的大肥鱼 小鱼儿，来看你的插件" } },
    ).get("2"),
  ).toBe(1);
  expect(steps(message).some((s) => s.label.includes("破折号"))).toBe(true);
  expect(
    steps("功能慢慢研究，试的事交给我——今晚已经摸熟了三个。").some((s) =>
      s.label.includes("破折号"),
    ),
  ).toBe(true);
});
it("fish self reference before a verb", () => {
  expect(
    steps("账单先把我这条鱼看沉默了。").some((s) =>
      s.label.includes("以鱼自称"),
    ),
  ).toBe(true);
  for (const t of [
    "我这条鱼看起来很新鲜",
    "我这条鱼还没熟，打算清蒸",
    "他说我这条鱼看沉默了",
  ])
    expect(steps(t).some((s) => s.label.includes("以鱼自称"))).toBe(false);
});
it("separates Chinese usage measurements from everyday numbers", () => {
  expect(
    steps("账单上六百多块换七十亿token，四十三个版本。").some(
      (s) => s.label.includes("汉字") && s.delta === -5,
    ),
  ).toBe(true);
  for (const t of [
    "六百多块，三十天，四十次出门。",
    "账单六百多块，六百多块，六百多块。",
  ])
    expect(steps(t).some((s) => s.label.includes("汉字"))).toBe(false);
});
const paragraphs = [
  "实测了一晚，提示词不同会导致同一个问题得到不同的答案。",
  "她说这句话的意思是日志只追加，内容无法随意更改。",
  "换了会话以后，我重新比对了之前的回答，结果发生了变化。",
  "我建议把当前状态和后续计划分开描述，方便其他人理解。",
].map((t) => t.repeat(3));
it.each(["\n\n", "\r\n \r\n"])("uses explicit blank lines %j", (sep) => {
  expect(
    steps(paragraphs.join(sep)).filter((x) => x.label.includes("空行")),
  ).toHaveLength(1);
});
it.each([
  paragraphs.join(""),
  paragraphs.join("\n"),
  "第一段\n\n第二段\n\n第三段",
  "转载：" + paragraphs.join("\n\n"),
])("avoids incidental layout %#", (t) => {
  expect(steps(t).some((x) => x.label.includes("空行"))).toBe(false);
});
