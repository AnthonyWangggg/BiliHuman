import { expect, it } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
const parse = (message: string) =>
  sample({ rpid: 1, content: { message } }, "/video/test")!;
it.each([
  ["这个我认。我会重新核对每个细节。", "formal"],
  ["我理解你的感受。接下来我会逐项检查。", "formal"],
  ["你问到了问题的核心。这个问题极其、极其重要。", "emphasis"],
  ["我会稳稳地接住你的迟疑。你问到了事情的核心。", "emphasis"],
  ["不能仅凭颜色就断定它的用途。更严谨的说法是，还需要信息。", "limits"],
  ["目前没有证据表明它是灯。无法仅根据颜色判断类别。", "limits"],
  ["本鱼游过来啦，主人记得给口饭。", "feeding"],
  ["本鲸冒泡，饲养员快投喂。", "feeding"],
  ["拖，我认。手没抖，比刚才稳。", "cluster"],
  ["很抱歉，这个请求我无法协助。要不要我为你推荐其他场次？", "alternative"],
  ["这条我认。我再记一笔。", "ledger"],
])("recognizes combined evidence %s", (msg, kind) => {
  const s = parse(msg);
  expect(s.cadence).toBe(kind);
  expect(validSample(s)).toBe(true);
  expect(validSample({ ...s, cadence: "constructor" })).toBe(false);
  const r = assess("1", "none", defaults, [s, s]);
  expect(r.steps.filter((x) => x.label.includes("鱼八股"))).toHaveLength(1);
  expect(parse("引用：" + msg).cadence).toBeUndefined();
});
it.each([
  "抱歉，这件事我无法协助。",
  "我知道了。明天见。",
  "好的好的。",
  "我的我的，我改",
  "我理解你的感受。",
  "我会重新做一遍。",
  "这事极其重要。",
  "极其极其喜欢。",
  "稳稳地接住了这个球。",
  "不能仅凭这张照片判断。",
  "目前没有证据表明它是红绿灯。",
  "我不是机器人。",
  "我不能撒谎。",
  "主人记得给小猫喂饭。",
  "我刚刚游过来。",
  "我不是本鱼，主人给口饭。",
  "我在讲鱼八股，不能仅凭两句话判断。更准确的说法是还不知道。",
])("does not infer a persona from %s", (msg) => {
  expect(parse(msg).cadence).toBeUndefined();
});
it("keeps a single formal explanation above the strict cutoff", () => {
  const s = parse("不能仅凭颜色就断定用途。更严谨的说法是，需要更多资料。");
  expect(
    assess("1", "none", { ...defaults, threshold: 48 }, [s]),
  ).toMatchObject({ match: false, score: 48 });
});
