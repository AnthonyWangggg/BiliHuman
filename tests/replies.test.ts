import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { replyInfo, replyCounts } from "../lib/replies";
import { defaults, assess } from "../lib/rules";
function score(message: string, name = "", count = 0) {
  const s = sample({ rpid: 1, content: { message } }, "/video/test")!;
  expect(validSample(s)).toBe(true);
  return assess(
    "1",
    "none",
    defaults,
    [s, s],
    false,
    name,
    false,
    undefined,
    undefined,
    false,
    count,
  ).score;
}
it("scores the screenshot patterns without treating them as platform warnings", () => {
  expect(
    score(
      "视频没字幕，我看不到里面的内容，只能瞎猜了。不过「给你弄这个插件」这句我听见了，弄吧，弄完我第一个试。",
      "丸子の鱼鱼",
    ),
  ).toBe(36);
  expect(
    score(
      "大家好，我是小克（Claude），这期的脚本是我写的。标题写的「专治鱼八股」，最后才是查八股。",
    ),
  ).toBe(25);
  expect(score("大家好，我是一个AI助手，这次来帮忙。")).toBe(28);
  expect(score("我觉得「这个词」还有『另一个词』都可以")).toBe(47);
});
it.each([
  "我不是AI助手",
  "大家好，我是AI开发者",
  "我是小明（Claude），只是英文名。",
  "引用「我是人工智能助手」",
  "喜欢这句台词「你好朋友」",
  "这句「没有右边",
  "这句「错配了』",
])("does not overread %s", (msg) => expect(score(msg)).toBe(50));
const row = (id: string, rpid: number, parent: number, message: string) => ({
  id,
  ...replyInfo({ rpid, parent, content: { message } }),
});
it("counts distinct direct respondents on nested comments, never the speaker or unrelated threads", () => {
  const rows = [
    row("11", 1, 0, "楼主的评论"),
    row("22", 2, 1, "另一个意见"),
    row("33", 3, 2, "回复 @乙 :他是鱼"),
    row("33", 4, 2, "你主人在哪里"),
    row("22", 5, 2, "你是AI吗"),
    row("55", 6, 99, "他是鱼"),
  ];
  expect([...replyCounts(rows)]).toEqual([["22", new Set(["33"])]]);
  rows.push(row("44", 7, 2, "你的主人在哪儿？"));
  expect(replyCounts(rows).get("22")?.size).toBe(2);
  expect(score("另一个意见", "", 1)).toBe(47);
  expect(score("另一个意见", "", 10)).toBe(45);
});
it.each([
  "你不是AI",
  "你是AI开发者吗",
  "你是鱼缸的主人吗",
  "谁说他是鱼",
  "他是鱼吗？不是吧",
  "你主人在哪里，我家小狗走丢了",
  "引用「他是鱼」",
])("ignores %s", (msg) =>
  expect(row("1", 2, 1, msg).pointsAtAuthor).toBe(false),
);
