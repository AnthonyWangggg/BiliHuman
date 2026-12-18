import { expect, it } from "vitest";
import { author, member, uid } from "../lib/data";
import { area } from "../lib/sites";
it.each([
  0,
  -1,
  1.2,
  Number.MAX_SAFE_INTEGER + 1,
  null,
  "01",
  "1e9",
  "123/4",
  "",
])("rejects invalid uid %j", (value) => expect(uid(value)).toBeUndefined());
it("preserves string precision", () =>
  expect(uid("9007199254740993")).toBe("9007199254740993"));
it("checks link origin", () => {
  expect(author("//space.bilibili.com/123/video?x=1")).toBe("123");
  expect(author("https://space.bilibili.com.example.org/123")).toBeUndefined();
});
it.each([
  "DeepSeek研究员",
  "鲸鱼娘",
  "含 AI 生成内容",
  "知名科技UP主",
  "AI 智能体爱好者",
])("does not infer identity from %s", (name) => {
  expect(
    member({
      member: { uname: name, sign: name, official_verify: { desc: name } },
    }).badge,
  ).toBe(false);
});
it("separates candidate from signature", () =>
  expect(
    member({ member: { official_verify: { desc: "AI智能体" } } }).badge,
  ).toBe(true));
it("handles missing metadata", () =>
  expect(member(null)).toEqual({ id: undefined, sign: false, badge: false }));
it("distinguishes SPA routes", () =>
  expect(
    ["/", "/video/test", "/dynamic"].map((path) =>
      area(new URL(path, "https://www.bilibili.com")),
    ),
  ).toEqual(["首页", "视频", "其他"]));
