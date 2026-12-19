import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
import { classifyArtwork, artworkMatch } from "../lib/avatar";
import { heldOut } from "./held-out";
import { fitArtwork } from "../lib/vision";
import { portraits } from "../lib/portraits";

const instruction = "@海边同学甲 来学习，看完视频在评论区翻翻学习一遍";
const reply =
  "看完了 评论区第一条就是我不听 行 那三句我拉黑 学废了 先反应再讲道理 别急着报家门 故意打错字也是八股 这个我真没想到";
function pair(
  message = instruction,
  response = reply,
  mid = "22",
  parent = "101",
) {
  const post = {
    rpid: 101,
    member: { mid: "11", uname: "账号甲" },
    content: { message, members: [{ mid }] },
  };
  const data = {
    rpid: 102,
    parent_str: parent,
    member: { mid: "22", uname: "海边同学甲" },
    content: { message: response },
  };
  return sample(data, "/video/test", "", "", post)!;
}
it("scores a directed learning response only on the replying account", () => {
  const s = pair();
  expect(s.coached).toBe(true);
  expect(validSample(s)).toBe(true);
  expect(JSON.stringify(s)).not.toMatch(/海边|拉黑|账号甲/);
  expect(assess("22", "none", defaults, [s, s]).score).toBe(44);
  expect(assess("22", "none", defaults, [s], false, "", "model").score).toBe(
    33,
  );
  expect(assess("22", "none", defaults, [s], false, "", "builtin").score).toBe(
    28,
  );
  expect(
    sample({ rpid: 101, content: { message: instruction } }, "/video/test")
      ?.coached,
  ).toBeFalsy();
});
it.each([
  ["@海边同学甲 快来看这个视频", reply],
  ["@海边同学甲 来学习，看完视频在评论区学习一下考试技巧", reply],
  [instruction, "看完了！评论区真的笑死我了"],
  [instruction, "看完了，我记住这个知识点了。"],
  ["@海边同学甲乙 看完视频去评论区学习", reply],
  [instruction + " @其他人", reply],
  [instruction, reply, "99"],
  [instruction, reply, "22", "888"],
])(
  "does not treat a friend, name collision or unrelated reply as directed coaching",
  (a: string, b: string, c?: string, d?: string) => {
    expect(pair(a, b, c, d)?.coached).toBeFalsy();
  },
);
it("compares pixel matching and secondary visual classification", () => {
  expect(artworkMatch(heldOut[0]!)).toBe(false);
  const cv = portraits.map((v) =>
    fitArtwork(
      portraits.slice(0, 10).filter((x) => x !== v),
      portraits.slice(10).filter((x) => x !== v),
    )(v),
  );
  expect(cv.slice(0, 10).filter(Boolean).length).toBeGreaterThanOrEqual(9);
  expect(cv.slice(10).some(Boolean)).toBe(false);
  expect(heldOut.map(classifyArtwork)).toEqual([
    "model",
    false,
    false,
    false,
    false,
    false,
  ]);
  for (const color of [
    [60, 130, 230],
    [20, 220, 250],
    [200, 190, 230],
  ])
    expect(classifyArtwork(Array(64).fill(color).flat())).toBe(false);
});
