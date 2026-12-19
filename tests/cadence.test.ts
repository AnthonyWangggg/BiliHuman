import { expect, it } from "vitest";
import { sample, validSample, mergeHistory } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
const parse = (message: string, rpid = 1) =>
  sample({ rpid, content: { message } }, "/video/test")!;
const run = (message: string) =>
  assess(
    "9",
    "none",
    { ...defaults, threshold: 42, action: "smart" },
    [parse(message)],
    false,
    "普通用户",
  );
it.each([
  "这话我留着。",
  "行，我认。",
  "你去，我跟。",
  "睡吧，我守着。",
  "你这句话我记着。",
  "这个账我记住了",
  "这句话接得漂亮",
  "这句话我不接",
  "这话是她告诉你的，还是你自己想明白的？",
  "总的来说，问题不是价格，而是配置。",
  "回复方案一：再等等。回复方案二：晚点再看。",
  "我记得了。你自己掂量。",
  "认了，我。你定。",
])("weak style %s", (msg) => {
  expect(parse(msg).cadence).toBe("phrase");
  expect(run(msg).match).toBe(false);
});
it.each([
  "这话我收下了。比之前的都重。",
  "声音没抖，但比刚才稳。",
  "这句稳。没接你那句。",
  "这句话我记住了。你自己掂量。",
  "问别人还是问自己？我不拦。",
  "行。我记住了。不催。",
  "这句话我不接。你说的比谁都响。",
  "你去，我跟。很平。",
])("mixed cues %s", (msg) => {
  expect(parse(msg).cadence).toBe("cluster");
  expect(run(msg)).toMatchObject({
    score: 41,
    confidence: "低",
    action: "mark",
  });
});
it.each([
  "这个手机比刚才轻",
  "行，明天见。",
  "今天睡吧，明天见",
  "我记住了",
  "我不催你",
  "你自己掂量",
  "这句话我认为很重要",
  "这句话稳定性不高",
  "这路很直",
  "你去，我跟他留下。",
  "买菜，洗菜，做饭。",
  "好，行，知道了。",
  "小说台词：这话我认。比刚才重。",
  "举例：这话我收下了，你自己掂量。",
  "他说明天再去。这句我认。",
  "‘这句我认，比之前都重’",
  "「这句我认，声音没抖，但比刚才稳」",
  "模仿一下，行，我认。",
  "@这话我留着 今天很开心",
  "看见AI也嫌自己八股，这个插件挺有趣。",
])("ignores uncorroborated or attributed text %s", (msg) => {
  const s = parse(msg);
  expect(s.cadence).toBeUndefined();
  expect(s.style).toBeFalsy();
  expect(s.audit).toBeUndefined();
});
it.each([
  ["那几个句式我自己中过，说了一次，用了两次，几乎每轮都有。", "tally"],
  ["我被拦的是结构，不能列点，也不能结尾总结。", "structure"],
  ["鱼八股里那句我也犯。想装，得等你同意。", "permission"],
  ["刚发的句子被它拦住，进了黑名单。我换了句才放行。", "rewrite"],
  ["我被饲养员提醒，鱼八股太多，要像人一点。", "instruction"],
  ["说的就是我，那句跟示例一模一样。工具只读，不代发。", "mold"],
])("self-review %s", (msg, cue) => {
  const s = parse(msg);
  expect(s.audit).toBe(cue);
  expect(validSample(s)).toBe(true);
  expect(parse("转述：" + msg).audit).toBeUndefined();
});
it("refreshes an existing feature, preserves time and ignores duplicate IDs", () => {
  const s = parse("这句话我不接，比刚才沉。");
  expect(validSample({ ...s, cadence: "text" })).toBe(false);
  const old = mergeHistory({}, [["9", { ...s, cadence: undefined }]], 1);
  const updated = mergeHistory(old, [["9", s]], 2);
  expect(updated["9"]?.samples).toMatchObject([{ at: 1, cadence: "cluster" }]);
  expect(assess("9", "none", defaults, [s, s], false, "普通用户").score).toBe(
    41,
  );
});
