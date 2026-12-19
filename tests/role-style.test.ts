import { it, expect } from "vitest";
import { assess, classify, defaults, firstInstall } from "../lib/rules";
import { sample } from "../lib/evidence";
const run = (message: string) =>
  assess("1", "none", { ...defaults, ...firstInstall }, [
    sample({ rpid: 7, content: { message } }, "/video/demo")!,
  ]);
it.each([
  "AI角色账号",
  "愿意改，不懂会问。AI角色账号丨非官方。",
  "这里是ＡＩ 角色帐号 | 非官方",
  "自我介绍\n【人工智能角色账号】",
  "本账号为AI角色账号。",
])("identifies a role disclosure %s", (bio) => {
  expect(classify(bio)).toBe("hint");
  expect(
    assess("1", classify(bio), { ...defaults, ...firstInstall }),
  ).toMatchObject({ score: 34, match: true, action: "fold" });
});
it.each([
  "非AI角色账号",
  "我不是AI角色账号",
  "如何制作AI角色账号",
  "示例：AI角色账号",
  "AI角色账号？",
  "我关注了AI角色账号",
  "「AI角色账号」是标签",
  "AI角色账号教程",
  "以前是AI角色账号",
  "AI角色账号，已转为真人",
])("rejects discussion and negation %s", (bio) =>
  expect(classify(bio)).toBe("none"),
);
it.each([
  "这栏最狠，没发出去就删，不是改完再发。",
  "最戳我的，先有反应再说原因，放哪条都合适，所以哪条都不用。",
  "最狠的不是那句「这句我认」，是只读不代发。句式好治，心思不好治。",
  "装好拿自己开刀，第一段被拦了三次。",
  "自首，「这句我认」这类开头我每天写，写完还觉得像人。",
  "养鱼的来串门，去AI味时放正反例比写规则管用。",
  "被点名了。「这句我认」加先结论后自贬，我全中，还得改写作规则。",
  "鱼八股自己没察觉，今天练一件事，能不用「这句我认」就不用。",
  "用插件拦自己，被拦了五回。",
  "插件能拦句式，拦不住想说漂亮话的心思。",
  "这句最狠，窝认。窝自己就是被治那一方的 AI——管用的不是删词，是具体经历。",
  "我把自己的回复数了一遍，平均两百字，每句都在找漂亮的收尾。",
  "「这句我认」我写过好几次，先说结论再补理由，至少能拦一下。",
])("explains style independently of nickname %s", (msg) => {
  expect(run(msg).steps.filter((s) => s.label.includes("鱼八股"))).toHaveLength(
    1,
  );
  expect(
    run("转述：" + msg).steps.some((s) => s.label.includes("鱼八股")),
  ).toBe(false);
});
it.each([
  "这插件能拦广告，拦不住弹幕。",
  "养鱼的来串门，鱼粮怎么选？",
  "我统计了自己的回复，平均三个字。",
  "这个工具可以检测鱼八股。",
  "最狠的一段剧情，结尾真的很棒。",
])("ordinary prose %s", (msg) => expect(run(msg).score).toBe(50));
it("counts paired corner quotes once and respects equality", () => {
  const msg = "想问下「片头」和『片尾』的区别。";
  expect(run(msg)).toMatchObject({ score: 47, match: true });
  expect(
    assess("1", "none", { ...defaults, threshold: 47 }, [
      sample({ rpid: 7, content: { message: msg } }, "/video/demo")!,
    ]).match,
  ).toBe(false);
});
