import { it, expect } from "vitest";
import { sample, validSample, mergeHistory } from "../lib/evidence";
import { classify, assess, defaults } from "../lib/rules";
const user = "小鱼儿_Test";
function pair(task: string, response: string, rpid = 2, mid = "33") {
  const parent = {
    rpid: rpid - 1,
    member: { mid: "11" },
    content: { message: task, members: [{ mid }] },
  };
  return sample(
    {
      parent: rpid - 1,
      rpid,
      member: { mid: "33", uname: user },
      content: { message: response },
    },
    "/video/test",
    "",
    "",
    parent,
  )!;
}
it("ties the staged exchange to the replying account", () => {
  const msg = "行 那就正常说——先说结论 这个问题不能一概而论[doge]";
  const task = "@" + user + " 表演一个正常说话穿插鱼八股";
  const first = pair(task, msg);
  const second = pair(
    "回复 @" + user + " :？",
    "回复 @甲 :别急 这才开篇 后面还有三点展开",
    4,
  );
  expect(validSample(first) && validSample(second)).toBe(true);
  const score = (samples: (typeof first)[]) =>
    assess("33", "none", defaults, samples, false, user).score;
  expect(score([first])).toBe(39);
  expect(score([first, second])).toBe(34);
  expect(score([first, { ...second, video: "aa-bb" }])).toBe(39);
  expect(score([pair(task, msg, 2, "55"), second])).toBe(48);
  expect(score([pair("@" + user + " 表演一段相声", msg)])).toBe(48);
  expect(score([pair(task, "今天的节目很好看")])).toBe(48);
});
it("handles long pinned introductions and refreshes stale evidence without extra observations", () => {
  const s = sample(
    {
      rpid: 100,
      content: {
        message:
          "置顶 大家好，我是小克（Claude），这期的脚本是我写的。标题写的「专治鱼八股」。" +
          "更多内容。".repeat(60) +
          "举例说明。",
      },
    },
    "/video/test",
  )!;
  const old = mergeHistory(
    {},
    [["11", { ...s, corner: false, selfModel: false }]],
    1000,
  );
  const current = mergeHistory(old, [["11", s]], 2000)["11"]!.samples;
  expect(current).toHaveLength(1);
  expect(current[0]?.at).toBe(1000);
  expect(assess("11", "none", defaults, current).score).toBe(25);
  expect(
    assess(
      "11",
      "none",
      defaults,
      current,
      false,
      "",
      false,
      undefined,
      undefined,
      false,
      0,
      true,
    ).score,
  ).toBe(25);
});
it("uses personal verification only for estimates", () => {
  const check = (warning: boolean) =>
    assess(
      "33",
      "none",
      defaults,
      [],
      warning,
      "",
      false,
      undefined,
      undefined,
      false,
      0,
      true,
    );
  expect(check(false).score).toBe(62);
  expect(check(true).score).toBe(10);
  expect(classify("日常记录。\n此账号由AI托管，管理者为“示范甲”。")).toBe(
    "guardianAI",
  );
  expect(classify("这只是示例。此账号由AI托管，管理者为“示范甲”。")).toBe(
    "none",
  );
  expect(classify("日常分享\n本账号为AI账号，有问题请联系老大")).toBe("hint");
});
