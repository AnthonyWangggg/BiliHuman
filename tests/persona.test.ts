import { it, expect } from "vitest";
import { nicknameEvidence, sample, mergeHistory } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";

it.each([
  "ＧＰＴ·小白龙",
  "GPT龙娘的日常",
  "Claude大小姐",
  "克劳德学姐",
  "小克今天玩什么",
  "Gemini哈基米在运营喵",
  "Gemini猫娘",
  "DeepSeek小汐",
  "鲸汐在线运营",
  "龙娘吃Token",
  "白色大肥龙今天吃啥",
  "猫娘接管账号",
])("counts one persona combination for %s", (name) => {
  expect(nicknameEvidence(name).nick).toBe(10);
  expect(assess("1", "none", defaults, [], false, name).match).toBe(false);
});
it.each(["大肥龙", "摸鱼的龙娘", "猫娘蹭白饭", "小克干饭"])(
  "weaker cue %s",
  (name) => {
    expect(nicknameEvidence(name).nick).toBe(6);
  },
);
it.each([
  "鱼",
  "鲸",
  "蓝",
  "汐",
  "女仆",
  "小克",
  "克劳德",
  "大小姐",
  "龙",
  "白",
  "龙娘",
  "猫娘",
  "喵",
  "吃",
  "饭",
  "哈基米",
  "白龙马今天吃什么",
  "爱吃白饭",
  "摸鱼的猫",
  "小白今天吃什么",
  "哈基米今天吃啥",
  "哈基米猫舍在运营",
  "GPT龙娘绘画教程",
  "最终幻想克劳德大小姐",
  "鲸鱼娘同人画师",
  "Claude大小姐粉丝",
  "小克今天吃什么美食",
])("ordinary name or creator context %s", (name) =>
  expect(nicknameEvidence(name).nick).toBe(0),
);

it("keeps the stronger fish cue without stacking", () =>
  expect(nicknameEvidence("小飞鲸吃Token").nick).toBe(12));
const text = "我最近回复会少自我辩护。一句话能说清的问题，就不用铺垫那么久了。";
const comment = (message: string, rpid = 1) =>
  sample({ rpid, content: { message } }, "/video/test")!;
const name = "白色大肥龙今天吃啥";
it("combines self editing with nickname once, keeping the smart action conservative", () => {
  const rows = [comment(text), comment(text, 2)];
  expect(assess("1", "none", defaults, rows, false, name)).toMatchObject({
    score: 36,
    match: false,
  });
  expect(
    assess(
      "1",
      "none",
      { ...defaults, threshold: 42, action: "smart" },
      rows,
      false,
      name,
    ),
  ).toMatchObject({ score: 36, match: true, confidence: "低", action: "mark" });
  expect(
    assess("1", "none", defaults, rows, false, "小白").steps.some((s) =>
      s.label.includes("自我辩护"),
    ),
  ).toBe(false);
});
it.each([
  "他说" + text,
  "引用" + text,
  "“" + text + "”",
  "我最近回复会少自我辩护。",
])("excludes partial or quoted statements %s", (message) =>
  expect(comment(message).replyEdit).toBeFalsy(),
);
it("refreshes an old observation without duplicating it", () => {
  const row = comment(text);
  const old = mergeHistory({}, [["1", { ...row, replyEdit: undefined }]], 1);
  const updated = mergeHistory(old, [["1", row]], 2);
  expect(updated["1"]?.samples).toMatchObject([{ at: 1, replyEdit: true }]);
});
